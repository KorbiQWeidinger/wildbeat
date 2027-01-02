// Playing together: carries what net/ decides to the other browsers. The rules, whom to connect to and what to say, are in
// Blood (net/node.blood). This file opens the direct connections (WebRTC), seals the letters that set them up, and talks to
// the public service where players who know nobody yet find the first other one. It works without the rest of the page.
//
// Nothing is contacted before the player says yes with `Together.join()`. The public service and the players he is connected
// to can see his internet address. An id is made anew for every visit. His lasting key (player.ts) travels among the
// players with his progress (chain.ts), but never to the public service.

/** The public service: small messages that everyone who listens to an address gets (MQTT over a web socket). */
const DoorTo = (url: string, tell: { up(): void; heard(topic: string, data: Uint8Array<ArrayBuffer>): void }) => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  let ws: WebSocket | null = null, up = false, over = false, wait = 2000, timer = 0, beat = 0, topics: string[] = [];
  const word = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (head: number, body: ArrayLike<number>) => {
    const long: number[] = []; let n = body.length; do { const d = n % 128; n = Math.floor(n / 128); long.push(n ? d | 128 : d); } while (n);
    const out = new Uint8Array(1 + long.length + body.length); out[0] = head; out.set(long, 1); out.set(body, 1 + long.length); return out;
  };
  const put = (head: number, body: ArrayLike<number>) => { if (ws?.readyState === 1) ws.send(packet(head, body)); };
  const listen = () => { for (const t of topics) put(0x82, [0, 1, ...word(t), 0]); };
  const lost = () => {
    if (!ws) return; ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null; try { ws.close(); } catch { /* Gone already. */ } ws = null; up = false; clearInterval(beat);
    if (!over) { timer = window.setTimeout(open, wait); wait = Math.min(wait * 2, 60000); }
  };
  const open = () => {
    try { ws = new WebSocket(url, 'mqtt'); } catch { return; }
    ws.binaryType = 'arraybuffer'; let rest = new Uint8Array(0);
    ws.onopen = () => put(0x10, [...word('MQTT'), 4, 2, 0, 60, ...word('wb' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''))]);
    ws.onclose = ws.onerror = lost;
    ws.onmessage = e => {
      const fresh = new Uint8Array(e.data as ArrayBuffer), b = new Uint8Array(rest.length + fresh.length); b.set(rest); b.set(fresh, rest.length); let at = 0;
      if (b.length > 1 << 18) { lost(); return; }
      while (at + 2 <= b.length) {
        let long = 0, by = 1, i = at + 1, whole = false;
        for (; i < b.length && i < at + 5; by *= 128) { const d = b[i++]; long += (d & 127) * by; if (d < 128) { whole = true; break; } }
        if (!whole || i + long > b.length) break;
        const kind = b[at] >> 4;
        if (kind === 2) {
          if (b[i + 1]) { lost(); return; }
          up = true; wait = 2000; listen(); beat = window.setInterval(() => put(0xc0, []), 30000); tell.up();
        } else if (kind === 3 && long > 2) { const n = b[i] << 8 | b[i + 1]; if (2 + n <= long) tell.heard(dec.decode(b.subarray(i + 2, i + 2 + n)), b.slice(i + 2 + n, i + long)); }
        at = i + long;
      }
      rest = b.slice(at);
    };
  };
  open();
  return {
    get up() { return up; },
    listen(all: string[]) { topics = all; if (up) listen(); },
    send(topic: string, data: Uint8Array) { put(0x30, [...word(topic), ...data]); },
    close() { over = true; clearTimeout(timer); lost(); },
  };
};

