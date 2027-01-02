// The helper: a small program that is always online, on Cloudflare. It keeps everybody's newest stone, so that twelve words
// bring an account back when nobody else is there; it signs new stones as one more witness while few are online; it knows
// where an account came in last; it is a door at which players find each other; and it keeps everybody's campaign, sealed so that
// it can't read it, for his other devices (play/campaign.ts). It is no game server: everybody plays
// on without it, as if it were a player who is not there. docs/together.md says when a page asks it.
//
// There is one of these objects for the live game and one for each preview. What a step may contain is asked of the game's
// own rules, rules.wasm, so the helper only judges pages that play by the same ones: `RULES` in play/kept.blood.
import { DurableObject } from 'cloudflare:workers';
import rules from './rules.wasm';

declare const RULES: number;
type Env = { WORLD: DurableObjectNamespace; ORIGINS: string };
type Bytes = Uint8Array<ArrayBuffer>;

// What is said. Each message begins with one of these; the same list is in play/helper.ts.
const HELLO = 1, LOGIN = 2, STONE = 3, GONE = 4, KEEP = 5, VOUCH = 13;
// Stones: the lengths are those of play/chain.ts and net/keep.blood.
const KEY = 32, SIGN = 64, MARK = 16, HEAD = 1 + KEY + 8 + MARK + 2, MOST = 7800, CLOCK = 600;
/** The longest message, the least seconds between two of one page that cost work, and how many may wait. */
const LONGEST = 16384, PAUSE = 2, BURST = 6;
/** A campaign: what is asked, and how long the sealed copy may be. So many new ones a day may come
 *  from one address, so many are kept in all, and so many seconds lie between two of one account. */
const LOAD = 1, SAVE = 2, FRONT = 1 + KEY + 4 + 4, COPY = 32768, NEW = 30, ALL = 100000, DAY = 86400, GAP = 2;
/** Where players look for each other. Every address of the game begins with this. */
const TOPIC = /^q7hx2\/[\w/-]{1,60}$/;

const label = new TextEncoder(), reader = new TextDecoder(), ED = 'Ed25519', NONE = new Uint8Array(0);
const equal = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (v, i) => v === b[i]);
const join = (...all: ArrayLike<number>[]): Bytes => { const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of all) { out.set(a, at); at += a.length; } return out; };
const said = (what: string, ...all: ArrayLike<number>[]) => join(label.encode(`wildbeat ${what} `), ...all);
const signed = async (key: Bytes, what: Bytes, by: Bytes) => { try { return await crypto.subtle.verify(ED, await crypto.subtle.importKey('raw', key, ED, false, ['verify']), by, what); } catch { return false; } };
/** The first four parts of a long address, whose zeros may be left out. */
const four = (ip: string) => { const [front, back] = ip.split('::'), a = front.split(':'); if (back !== undefined) while (a.length < 4) a.push('0'); return a.slice(0, 4).map(v => v || '0').join(':'); };
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };

type Stone = { key: Bytes; number: number; time: number; before: Bytes; note: number[]; whole: Bytes; body: number; by: { key: Bytes; sign: Bytes }[] };
const read = (b: Bytes) => { const out: number[] = []; let n = 0, by = 1; for (const v of b) { n += (v & 127) * by; by *= 128; if (v < 128) { out.push(n); n = 0; by = 1; } } return out; };
const open = (whole: Bytes): Stone | null => {
  if (whole.length < HEAD + SIGN + 1 || whole[0] !== 1) return null;
  const look = new DataView(whole.buffer, whole.byteOffset), long = look.getUint16(HEAD - 2, true), body = HEAD + long, rest = body + SIGN + 1, by = [];
  if (long > MOST || whole.length !== rest + whole[rest - 1] * (KEY + SIGN) || whole[rest - 1] > 3) return null;
  for (let i = rest; i < whole.length; i += KEY + SIGN) by.push({ key: whole.slice(i, i + KEY), sign: whole.slice(i + KEY, i + KEY + SIGN) });
  return { key: whole.slice(1, 1 + KEY), number: look.getUint32(1 + KEY, true), time: look.getUint32(5 + KEY, true), before: whole.slice(9 + KEY, 9 + KEY + MARK), note: read(whole.slice(HEAD, body)), whole, body, by };
};
const print = async (s: Stone) => new Uint8Array(await crypto.subtle.digest('SHA-256', s.whole.slice(0, s.body + SIGN)));
const byOwner = (s: Stone) => signed(s.key, said('stone', s.whole.subarray(0, s.body)), s.whole.slice(s.body, s.body + SIGN));
const now = () => Math.floor(Date.now() / 1000);
/** Every signature is right, and at least one is somebody else's. */
const good = async (s: Stone) => {
  if (!s.by.length || s.time > now() + CLOCK || !await byOwner(s)) return false; const p = await print(s), seen = [s.key];
  for (const b of s.by) { if (seen.some(k => equal(k, b.key)) || !await signed(b.key, said('vouch', p), b.sign)) return false; seen.push(b.key); }
  return true;
};

