// The helper: a small program that is always online (helper/worker.ts). It keeps the newest stone of every account, so that
// the twelve words bring it back when nobody else is there, signs new stones while few are online, and knows where an account
// came in last. It is also one of the doors of together.ts. The game goes on without it; then only the players help each other.
const Helper = (() => {
  type Bytes = Uint8Array<ArrayBuffer>;
  const URL = 'wss://helper.clawsofblood.workers.dev', HELLO = 1, LOGIN = 2, STONE = 3, GONE = 4, KEEP = 5, VOUCH = 13;
  // Seconds between two stones it is given: while it is needed, and while the others keep them as well.
  const OFTEN = 60, SELDOM = 600, ASK = 12;
  // For tests: `?helper=8787` finds one on this computer. With a door of their own they have none, unless they say so. Nobody has one who only tries things out.
  const test = /[?&]helper=(\d+)/.exec(location.search)?.[1], base = test ? `ws://localhost:${test}` : /[?&]door=/.test(location.search) || Collection.trial ? '' : URL, at = base && `${base}/${Saved.world || 'live'}`;
  let ws: WebSocket | null = null, on = false, up = false, turn = 0, wait = 2000, timer = 0, asked = -Infinity, given = -Infinity, holds: Bytes | null = null, needed = false;
  const now = () => performance.now() / 1000, send = (...all: ArrayLike<number>[]) => { if (ws?.readyState !== 1) return; const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of all) { out.set(a, i); i += a.length; } ws.send(out); };
  const give = () => { if (!up || !holds) return; send([KEEP], holds); holds = null; given = now(); };
  const login = async (hello: Bytes) => {
    const label = new TextEncoder().encode('wildbeat helper '), what = new Uint8Array(label.length + hello.length), here = ws; what.set(label); what.set(hello, label.length);
    const key = await Player.open(), by = key && await Player.sign(what); if (!key || !by || ws !== here) return;
    const head = new Uint8Array(7), to = new DataView(head.buffer); head[0] = LOGIN; to.setUint16(1, RULES, true); to.setUint32(3, turn, true); send(head, key, by);
  };
  const open = () => {
    if (!on || !at) return; const w = ws = new WebSocket(at); w.binaryType = 'arraybuffer';
    w.onclose = () => { if (ws !== w) return; ws = null; up = false; if (on) { timer = window.setTimeout(open, wait); wait = Math.min(wait * 2, 300000); } };
    w.onmessage = e => {
      if (ws !== w || !(e.data instanceof ArrayBuffer) || !e.data.byteLength) return; const b = new Uint8Array(e.data);
      if (b[0] === HELLO) void login(b.slice(1)); else if (b[0] === GONE) { Together.stop(); Left.replace(); }
      else if (b[0] === STONE && b.length >= 5) { turn = new DataView(b.buffer).getUint32(1, true); up = true; wait = 2000; if (b.length > 5) void Chain.helped(b.slice(5)); }
      else if (b[0] === VOUCH) void Chain.helped(b);
    };
  };
  setInterval(() => { if (holds && now() - given > (needed ? OFTEN : SELDOM)) give(); }, 5000);
  return {
    at,
    /** Where the campaign is kept, see campaign.ts. */
    campaign: at && `${at.replace(/^ws/, 'http')}/campaign`,
    /** It has let him in. */
    get up() { return up; },
    begin() { on = true; turn = 0; wait = 2000; open(); },
    end() { give(); on = up = false; clearTimeout(timer); const w = ws; ws = null; w?.close(); },
    /** Asks it to sign: the stone he has, if any, and the new one, laid out as in net/keep.blood. */
    vouch(ask: Bytes) { if (!up || now() - asked < ASK) return; asked = now(); send(ask); },
    /** His newest finished stone. It gets it soon while `few` are online, else now and then, and when he leaves. */
    keep(stone: Bytes, few: boolean) { holds = stone; needed = few; },
  };
})();
addEventListener('pagehide', () => Helper.end());