// Declared with var, so that it is also `window.Together`.
var Together = (() => {
  /** Public services anyone may use. All are asked at once, because two players only meet at the same one. */
  const DOORS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  /** Tell a device how it is seen from outside, without which most homes can't be reached. */
  const MIRRORS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const KEEP = 'wildbeat.together', EC = { name: 'ECDH', namedCurve: 'P-256' }, OFFER = 2, ANSWER = 3, WHO = 32;
  const SURE = 1, FAST = 2, CALL_OUT = 3, CALL_ONE = 4, MAKE_OFFER = 5, MAKE_ANSWER = 6, SETTLE = 7;
  const ROOM = 1 << 16, KEY = 65, SEEN = 11, CROWD = 64, PLACE = 5;
  type Bytes = Uint8Array<ArrayBuffer>;
  type Line = { pc: RTCPeerConnection; sure: RTCDataChannel; fast: RTCDataChannel; up: boolean; who?: string };

  // Taken when the page opens and not when he goes online: by then the website may have a newer one.
  const rules = own('net.wasm'); rules.catch(() => { /* Told when he goes online. */ });
  let agreed = false; try { agreed = localStorage.getItem(KEEP) === '1'; } catch { /* Asked again next time. */ }
  Collection.online(agreed);
  // An invite: whom to look for, and where he was when he sent it.
  const asked = /^#with=([0-9a-f]{16})(?:\.(-?\d{1,8})\.(-?\d{1,8}))?/.exec(location.hash), friend = asked ? BigInt('0x' + asked[1]) : 0n;

  // A private game: whoever has its link is in it, and nobody else can find it. The link holds a random secret behind the `#`, which
  // browsers never send anywhere. The topic at the public service and the key that seals everything said there are derived from
  // it, so neither the service nor whoever listens there can read a word, answer, or be let in. Whether it is a friendly game
  // goes into both, so nobody can be in the same game under other rules.
  type Room = { topic: string; key: CryptoKey };
  const LINK = /^#?((private|friendly)=([\w-]{22}))(?![\w-])/, HERE = 'wildbeat.room' + Saved.own, LAST = 'wildbeat.private';
  /** The private game he is in or about to enter, '' for the public one. The window remembers it, so that loading the page again leads back. */
  let game = '', room: Room | null = null, offered = ''; const kept = { link: '', shared: false };
  const keeps = () => { try { Saved.set(LAST, JSON.stringify(kept)); } catch { /* For this visit only. */ } };
  try { game = LINK.exec(sessionStorage.getItem(HERE) ?? '')?.[1] ?? ''; const k = JSON.parse(Saved.get(LAST) || '{}') as Partial<typeof kept>, link = LINK.exec(String(k.link ?? ''))?.[1]; if (link) Object.assign(kept, { link, shared: !!k.shared }); } catch { /* Then there is none. */ }
  const enters = (link: string) => { game = link; try { if (link) sessionStorage.setItem(HERE, link); else sessionStorage.removeItem(HERE); } catch { /* As above. */ } };
  const INVITED = 'wildbeat.invited' + Saved.own, offers = (link: string) => { offered = link; try { if (link) sessionStorage.setItem(INVITED, link); else sessionStorage.removeItem(INVITED); } catch { /* As above. */ } };
  try { offered = LINK.exec(sessionStorage.getItem(INVITED) ?? '')?.[1] ?? ''; } catch { /* As above. */ }
  const follow = LINK.exec(location.hash)?.[1];
  if (follow) {
    // Nobody who looks at the address bar or the history later gets in.
    history.replaceState(null, '', location.pathname + location.search);
    // A game that runs here makes room for it, unless it is this one.
    if (!Left.running || game !== follow) { offers(follow); enters(''); Left.take(); Left.home(); }
  }
  addEventListener('hashchange', () => { if (LINK.test(location.hash)) location.reload(); });
  const derive = async (link: string): Promise<Room> => {
    const [, , kind, code] = LINK.exec(link)!, enc = new TextEncoder(), secret = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/') + '=='), c => c.charCodeAt(0));
    const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits', 'deriveKey']), by = (what: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(`wildbeat ${kind} ${what}`) });
    return { topic: text(new Uint8Array(await crypto.subtle.deriveBits(by('topic'), base, 128))), key: await crypto.subtle.deriveKey(by('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  };
  const close = async (r: Room, to: string, data: Bytes) => {
    const dated = new Uint8Array(8 + data.length); new DataView(dated.buffer).setFloat64(0, Date.now(), true); dated.set(data, 8);
    const iv = crypto.getRandomValues(new Uint8Array(12)), shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(to) }, r.key, dated)), out = new Uint8Array(12 + shut.length);
    out.set(iv); out.set(shut, 12); return out;
  };
  /** Whoever listens can't open a letter, but could send it once more later and so cut a connection that stands. So each one counts
   *  once, and only while it is fresh. Clocks may differ by as much. */
  const opened = new Map<string, number>(), FRESH = 300000;
  const reveal = async (r: Room, to: string, b: Bytes) => {
    const dated = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: new TextEncoder().encode(to) }, r.key, b.slice(12))), name = text(b.subarray(0, 12)), t = Date.now(), sent = new DataView(dated.buffer).getFloat64(0, true);
    if (opened.has(name) || !(Math.abs(t - sent) < FRESH)) return null; opened.set(name, sent); if (opened.size > 500) for (const [k, v] of opened) if (t - v > FRESH) opened.delete(k);
    return dated.slice(8);
  };
  /** The address of this page with something behind the `#`. */
  const address = (hash: string) => { const test = /[?&](door=\w+)/.exec(location.search)?.[1]; return `${location.href.split(/[?#]/)[0]}${test ? '?' + test : ''}#${hash}`; };

  let guest = friend !== 0n, x: NetModule | null = null, me = 0n, id = 0n, visit = 0, timer = 0, box: CryptoKeyPair, open: Bytes, bytesAt: At<Uint8Array>, outAt: At<Uint8Array>, numbersAt: At<Float64Array>;
  let doors: ReturnType<typeof DoorTo>[] = [], local: BroadcastChannel | null = null, atDoor = false, inWorld = false, hosting = false, tried = 0, since = 0;
  let total = 0, near = 0, links = 0, closest = -1, nearest: { id: string; x: number; y: number; z: number } | null = null, shows = { level: 1, name: '' }, state = '', busy: Promise<void> | null = null;
  const lines = new Map<bigint, Line>(), heard = new Map<string, number>(), listeners = new Set<() => void>(), stand = { x: 0, y: 0, z: 0, look: 0, form: [0, 0, 0, 0] };
  const now = () => performance.now() / 1000, hex = (n: bigint) => n.toString(16).padStart(16, '0');
  const put = (data: Uint8Array) => { new Uint8Array(x!.memory.buffer, bytesAt, data.length).set(data); return data.length; };
  const text = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('');

  // Letters. An id is the start of the hash of its owner's key, so nobody in between can put his own key in its place.
  const nameOf = async (key: Bytes) => new DataView(await crypto.subtle.digest('SHA-256', key)).getBigUint64(0, true);
  const shared = async (theirs: Bytes) => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, box.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const about = (what: number, from: bigint, to: bigint) => new TextEncoder().encode(`wildbeat ${what} ${hex(from)} ${hex(to)}`);
  const seal = async (theirs: Bytes, what: number, to: bigint, say: string) => {
    const iv = crypto.getRandomValues(new Uint8Array(12)), shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: about(what, me, to) }, await shared(theirs), new TextEncoder().encode(say)));
    const out = new Uint8Array(KEY + 12 + shut.length); out.set(open); out.set(iv, KEY); out.set(shut, KEY + 12); return out;
  };
  const unseal = async (b: Bytes, what: number, from: bigint) => {
    const theirs = b.slice(0, KEY); if (b.length < KEY + 28 || await nameOf(theirs) !== from) throw Error('not his key');
    return { theirs, say: new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(KEY, KEY + 12), additionalData: about(what, from, me) }, await shared(theirs), b.slice(KEY + 12))) };
  };

  // Direct connections. One channel for what must arrive, one for flights, where only the newest counts.
  const send = (who: bigint, b: Bytes) => { const c = lines.get(who)?.sure; if (c?.readyState === 'open') try { c.send(b); } catch { /* It closes by itself. */ } };
  const drop = (who: bigint, tell: boolean) => {
    const l = lines.get(who); if (!l) return; lines.delete(who); l.pc.onconnectionstatechange = null;
    // A goodbye that was just sent needs a moment to get out.
    setTimeout(() => l.pc.close(), 300); if (tell && x) { x.net_down(id, who); work(); }
  };
  const line = (who: bigint): Line => {
    drop(who, false); const pc = new RTCPeerConnection({ iceServers: MIRRORS });
    const sure = pc.createDataChannel('sure', { negotiated: true, id: 0 }), fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }), l: Line = { pc, sure, fast, up: false }; lines.set(who, l);
    const mine = () => lines.get(who) === l;
    pc.onconnectionstatechange = () => { if (mine() && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) drop(who, true); };
    for (const c of [sure, fast]) {
      c.binaryType = 'arraybuffer';
      c.onopen = () => { if (!mine() || l.up || sure.readyState !== 'open' || fast.readyState !== 'open') return; l.up = true; x!.net_up(id, who); work(); void present(who, l); try { sure.send(News.say()); } catch { /* It closes by itself. */ } };
      c.onclose = () => { if (mine()) drop(who, true); };
      c.onmessage = e => {
        if (!mine() || !(e.data instanceof ArrayBuffer) || e.data.byteLength > 16384) return; const b = new Uint8Array(e.data);
        if (b[0] === WHO) { void meet(who, l, b); return; }
        if (b[0] === News.KIND) { News.heard(b); return; }
        if (b[0] === Pledge.KIND) { if (l.who) void Pledge.take(hex(who), l.who, b); return; }
        x!.net_hear(id, who, 0, bytesAt, put(b)); work();
      };
    }
    return l;
  };
  /** Waits until the device knows its addresses, but not for a slow mirror. */
  const gathered = (pc: RTCPeerConnection) => new Promise<void>(done => {
    if (pc.iceGatheringState === 'complete') { done(); return; }
    const late = setTimeout(done, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(late); done(); } });
  });
  const say = (to: bigint, what: number, b: Bytes) => { x!.net_say(id, to, what, bytesAt, put(b)); work(); };
  const make = async (kind: number, who: bigint, b: Bytes) => {
    const mine = visit, still = (l: Line) => mine === visit && lines.get(who) === l;
    try {
      if (kind === MAKE_OFFER) {
        if (b.length !== KEY || await nameOf(b) !== who) throw Error('not his key'); if (mine !== visit) return;
        const l = line(who); await l.pc.setLocalDescription(await l.pc.createOffer()); await gathered(l.pc);
        const shut = await seal(b, OFFER, who, l.pc.localDescription!.sdp); if (still(l)) say(who, OFFER, shut);
      } else if (kind === MAKE_ANSWER) {
        const { theirs, say: sdp } = await unseal(b, OFFER, who); if (mine !== visit) return;
        const l = line(who); await l.pc.setRemoteDescription({ type: 'offer', sdp }); await l.pc.setLocalDescription(await l.pc.createAnswer()); await gathered(l.pc);
        const shut = await seal(theirs, ANSWER, who, l.pc.localDescription!.sdp); if (still(l)) say(who, ANSWER, shut);
      } else {
        const { say: sdp } = await unseal(b, ANSWER, who), l = lines.get(who);
        if (l && still(l) && l.pc.signalingState === 'have-local-offer') await l.pc.setRemoteDescription({ type: 'answer', sdp });
      }
    } catch (e) { console.warn('together:', e); if (mine === visit && x) { if (lines.has(who)) drop(who, true); else { x.net_down(id, who); work(); } } }
  };

  // Who somebody is for good: his public key, and a signature that is only good between the two of us and for this visit.
  const oath = (from: bigint, to: bigint) => new TextEncoder().encode(`wildbeat who ${hex(from)} ${hex(to)}`);
  const present = async (who: bigint, l: Line) => {
    const key = await Player.open(), by = key && await Player.sign(oath(me, who)); if (!key || !by || lines.get(who) !== l || l.sure.readyState !== 'open') return;
    const b = new Uint8Array(97); b[0] = WHO; b.set(key, 1); b.set(by, 33); l.sure.send(b);
  };
  const meet = async (who: bigint, l: Line, b: Bytes) => { if (b.length === 97 && !l.who && await Player.signed(b.slice(1, 33), oath(who, me), b.slice(33))) l.who = text(b.subarray(1, 33)); };

  // The public service
  // Each preview has its own topics, so nobody there meets the live game or another preview.
  const topic = (to: string) => `q7hx2/${x!.net_version()}${Saved.world && `-${Saved.world}`}/${room ? room.topic + '/' : ''}${to}`;
  /** Something has come from the public service. In a private game only what its key opens counts. */
  const took = (t: string, data: Bytes) => {
    if (!room) { knock(data); return; } if (data.length > 12100) return; const mine = visit;
    void reveal(room, t, data).then(b => { if (b && mine === visit) knock(b); }, () => { /* From somebody without the link. */ });
  };
  const knock = (data: Bytes) => {
    // The same message comes from every service, once is enough.
    if (data.length < 9 || data.length > 12000) return; let h = data.length; for (const v of data) h = Math.imul(h ^ v, 16777619); const key = `${h}`, t = now();
    if (t - (heard.get(key) ?? -9) < 4) return; heard.set(key, t); if (heard.size > 500) for (const [k, v] of heard) if (t - v > 4) heard.delete(k);
    const from = new DataView(data.buffer, data.byteOffset).getBigUint64(0, true); x!.net_hear(id, from, 1, bytesAt, put(data.subarray(8))); work();
  };
  const call = (to: string, b: Uint8Array) => {
    const data = new Uint8Array(8 + b.length); new DataView(data.buffer).setBigUint64(0, me, true); data.set(b, 8);
    const t = topic(to), out = (b: Bytes) => { for (const d of doors) d.send(t, b); local?.postMessage({ to: t, data: b }); }, mine = visit;
    if (!room) out(data); else void close(room, t, data).then(b => { if (mine === visit) out(b); });
  };
  const door = (on: boolean) => {
    if (on === atDoor) return; atDoor = on;
    if (!on) { for (const d of doors) d.close(); doors = []; local?.close(); local = null; return; }
    // For tests: `?door=local` finds tabs of the same browser only, `?door=9001` a service on this computer.
    const test = /[?&]door=(local|\d+)/.exec(location.search)?.[1], mine = [topic('all'), topic(hex(me))];
    if (test === 'local') { local = new BroadcastChannel('wildbeat'); local.onmessage = e => { if (x && mine.includes(e.data?.to) && e.data.data instanceof Uint8Array) took(e.data.to, e.data.data); }; x!.net_call(id); return; }
    doors = [...Helper.at ? [Helper.at] : [], ...test ? [`ws://localhost:${test}`] : DOORS].map(url => DoorTo(url, { up: () => { x?.net_call(id); }, heard: (t, data) => { if (x && mine.includes(t)) took(t, data); } }));
    for (const d of doors) d.listen(mine);
  };

  News.on(b => { for (const who of lines.keys()) send(who, b); });
  /** Tells the others his name and level. */
  const wear = () => { if (x) x.net_wear(id, shows.level, bytesAt, put(new TextEncoder().encode(shows.name))); };

  /** Does what the rules have laid out. */
  const work = () => {
    // A task can end the visit.
    for (;;) {
      const n = x?.net_todo(id, outAt, ROOM); if (!x || !n) return;
      const all = new Uint8Array(x.memory.buffer as ArrayBuffer, outAt, n).slice(), look = new DataView(all.buffer);
      for (let i = 0; i + 13 <= n;) {
        const kind = all[i], to = look.getBigUint64(i + 1, true), long = look.getUint32(i + 9, true), b = all.slice(i + 13, i + 13 + long); i += 13 + long;
        if (kind === SURE || kind === FAST) {
          const l = lines.get(to), c = kind === SURE ? l?.sure : l?.fast;
          // Whoever can't keep up gets no more flights until he has caught up.
          if (c?.readyState === 'open' && c.bufferedAmount < (kind === SURE ? 1 << 20 : 1 << 14)) try { c.send(b); } catch { /* It closes by itself. */ }
        } else if (Chain.task(kind, to, b)) continue; else if (kind === CALL_OUT) call('all', b); else if (kind === CALL_ONE) call(hex(to), b);
        else if (kind === MAKE_OFFER || kind === MAKE_ANSWER || kind === SETTLE) void make(kind, to, b);
        else drop(to, false);
      }
    }
  };
  const tick = () => {
    if (!x) return; const s = stand;
    x.net_stand(id, s.x, s.y, s.z, inWorld ? 1 : 0, s.look, s.form[0], s.form[1], s.form[2], s.form[3]); x.net_tick(id, now()); work();
    x.net_numbers(id, numbersAt, 10); const [all, close, lined, porter, metres, a, b, c, low, up] = new Float64Array(x.memory.buffer, numbersAt, 10); nearest = metres < 0 ? null : { id: hex(BigInt(low) | BigInt(up) << 32n), x: a, y: b, z: c }; closest = metres < 0 ? -1 : metres < 100 ? Math.round(metres) : Math.round(metres / 10) * 10;
    door(porter === 1); if (lined) tried = now();
    total = lined ? Math.max(all, 1) : now() - since > 8 && doors.some(d => d.up) || local ? Math.max(all, 1) : 0; near = close; links = lined;
    const fresh = `${total} ${near} ${closest} ${links} ${blocked()}`; if (fresh !== state) { state = fresh; for (const f of listeners) f(); }
  };
  /** Connected to nobody, although nobody has been found for a while and the public service can't be reached. */
  const blocked = () => !!x && !links && now() - Math.max(tried, since) > 12 && !local && !doors.some(d => d.up);

  const begin = async () => {
    const mine = ++visit;
    const m = (await WebAssembly.instantiate(await rules, {})).instance.exports as unknown as NetModule; m.__wasm_call_ctors?.();
    const pair = await crypto.subtle.generateKey(EC, false, ['deriveKey']), key = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), name = await nameOf(key), its = game ? await derive(game) : null;
    if (mine !== visit) return; room = its;
    const space = <A>(n: number) => { const p = m.blood_alloc(n, 16) >>> 0; if (!p) throw Error('out of memory'); return p as At<A>; };
    bytesAt = space(ROOM); outAt = space(ROOM); numbersAt = space(CROWD * SEEN * 8); box = pair; open = key; me = name; x = m; put(key);
    id = m.net_start(me, Math.floor(Date.now() / 1000), crypto.getRandomValues(new BigUint64Array(1))[0], now(), bytesAt, KEY); if (!id) throw Error('no room for the network');
    since = now(); tried = 0; wear(); if (friend && friend !== me && !room) m.net_friend(id, friend); if (hosting && !room) m.net_host(id, 1);
    // Ten times a second also while the page is in the background, so that the others do not lose him.
    timer = window.setInterval(tick, 100); tick();
    const mind = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { if (mine !== visit) return; f(...a); work(); };
    // Several pieces of bytes for one call lie one after the other.
    const beside = (...all: Uint8Array[]) => { let at = bytesAt as number; return all.map(b => { const here = at as At<Uint8Array>; new Uint8Array(m.memory.buffer, here, b.length).set(b); at += b.length; return here; }); };
    Helper.begin();
    void Chain.begin({
      name: mind((key, login, oath) => { const [a, b] = beside(key, oath); m.net_name(id, a, key.length, BigInt(login), b, oath.length); }),
      own: mind(stone => { m.net_own(id, bytesAt, put(stone)); }),
      lay: mind((last, fresh, mark) => { const [a, b, c] = beside(last, fresh, mark); m.net_lay(id, a, last.length, b, fresh.length, c, mark.length); }),
      trust: mind((from, message, mark) => { const [a, b] = beside(message, mark); m.net_trust(id, from, a, message.length, b, mark.length); }),
      send: mind(send), links: () => links,
    });
  };
  const end = () => {
    visit++; clearInterval(timer); busy = null; Helper.end(); Chain.end(); if (!x) return;
    Pledge.away(); x.net_leave(id); work(); for (const who of [...lines.keys()]) drop(who, false); door(false); x.net_end(id); x = null; total = near = links = 0; closest = -1; nearest = null; state = ''; heard.clear(); for (const f of listeners) f();
  };
  addEventListener('pagehide', () => { if (x) { x.net_leave(id); work(); } });
  const until = async <T>(seconds: number, ask: () => T | null): Promise<T | null> => { const to = now() + seconds; for (;;) { const got = ask(); if (got !== null || now() > to) return got; await new Promise(f => setTimeout(f, 100)); } };
  const places = () => { if (!x) return []; const n = x.net_places(id, numbersAt, CROWD * SEEN), a = new Float64Array(x.memory.buffer, numbersAt, n * PLACE); return Array.from({ length: n }, (_, i) => ({ id: BigInt(a[i * PLACE]) | BigInt(a[i * PLACE + 1]) << 32n, x: a[i * PLACE + 2], y: a[i * PLACE + 3], z: a[i * PLACE + 4] })); };
  const join = () => { agreed = true; try { localStorage.setItem(KEEP, '1'); } catch { /* Asked again next time. */ } Collection.online(true); return busy ??= begin().catch(e => { busy = null; console.error('together', e); }); };

  return {
    /** What a player has to know before he says yes. */
    words: 'Your browser connects directly to other players. They, and the services that introduce you, can see your internet address.',
    /** He has said yes, now or on an earlier visit. */
    get agreed() { return agreed; },
    /** There is a place to go to: the address holds a friend's invite, or he has left a fight that goes on. */
    get invited() { return guest && !game || Pledge.left || !!Pledge.back; },
    /** He has opened a friend's invite to the public game and was not there yet. */
    get guest() { return guest; },
    get on() { return !!x; },
    /** Players online, 0 while that is not known; players within a kilometre; direct connections. */
    get total() { return total; }, get near() { return near; }, get links() { return links; }, get blocked() { return blocked(); },
    /** Says yes and connects. */
    join,
    /** Chooses the game he is in from now on: a private one by its link, or '' for the public one. */
    meet(link: string) { if (link === offered) offers(''); if (link && link !== kept.link) { Object.assign(kept, { link, shared: true }); keeps(); } if (link === game) return; enters(link); if (x || busy) end(); },
    /** The private game he is in, '' in the public one, and whether nobody can hurt anybody in it. */
    get game() { return game; }, get friendly() { return game.startsWith('friendly'); },
    /** The private game whose link has just been opened, '' once he has chosen what to play. */
    get offered() { return offered; }, declines() { offers(''); },
    /** The game in which a fight still waits for him, null without one. He can't get out of it by going to another one. */
    get owed() { const m = Left.fight(1); return m && Date.now() - m.at < 600000 ? m.game ?? '' : Pledge.left || Pledge.back ? Pledge.game : null; },
    /** His last private game, made on the first look. Once its link has been given to somebody its rules stay as they are. */
    get own() { if (!kept.link) this.fresh(false); return { ...kept, friendly: kept.link.startsWith('friendly'), url: address(kept.link) }; },
    fresh(friendly: boolean) { Object.assign(kept, { link: `${friendly ? 'friendly' : 'private'}=${btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).slice(0, 22).replace(/\+/g, '-').replace(/\//g, '_')}`, shared: false }); keeps(); },
    shared() { kept.shared = true; keeps(); },
    /** Where the others of a private game are. It waits for the first of them, because there is always somebody to look for. */
    async mates(quick = false): Promise<{ x: number; y: number; z: number }[]> { void join(); if (!quick) await until(6, () => places().length || null); return places(); },
    /** Where a private game begins while nobody is in it: the same place for everybody who comes, another one each day. */
    get begins() { let h = Math.floor(Date.now() / 864e5); for (const c of game) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 1000000; },
    /** Takes the yes back and disconnects. */
    leave() { agreed = false; enters(''); try { localStorage.removeItem(KEEP); } catch { /* Nothing was kept. */ } end(); Collection.online(false); },
    /** Disconnects for this visit only. */
    stop: end,
    /** He is in the world now, so others see him; or he is gone after a defeat. */
    enter(on = true) { inWorld = on; if (!on) stand.x = stand.y = stand.z = 0; },
    /** He is on his way to this place, so that nobody else chooses one close to it. The others hear of it at once. */
    head(at: { x: number; y: number; z: number }) { Object.assign(stand, at); if (x) { tick(); x.net_call(id); } },
    /** Somebody else has that place, so he needs another. */
    contested: () => !!x && x.net_contested(id) === 1,
    /** Where he is and how he flies, in every picture. */
    fly(at: { x: number; y: number; z: number }, look: number, form: ArrayLike<number>) { stand.x = at.x; stand.y = at.y; stand.z = at.z; stand.look = look; stand.form = [form[0], form[1], form[2], form[3]]; },
    /** What is heard of the others, eleven numbers each, for `play_others_step`. */
    news() { if (!x) return new Float64Array(0); const n = x.net_seen(id, numbersAt, CROWD * SEEN); return new Float64Array(x.memory.buffer as ArrayBuffer, numbersAt, n * SEEN).slice(); },
    /** Tells everyone who sees him what he has just done, in numbers of 32 bits, and what the others have told. */
    did(words: Uint32Array<ArrayBuffer>) { if (!x) return; x.net_did(id, bytesAt, put(new Uint8Array(words.buffer, words.byteOffset, words.byteLength))); work(); },
    deeds() {
      const all: { id: string; words: Uint32Array<ArrayBuffer> }[] = []; if (!x) return all; const n = x.net_deeds(id, outAt, ROOM), b = new Uint8Array(x.memory.buffer as ArrayBuffer, outAt, n).slice(), look = new DataView(b.buffer);
      for (let i = 0; i + 9 <= n; i += 9 + b[i + 8]) all.push({ id: hex(look.getBigUint64(i, true)), words: new Uint32Array(b.slice(i + 9, i + 9 + (b[i + 8] & ~3)).buffer) }); return all;
    },
    /** Pledges to somebody he fights that he can't just leave, see pledge.ts. It needs a direct connection. */
    pledge(who: string) { const to = BigInt('0x' + who), his = lines.get(to)?.who; if (his) void Pledge.give(who, his).then(b => { if (b) send(to, b); }); },
    /** How a fight goes on or has ended for somebody who has left it. */
    judge(end: Uint8Array) { if (x) { x.net_judge(id, bytesAt, put(end)); work(); } },
    /** What the others see above him. */
    show(level: number, name: string) { if (level === shows.level && name === shows.name) return; shows = { level, name }; wear(); work(); },
    /** Metres to the closest player, -1 without one. */
    get closest() { return closest; },
    /** Who that is, by the id of this visit, and where. */
    get nearest() { return nearest; },
    /** What the others show, by the id of this visit. */
    shown() {
      const all = new Map<string, { level: number; name: string }>(); if (!x) return all; const n = x.net_tags(id, outAt, ROOM), b = new Uint8Array(x.memory.buffer as ArrayBuffer, outAt, n).slice(), look = new DataView(b.buffer);
      for (let i = 0; i + 11 <= n; i += 11 + b[i + 10]) all.set(hex(look.getBigUint64(i, true)), { level: look.getUint16(i + 8, true), name: Player.tidy(new TextDecoder().decode(b.subarray(i + 11, i + 11 + b[i + 10]))) }); return all;
    },
    changed(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
    /** Where other players are or are about to appear, a few of them: within three seconds, or at once. */
    async places(quick = false): Promise<{ x: number; z: number }[]> {
      if (!agreed) return []; const from = now(); void join();
      // Once the first are known, half a second more brings those close to them.
      if (!quick) await until(3, () => places().length > 3 && now() - Math.max(from, since) > 1 ? true : null); return places().map(p => ({ x: p.x, z: p.z }));
    },
    /** Waits until it is known how the fight stands that he has left. */
    async fight() { if (!Pledge.left) return; void join(); await until(8, () => Pledge.back || Pledge.told >= 0 ? true : null); Pledge.left = false; },
    /** Where he fought, or where the friend is who sent the invite, or null. */
    async landing(): Promise<{ x: number; y: number; z: number } | null> {
      if (!agreed) return null; void join();
      await this.fight(); if (Pledge.back) return Pledge.back; if (!guest || game) return null; guest = false;
      return await until(3, () => places().find(p => p.id === friend) ?? null) ?? (asked![2] === undefined ? null : { x: +asked![2], y: 20, z: +asked![3] });
    },
    /** An address that brings a friend to him, for as long as he plays; in a private game its link, which goes on working. */
    invite() { if (game) { if (kept.link === game) { kept.shared = true; keeps(); } return address(game); } hosting = true; if (x) x.net_host(id, 1); return address(`with=${hex(me)}.${Math.round(stand.x)}.${Math.round(stand.z)}`); },
    /** The lasting public key of everyone he is connected to, by the id of this visit. */
    who: () => new Map([...lines].flatMap(([k, l]) => l.who ? [[hex(k), l.who] as const] : [])),
    get me() { return x ? hex(me) : ''; },
  };
})();