// The game's own rules.
type Rules = { memory: WebAssembly.Memory; blood_alloc(bytes: number, align: number): number; blood_free(at: number, bytes: number): void; play_kept_fair(a: number, n: number, b: number, m: number, since: number, now: number): number; __wasm_call_ctors?(): void };
let game: Rules | null = null;
/** Whether one stone can honestly follow another: `fair` in play/kept.blood. */
const fair = (old: Stone | null, s: Stone) => {
  const before = old?.note ?? [], after = s.note, since = old?.time ?? 0;
  if (!game) { game = new WebAssembly.Instance(rules, {}).exports as unknown as Rules; game.__wasm_call_ctors?.(); }
  const n = (before.length + after.length) * 8, at = game.blood_alloc(n, 16) >>> 0; if (!at) return false;
  try { new Float64Array(game.memory.buffer, at, before.length + after.length).set([...before, ...after]); return game.play_kept_fair(at, before.length, at + before.length * 8, after.length, since, s.time) === 1; } finally { game.blood_free(at, n); }
};

/** What is known of a connection. It is kept with it, because the object sleeps in between. */
type Who = { door?: string[]; hello?: number[]; key?: number[]; turn?: number; same?: boolean };
type Row = { turn: number; number: number; whole: ArrayBuffer | null };