// The account: a box with the player's name and the twelve words, to copy them, to go on as the player of other ones and to
// log out. It opens from the home screen and from the settings. Whoever plays with others for the first time is shown the words
// before that and asked to keep them.
const Account = (() => {
  const KEEP = 'wildbeat.words', CHOICE = 'Which campaign?', box = document.getElementById('account') as HTMLDialogElement, door = document.getElementById('profile') as HTMLButtonElement, held = !WILD || location.hash === '#hold';
  const known = () => { try { Saved.set(KEEP, '1'); } catch { /* Asked again next time. */ } };
  const asked = () => { try { return Saved.get(KEEP) === '1'; } catch { return false; } };
  let glide: Glide | null = null;
  const say = (kind: string, text: string, look = '') => { const e = document.createElement(kind); e.textContent = text; e.className = look; return e; };
  const acts = (...all: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'acts'; d.append(...all); return d; };
  const button = (text: string, go: (b: HTMLButtonElement) => void, look = 'act glass') => { const b = Look.button(look, '', () => go(b)); b.textContent = text; return b; };
  /** A question that has to be answered: it comes back when the box is closed, and nothing else takes its place. */
  let question: (() => void) | null = null; box.addEventListener('close', () => { unsaved = false; question?.(); });
  const show = (title: string, first: HTMLElement, ...all: HTMLElement[]) => { if (question && title !== CHOICE) return; box.setAttribute('aria-label', title); box.replaceChildren(say('h2', title), ...all); if (!box.open) box.showModal(); first.focus({ preventScroll: true }); (glide ??= Look.glide(box, true)).to(first, true); };
  const copy = (words: string[]) => button('Copy', b => { void navigator.clipboard.writeText(words.join(' ')).then(() => { b.textContent = 'Copied'; }, () => {}); });
  const first = async (then: () => void) => {
    const words = await Player.words(), done = button('I stored them', () => { known(); box.close(); void navigator.storage?.persist?.().catch(() => {}); then(); });
    show('Your twelve words', done, say('p', 'They are your account, on every device and in every browser. Store them now. Nobody can give them back to you.', 'small'), say('p', words.join(' '), 'glass words'),
      acts(copy(words), done), acts(button('I already have twelve words', () => login(() => { void first(then); }))));
  };
  const login = (back: () => void) => {
    const text = document.createElement('textarea'); text.className = 'code'; text.rows = 3; text.placeholder = 'Your twelve words'; text.setAttribute('aria-label', 'Your twelve words'); text.autocapitalize = 'off'; text.setAttribute('autocorrect', 'off'); text.setAttribute('autocomplete', 'off'); text.spellcheck = false;
    // One stray tap must not cost him what he has here.
    let sure = !Chain.any; const NAME = 'Log in', wrong = (b: HTMLElement) => { b.textContent = 'These words are wrong'; };
    const use = button(NAME, b => { void Twelve.read(text.value).then(bits => { if (!bits) wrong(b); else if (!sure) { sure = true; b.textContent = 'Leave this account?'; } else void goes(b, bits); }, () => wrong(b)); });
    text.addEventListener('input', () => { sure = !Chain.any; use.textContent = NAME; });
    show('Log in', text, text, acts(button('Back', back), use));
  };
  /** The campaign stays with the account it was played with. Who never saw the words of this one takes it along. */
  let unsaved = false;
  const goes = async (b: HTMLElement, bits: Uint8Array | null) => { b.textContent = 'One moment'; if (await Campaign.leaves(!!bits && !asked(), unsaved)) { Chain.become(bits); return; } unsaved = true; b.textContent = 'Campaign not saved. Leave anyway?'; };
  const logout = async () => {
    const words = await Player.words(), stay = button('Back', () => { void open(); });
    show('Log out?', stay, say('p', 'Only your twelve words bring you back. Nobody can give them to you again.', 'small'), say('p', words.join(' '), 'glass words'), acts(copy(words)), acts(stay, button('Log out', b => { void goes(b, null); })));
  };
  const open = async () => {
    const words = await Player.words(), c = copy(words), name = document.createElement('input'); name.className = 'code'; name.placeholder = 'Your name'; name.setAttribute('aria-label', 'Your name'); name.value = Player.name; name.maxLength = 16; name.setAttribute('autocorrect', 'off'); name.autocomplete = 'off'; name.spellcheck = false;
    name.addEventListener('input', () => { Player.name = name.value; Together.show(Collection.strength().level, Player.name); named(); });
    show('Profile', c, button('Close', () => box.close(), 'back glass'), name, say('p', words.join(' '), 'glass words'), say('p', 'These twelve words are your account, on every device. Nobody can give them back to you.', 'small'),
      acts(c, button('Log in', () => login(() => { void open(); })), button('Log out', () => { void logout(); })));
  };
  /** The private game: who gets in, its link, and the way into it. */
  const room = (play: () => void, copied = false) => {
    const own = Together.own, go = button('Play', () => { box.close(); play(); }), touch = matchMedia('(pointer: coarse)').matches && !!navigator.share;
    const link = button(copied ? 'Copied' : touch ? 'Share link' : 'Copy link', b => {
      const done = touch ? navigator.share({ title: 'Claws of Blood', url: own.url }) : navigator.clipboard.writeText(own.url);
      void done.then(() => { Together.shared(); if (box.open) room(play, !touch); }, e => { if ((e as Error).name !== 'AbortError') b.textContent = 'Not copied'; });
    });
    const friendly = Look.button('row glass', '<b>Friendly</b>', () => { Together.fresh(!own.friendly); room(play); box.querySelector<HTMLElement>('[role=switch]')?.focus(); }); friendly.setAttribute('role', 'switch'); friendly.setAttribute('aria-checked', String(own.friendly));
    show('Private game', own.shared ? go : link, button('Close', () => box.close(), 'back glass'), say('p', 'Only people with the link can join.', 'small'),
      // Whoever has the link already has these rules.
      own.shared ? say('p', own.friendly ? 'Friendly: nobody can hurt each other.' : 'Players can fight each other.', 'small') : friendly, ...own.shared ? [] : [say('p', 'Nobody can hurt each other, and you come back next to your friends.', 'small')],
      acts(link, go), ...own.shared ? [acts(button('New game', () => { Together.fresh(own.friendly); room(play); }))] : []);
  };
  const named = () => { door.textContent = Player.name || 'Profile'; }; named(); door.addEventListener('click', () => { void open(); });
  box.addEventListener('keydown', e => { const w = Look.way(e); if (!w) return; e.preventDefault(); glide?.step(...w); });
  Menu.add({ key: 'profile', name: 'Profile', under: 'settings', go() { void open(); }, build() {} });
  return {
    room, named,
    /** The campaign went on on two devices, and only one of them can be kept. */
    choose(here: { level: number; creatures: number }, there: typeof here, then: (mine: boolean) => void) {
      const one = (name: string, c: typeof here, mine: boolean) => { const b = Look.button('row glass', '<span><b></b><i></i></span>', () => { question = null; box.removeEventListener('cancel', stay); box.close(); then(mine); }); b.querySelector('b')!.textContent = name; b.querySelector('i')!.textContent = `Level ${c.level}, ${c.creatures} ${c.creatures === 1 ? 'creature' : 'creatures'}`; return b; };
      const stay = (e: Event) => e.preventDefault(), other = one('Other device', there, false); box.addEventListener('cancel', stay);
      const device = one('This device', here, true); question = () => show(CHOICE, other, say('p', 'Your campaign went on on two devices. The one you choose is kept.', 'small'), other, device); question();
    },
    /** Does it at once if he has been asked before, else as soon as he has stored his words. */
    first(then: () => void) { if (held || asked()) then(); else void first(then); },
    /** He has them: he has just typed them in. Or he has not seen those of this account yet. */
    known(yes: boolean) { if (yes) known(); else Saved.set(KEEP, ''); },
    /** The box is open, and what a controller presses goes there. */
    pad(pressed: Set<string>) { if (!box.open) return false; for (const k of pressed) if (Look.WAYS[k]) glide?.step(...Look.WAYS[k]); else if (k === 'do') glide?.press(); else if (k === 'back' && box.dispatchEvent(new Event('cancel', { cancelable: true }))) box.close(); return true; },
  };
})();

// The dot at the top left, and the page in the menu.
(() => {
  const dot = document.createElement('button'), count = document.createElement('b'), metres = document.createElement('span'); dot.id = 'online'; dot.className = 'ring'; dot.type = 'button'; dot.hidden = true; const sign = document.createElement('i'); sign.className = 'people'; dot.append(metres, sign, count); document.body.append(dot);
  // A drop says how many players are close: grey with nobody, green once somebody is (Korbi, 31 December 2026).
  const NOBODY: Blood = { clears: [.72, .76, .80], body: [.20, .22, .25], metal: 0 }, SOMEBODY: Blood = { clears: [.25, .95, .45], body: [.02, .34, .12], metal: 0 }; const blood = () => Together.near ? SOMEBODY : NOBODY;
  // It is the fuller the nearer the closest one is (Korbi, 31 December 2026: "fill by distance"): a little at a kilometre, full within 50 m. With nobody it is full of grey.
  const fills = () => Rings.full(dot, blood, !Together.near ? 1 : Together.closest < 0 ? .12 : Math.max(.12, Math.min(1, 1 - (Together.closest - 50) / 950 * .88))); fills();
  dot.addEventListener('click', () => Menu.open('together'));
  const many = (n: number, one: string, more: string) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
  const status = () => {
    if (!Together.on) return 'Off';
    if (Together.blocked) return 'No connection to other players';
    if (!Together.links) return Together.game ? 'Nobody else is here' : Together.total ? 'Nobody else is online' : 'Looking for players';
    return `${many(Together.near, 'player', 'players')} close`;
  };
  let note = '';
  const tell = () => Together.show(Collection.strength().level, Player.name); Collection.changed(tell); tell();
  const button = (name: string, go: () => void) => { const b = Look.button('act glass', '', go); b.textContent = name; return b; };
  const pane = (text: string) => { const d = document.createElement('div'), p = document.createElement('p'); d.className = 'glass pane words'; p.setAttribute('role', 'status'); p.textContent = text; d.append(p); return d; };
  const acts = (...all: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'acts'; d.append(...all); return d; };
  const share = async () => {
    const url = Together.invite();
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: 'Claws of Blood', url }); note = ''; }
      else { await navigator.clipboard.writeText(url); note = Together.game ? 'Link copied.' : 'Link copied. It works for as long as you play.'; }
    } catch (e) { if ((e as Error).name === 'AbortError') return; note = url; }
    Menu.redraw();
  };
  Menu.add({
    key: 'together', name: 'Multiplayer', under: 'settings', says: () => Together.on ? 'Multiplayer' : '', left: () => { note = ''; },
    build(page) { page.append(pane(note || `${Together.game ? `${Together.friendly ? 'Friendly' : 'Private'} game. ` : ''}${status()}.`), acts(button('Invite', () => { void share(); }))); },
  });
  // Back to the home screen. Leaving the others asks once more, because a fight goes on without him.
  Menu.add({
    key: 'leave', name: 'Leave multiplayer', under: 'settings', says: () => !WILD || !Title.over ? '' : Collection.side ? 'Leave multiplayer' : 'Leave campaign',
    go() { if (Collection.side) Menu.open('leave'); else Title.quit(); },
    build(page) { page.append(pane(Together.friendly ? 'Your friends play on without you.' : 'If you are in a fight, the computer plays on for you, and you can lose your creature.'), acts(button('Stay', () => Menu.close()), button('Leave', () => Title.quit()))); },
  });
  // Only when the page would say something else: a button that is built anew under a finger loses the press.
  let told = '';
  Together.changed(() => { fills(); dot.hidden = !Together.on; count.textContent = String(Together.near); metres.textContent = Together.near && Together.closest >= 0 ? `${Together.closest} m` : ''; dot.setAttribute('aria-label', status()); const fresh = `${Together.on} ${status()}`; if (fresh === told) return; told = fresh; if (!note) Menu.redraw(); });
})();