export class World extends DurableObject<Env> {
  /** How much each connection may still ask, and when that was counted. */
  asks = new Map<WebSocket, { left: number; at: number }>();
  /** For ten minutes no second stone with the same number is signed. */
  words = new Map<string, { number: number; mark: Bytes; at: number }>();
  me: Promise<{ open: Bytes; secret: CryptoKey }>;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS players (key BLOB PRIMARY KEY, turn INTEGER NOT NULL, number INTEGER NOT NULL, whole BLOB) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS campaigns (world TEXT, key BLOB, rev INTEGER NOT NULL, copy BLOB NOT NULL, PRIMARY KEY (world, key))');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS news (address TEXT PRIMARY KEY, day INTEGER NOT NULL, many INTEGER NOT NULL) WITHOUT ROWID');
    // Its own key is made here on the first day and never leaves.
    this.me = ctx.blockConcurrencyWhile(async () => {
      let kept = await ctx.storage.get<{ open: Bytes; secret: Bytes }>('me');
      if (!kept) {
        const pair = await crypto.subtle.generateKey(ED, true, ['sign', 'verify']) as CryptoKeyPair;
        kept = { open: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), secret: new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey) as ArrayBuffer) }; await ctx.storage.put('me', kept);
      }
      return { open: kept.open, secret: await crypto.subtle.importKey('pkcs8', kept.secret, ED, false, ['sign']) };
    });
  }
  row(key: Bytes) { return this.ctx.storage.sql.exec<Row>('SELECT turn, number, whole FROM players WHERE key = ?', key).toArray()[0] as Row | undefined; }
  known(key: Bytes) { const w = this.row(key)?.whole; return w ? open(new Uint8Array(w)) : null; }

  override async fetch(request: Request) {
    if (request.method === 'POST') return this.campaign(request);
    const [here, there] = Object.values(new WebSocketPair()), door = request.headers.get('Sec-WebSocket-Protocol') === 'mqtt', who: Who = door ? { door: [] } : { hello: [...crypto.getRandomValues(new Uint8Array(16))] };
    this.ctx.acceptWebSocket(there); there.serializeAttachment(who); if (who.hello) there.send(join([HELLO], who.hello));
    return new Response(null, { status: 101, webSocket: here, headers: door ? { 'Sec-WebSocket-Protocol': 'mqtt' } : {} });
  }
  /** When each account saved last. */
  saves = new Map<string, number>();
  /** Somebody asks for his campaign, or gives a new copy that builds on number `rev`: kind, key, time, `rev`, the copy, his
   *  signature. The answer is what is here then: 1 if it is the one he gave, its number, and the copy if it is another one. */
  async campaign(request: Request) {
    const no = (status: number) => new Response(null, { status }); if (Number(request.headers.get('Content-Length') ?? 0) > FRONT + COPY + SIGN) return no(413);
    const b = new Uint8Array(await request.arrayBuffer()), end = b.length - SIGN; if (end < FRONT || end > FRONT + COPY) return no(400);
    const sql = this.ctx.storage.sql, world = new URL(request.url).pathname.split('/')[1], look = new DataView(b.buffer), key = b.slice(1, 1 + KEY), rev = look.getUint32(5 + KEY, true); if (Math.abs(look.getUint32(1 + KEY, true) - now()) > CLOCK || !await signed(key, said('campaign', b.subarray(0, end)), b.slice(end))) return no(403);
    const had = sql.exec<{ rev: number; copy: ArrayBuffer }>('SELECT rev, copy FROM campaigns WHERE world = ? AND key = ?', world, key).toArray()[0], answer = (same: number, n: number, copy: Bytes) => new Response(join([same], u32(n), copy));
    if (b[0] === SAVE && end > FRONT && rev === (had?.rev ?? 0)) {
      const name = key.join(), t = now(); if (t - (this.saves.get(name) ?? 0) < GAP) return no(429); if (this.saves.size > 5000) this.saves.clear();
      if (!had) {
        // A home with the newer kind of address has as many as it likes, and all begin with the same four parts. They are forgotten on the next day.
        const ip = request.headers.get('CF-Connecting-IP') ?? '', address = ip.includes(':') ? four(ip) : ip, day = Math.floor(t / DAY); sql.exec('DELETE FROM news WHERE day < ?', day);
        if ((sql.exec<{ many: number }>('SELECT many FROM news WHERE address = ?', address).toArray()[0]?.many ?? 0) >= NEW || sql.exec<{ n: number }>('SELECT COALESCE(MAX(rowid), 0) AS n FROM campaigns').one().n >= ALL) return no(429);
        sql.exec('INSERT INTO news (address, day, many) VALUES (?, ?, 1) ON CONFLICT (address) DO UPDATE SET many = many + 1', address, day);
      }
      this.saves.set(name, t); sql.exec('INSERT INTO campaigns (world, key, rev, copy) VALUES (?, ?, ?, ?) ON CONFLICT (world, key) DO UPDATE SET rev = excluded.rev, copy = excluded.copy', world, key, rev + 1, b.slice(FRONT, end)); return answer(1, rev + 1, NONE);
    }
    return b[0] === LOAD || b[0] === SAVE ? answer(0, had?.rev ?? 0, had ? new Uint8Array(had.copy) : NONE) : no(400);
  }

  /** Whoever asks too much is not answered. */
  may(ws: WebSocket) {
    const t = Date.now() / 1000, a = this.asks.get(ws) ?? { left: BURST, at: t }; a.left = Math.min(BURST, a.left + (t - a.at) / PAUSE); a.at = t; this.asks.set(ws, a);
    if (a.left < 1) return false; a.left--; return true;
  }
  override webSocketClose(ws: WebSocket) { this.asks.delete(ws); try { ws.close(); } catch { /* Closed already. */ } }
  override webSocketError(ws: WebSocket) { this.asks.delete(ws); }
  override async webSocketMessage(ws: WebSocket, data: ArrayBuffer | string) {
    if (typeof data === 'string' || data.byteLength > LONGEST || !data.byteLength) { ws.close(); return; }
    const b = new Uint8Array(data), who = ws.deserializeAttachment() as Who;
    if (who.door) this.door(ws, who, b); else if (!this.may(ws)) return; else if (b[0] === LOGIN) await this.login(ws, who, b); else if (who.key && who.same) { if (b[0] === KEEP) await this.keep(new Uint8Array(who.key), b.slice(1)); else if (b[0] === VOUCH) await this.vouch(ws, new Uint8Array(who.key), b); }
  }

  /** Somebody proves that an account is his: which rules his page has, whether he comes anew or goes on with a turn, key and signature. */
  async login(ws: WebSocket, who: Who, b: Bytes) {
    if (!who.hello || who.key || b.length !== 7 + KEY + SIGN) return; const look = new DataView(b.buffer), key = b.slice(7, 7 + KEY);
    if (!await signed(key, said('helper', who.hello), b.slice(7 + KEY))) { ws.close(); return; }
    const had = this.row(key), had_turn = had?.turn ?? 0, told = look.getUint32(3, true);
    // Coming back after the connection was lost is no new login.
    if (told && told < had_turn) { ws.send(new Uint8Array([GONE])); ws.close(); return; }
    const turn = told || had_turn + 1; if (turn > had_turn + 1) { ws.close(); return; }
    if (turn !== had_turn) this.ctx.storage.sql.exec('INSERT INTO players (key, turn, number) VALUES (?, ?, 0) ON CONFLICT (key) DO UPDATE SET turn = excluded.turn', key, turn);
    ws.serializeAttachment({ key: [...key], turn, same: look.getUint16(1, true) === RULES } satisfies Who);
    for (const other of this.ctx.getWebSockets()) { if (other === ws) continue; const o = other.deserializeAttachment() as Who; if (!o.key || !equal(o.key, key)) continue; try { if (o.turn !== turn) other.send(new Uint8Array([GONE])); other.close(); } catch { /* Gone already. */ } }
    ws.send(join([STONE], u32(turn), had?.whole ? new Uint8Array(had.whole) : NONE));
  }

  /** A finished stone. It has to follow honestly from the newest one that is known here, whatever lies between them. */
  async keep(key: Bytes, b: Bytes) {
    const s = open(b); if (!s || !equal(s.key, key) || !await good(s)) return;
    const old = this.known(key); if (old && (s.number <= old.number || !fair(old, s))) return;
    this.ctx.storage.sql.exec('UPDATE players SET number = ?, whole = ? WHERE key = ?', s.number, s.whole, key);
  }

  /** The stone he has, if any, and a new one that shall follow it: laid out as `ASK` in net/keep.blood, and checked as there. */
  async vouch(ws: WebSocket, key: Bytes, b: Bytes) {
    const long = b[1] | b[2] << 8, old = long ? open(b.slice(3, 3 + long)) : null, s = open(b.slice(3 + long));
    if (!s || long && !old || s.by.length || !equal(s.key, key) || s.number !== (old?.number ?? 0) + 1 || Math.abs(s.time - now()) > CLOCK || !await byOwner(s)) return;
    if (old ? !equal(old.key, key) || !await good(old) || !equal(s.before, (await print(old)).subarray(0, MARK)) : s.before.some(v => v)) return;
    const row = this.row(key), known = this.known(key);
    // He has forgotten something, or wants it to be forgotten.
    if (known && known.number >= s.number) { ws.send(join([STONE], u32(row!.turn), known.whole)); return; }
    if (known && !fair(known, s) || !fair(old, s)) return;
    const p = await print(s), mark = p.slice(0, MARK), name = key.join(), t = now(), word = this.words.get(name);
    if (word && t - word.at < CLOCK && (word.number > s.number || word.number === s.number && !equal(word.mark, mark))) return;
    if (this.words.size > 5000) this.words.clear(); this.words.set(name, { number: s.number, mark, at: t });
    const me = await this.me; ws.send(join([VOUCH], mark, me.open, new Uint8Array(await crypto.subtle.sign(ED, me.secret, said('vouch', p)))));
  }

  /** The part of MQTT that `DoorTo` in play/together.ts speaks: connect, listen to addresses, send to one, are you there. */
  door(ws: WebSocket, who: Who, b: Bytes) {
    for (let at = 0; at + 2 <= b.length;) {
      let long = 0, by = 1, i = at + 1; for (; i < at + 5 && i < b.length; by *= 128) { const d = b[i++]; long += (d & 127) * by; if (d < 128) break; }
      const kind = b[at] >> 4, end = i + long; if (end > b.length) { ws.close(); return; }
      if (kind === 1) ws.send(new Uint8Array([0x20, 2, 0, 0])); else if (kind === 12) ws.send(new Uint8Array([0xd0, 0]));
      else if (kind === 8 && long > 5) {
        const n = b[i + 2] << 8 | b[i + 3], topic = reader.decode(b.subarray(i + 4, i + 4 + n)); if (4 + n >= long || !TOPIC.test(topic) || who.door!.length > 3) { ws.close(); return; }
        if (!who.door!.includes(topic)) { who.door!.push(topic); ws.serializeAttachment(who); } ws.send(new Uint8Array([0x90, 3, b[i], b[i + 1], 0]));
      } else if (kind === 3 && long > 2) {
        const n = b[i] << 8 | b[i + 1], topic = reader.decode(b.subarray(i + 2, i + 2 + n)); if (2 + n > long || !TOPIC.test(topic)) { ws.close(); return; }
        if (this.may(ws)) for (const other of this.ctx.getWebSockets()) if ((other.deserializeAttachment() as Who).door?.includes(topic)) try { other.send(b.slice(at, end)); } catch { /* He is gone. */ }
      }
      at = end;
    }
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const [, world, campaign] = /^\/(live|\d{1,6})(\/campaign)?$/.exec(new URL(request.url).pathname) ?? [], origin = request.headers.get('Origin') ?? '';
    if (!world || (campaign ? request.method !== 'POST' : request.headers.get('Upgrade') !== 'websocket')) return new Response('Claws of Blood', { status: world ? 426 : 404 });
    if (!env.ORIGINS.split(' ').includes(origin)) return new Response('Not from here', { status: 403 });
    // All campaigns lie in one place, so that there is one limit for all of them.
    const answer = await env.WORLD.get(env.WORLD.idFromName(campaign ? 'campaigns' : world)).fetch(request); if (!campaign) return answer;
    return new Response(answer.body, { status: answer.status, headers: { 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store' } });
  },
};
