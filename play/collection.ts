// What the player has: the creatures that are theirs, the one worn, and the level. The rules and the way all this is written
// down are in play/kept.blood; this file holds it for the page and tells everyone who listens when it changes.
//
// All of this is there twice, and nothing goes from one to the other. What happens offline stays on this device, where
// nobody checks it. What happens online is signed by other players: chain.ts takes that note after every change and gives
// it back at the next visit. together.ts says which of the two counts.

/** Progress on this device, and which world the page belongs to. A preview has the same storage as the live game, so it begins with a copy of what is there and
 * keeps its own under names of its own. Trying one out never changes what is live. `?level=30` in the address of a preview begins as somebody of level 30,
 * to try things out: nothing of that is written down, it is a world of its own, and the live game does not know it. */
const Saved = (() => {
  const own = /\/pr-preview\/[^/]+/.exec(location.pathname)?.[0] ?? '';
  const test = !!own || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const trial = test ? Math.min(100, Math.max(0, Math.floor(Number(new URLSearchParams(location.search).get('level')) || 0))) : 0;
  return { own, trial, /** Not the live game. */ test, /** The number of the preview, '' for the live game. */ world: own.replace(/\D/g, '') + (trial ? '-trial' : ''), get: (key: string) => localStorage.getItem(key + own) ?? localStorage.getItem(key), set(key: string, v: string) { if (!trial) localStorage.setItem(key + own, v); } };
})();

/** The six values a point can go into, in the order of `Powers.room` in play/powers.blood. */
type Power = 0 | 1 | 2 | 3 | 4 | 5;
/** How strong the player is, see `kept_state` in play/root.blood. `now` is what the game calculates with: most health, most stamina, how much of each comes back in a second, speed in percent, and how much an attack takes compared to level 1. `values` are the same six as the player sees them, `ends` the most they can become. */
type Strength = { level: number; experience: number; needed: number; points: number; now: number[]; values: number[]; ends: number[] };

/** A creature is named by one number: its species, see families.blood, and its seed, from which its look follows. These are never shown to players. Blood takes the lower half of it as the seed. */
const Beast = { of: (species: number, seed: number) => species * 2 ** 32 + seed, species: (who: number) => Math.floor(who / 2 ** 32), seed: (who: number) => who % 2 ** 32 };

const Collection = (() => {
  const FIRST = 'wildbeat.hoozap', ALONE = 'wildbeat.offline', STATE = 22, listeners: (() => void)[] = [], hold = location.hash === '#hold', trial = Saved.trial, real = WILD && !hold && !trial;
  /** Which of his forms he has right now: what it gives is in his values, see forms.ts. */
  let form = 0;
  const MET = 'wildbeat.met', met = new Set<number>(); try { const w: unknown = JSON.parse(Saved.get(MET) ?? '[]'); if (Array.isArray(w)) for (const s of w) if (Number.isInteger(s)) met.add(s); } catch { /* Damaged: as on the first visit. */ }
  const dressed = new Set<number>(); let ready: (who: number) => Promise<unknown> = async () => {};
  let m: PlayModule | null = null, id = 0n, list: number[] = [], state: Strength = { level: 1, experience: 0, needed: 1, points: 0, now: [], values: [], ends: [] };
  // Who the player is has to be known at once, for the title, long before the rules are there: drawn by chance on the first
  // visit. The device remembers it, because it is a look and no progress. Pictures and tests always begin as the plain one.
  const beast = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 10 * 2 ** 32;
  const remember = (n: number) => { if (!hold) try { Saved.set(FIRST, String(n)); } catch { /* A page without storage begins as somebody else each time. */ } };
  /** The species a new player can begin as, one of them by chance. Mirrored in `starts` in play/families.blood. */
  const STARTERS = [0, 1, 2];
  const first = () => {
    // `?level=30&species=2` in the address of a preview begins as one of that species.
    if (trial) { const n = Number(new URLSearchParams(location.search).get('species') ?? -1); if (Number.isInteger(n) && n >= 0 && n < 10) return Beast.of(n, 0); }
    if (hold) return 0;
    try { const n = Saved.get(FIRST); if (n && beast(Number(n))) return Number(n); } catch { /* As on the first visit. */ }
    const [seed, some] = crypto.getRandomValues(new Uint32Array(2)), n = Beast.of(STARTERS[some % STARTERS.length], seed); remember(n); return n;
  };
  // What each of the two has, written down: offline, online. Empty as long as nothing has happened there.
  const saved = (): number[] => { if (real) try { const n: unknown = JSON.parse(Saved.get(ALONE) || '[]'); if (Array.isArray(n) && n.every(v => typeof v === 'number')) return n; } catch { /* Damaged: he begins again. */ } return []; };
  const own = first(), notes = [saved(), [] as number[]]; let side = 0, sealed = false, turning = { from() {}, to() {}, owed() {} }, carried: { number: number; first: number[] | null; note: number[] } | null = null;
  /** The one worn in a note. Before form 5 all were of the first family. */
  const wornIn = (n: number[]) => { const who = n[0] >= 5 ? Beast.of(n[3], n[1]) : n[1]; return beast(who) ? who : -1; };
  const wears = () => { const n = wornIn(notes[side]); return n < 0 ? own : n; }; let worn = wears();
  /** Room for `bytes` during one call. */
  const lent = <A, R>(m: PlayModule, bytes: number, use: (at: At<A>) => R) => {
    const size = Math.max(16, bytes), at = (m.blood_alloc(size, 16) >>> 0) as At<A>; if (!at) throw Error('out of memory');
    try { return use(at); } finally { m.blood_free(at, size); }
  };
  /** Two notes for one question. */
  const both = (m: PlayModule, before: number[], after: number[], ask: (a: At<Float64Array>, b: At<Float64Array>) => number) => lent<Float64Array, number>(m, (before.length + after.length) * 8, at => { new Float64Array(m.memory.buffer, at, before.length + after.length).set([...before, ...after]); return ask(at, (at + before.length * 8) as At<Float64Array>); });
  /** Where a note says until when its wins are paid for. */
  const PAID = 5;
  const written = (m: PlayModule, id: bigint) => {
    const n = lent<Float64Array, number>(m, 0, at => m.play_kept_note(id, at, 0));
    return lent<Float64Array, number[]>(m, n * 8, at => { m.play_kept_note(id, at, n); return Array.from(new Float64Array(m.memory.buffer, at, n)); });
  };
  const opened = (m: PlayModule, note: number[], who = worn) => lent<Float64Array, bigint>(m, note.length * 8, at => { new Float64Array(m.memory.buffer, at, note.length).set(note); return m.play_kept_open(at, note.length, Beast.species(who), Beast.seed(who)); });
  /** A note as it is written today. The page before may have had an older way. */
  const today = (m: PlayModule, note: number[]) => { const id = opened(m, note); if (!id) return note; const n = written(m, id); m.play_kept_close(id); return n; };
  const read = (m: PlayModule) => {
    const note = written(m, id); if (side || !sealed) notes[side] = note;
    worn = wornIn(note); list = []; for (let i = 6 + 8 * note[4]; i + 2 < note.length; i += 3) list.push(Beast.of(note[i], note[i + 1]));
    const s = lent<Float32Array, number[]>(m, STATE * 4, at => { m.play_kept_state(id, form, at, STATE); return Array.from(new Float32Array(m.memory.buffer, at, STATE)); });
    state = { level: s[0], experience: s[1], needed: s[2], points: s[3], now: s.slice(4, 10), values: s.slice(10, 16), ends: s.slice(16, 22) };
  };
  /** While he reads what another window has written, he writes nothing, or the two would undo each other. */
  let quiet = false;
  const keep = () => { read(m!); if (!side && real && !sealed && !quiet) try { Saved.set(ALONE, JSON.stringify(notes[0])); } catch { /* For this visit only. */ } for (const f of listeners) f(); };
  const begin = (module: PlayModule) => {
    const old = id, note = notes[side];
    // Written by a later version of the game: it stays as it is, and what happens here now is not kept.
    sealed = lent<Float64Array, boolean>(module, note.length * 8, at => { new Float64Array(module.memory.buffer, at, note.length).set(note); return module.play_kept_newer(at, note.length) === 1; });
    id = trial && !note.length ? module.play_kept_try(Beast.species(worn), Beast.seed(worn), trial) : opened(module, note);
    if (!id) { id = old; throw Error('no room for the collection'); } if (old) module.play_kept_close(old);
    m = module; keep();
  };
  // A defeat that others could have signed counts, also when the page was closed before they did. The device remembers how
  // many there have been, and how many creatures he had before the last one.
  const OWED = 'wildbeat.defeats', settle = () => { if (!real || !side || sealed) return; for (let i = 0; i < 9; i++) { let n = 0, had = 0; try { [n, had] = (Saved.get(OWED) ?? '').split(' ').map(Number); } catch { /* Then it is forgotten. */ }
    // Whoever had others then does not lose his last one now.
    if (notes[1].length && notes[1][2] < n && (list.length > 1 || had < 2)) turning.owed(); else return; } };
  return {
    /** All that are there, the first one first. */
    list: () => [...list], worn: () => worn, strength: () => state,
    /** What has to be there before he can be one of another species: he has its strength and its attacks at once. */
    dresses(f: typeof ready) { ready = f; },
    /** Changes to another one of them. False when it is not there, or in a fight. */
    wear(who: number): boolean { if (Beast.species(who) !== Beast.species(worn) && !dressed.has(Beast.species(who))) { if (!Fights.on) void ready(who).then(() => { dressed.add(Beast.species(who)); this.wear(who); }, e => console.error('not loaded', e)); return false; } if (Fights.on || !m || !m.play_kept_wear(id, Beast.species(who), Beast.seed(who))) return false; keep(); remember(who); return true; },
    /** The level he has with a species. */
    levelOf: (species: number) => m ? m.play_kept_level(id, species) : 1,
    /** The player has beaten a wild one, or another player: that one is theirs now, and it counts as experience. */
    beat(who: number, level: number, person = false) { if (!m) return; m.play_kept_beat(id, Beast.species(who), Beast.seed(who), level, person ? 1 : 0, Date.now()); keep(); },
    /** The player has died and loses one, by chance. `met` says how often one that looks like this is met. It is one of the species he is. Who the player is from now on is `worn`. Returns the one who is gone, below 0 if nobody. */
    lose(met: (who: number) => number) {
      if (!m) return -1; const n = list.length, left = list, species = Beast.species(worn), seed = lent<Float32Array, number>(m, n * 4, at => { new Float32Array(m!.memory.buffer, at, n).set(left.map(met)); return m!.play_kept_lose(id, at, n, Date.now()); }), gone = seed < 0 ? -1 : Beast.of(species, seed);
      keep(); if (side && !sealed && !left.includes(worn)) remember(worn);
      if (side && real && !sealed && (Together.links || Helper.up)) try { Saved.set(OWED, `${notes[1][2]} ${n}`); } catch { /* As above. */ }
      return gone;
    },
    /** Puts one point into one of the six values. */
    spend(on: Power) { if (!m || !m.play_kept_spend(id, on)) return false; keep(); return true; },
    /** Everything he has online, as others keep it, and back again. */
    note: () => [...notes[1]], take(note: number[]) {
      notes[1] = [...note]; if (wornIn(note) >= 0) remember(wornIn(note)); if (!side) return; worn = wears(); if (!m) return; begin(m); settle();
    },
    /** The same for when the page is loaded again: also what nobody has signed yet, on top of which stone that is, and what
     * a new player began with. With an argument it is what the page before had. */
    carry(from?: typeof carried) { if (from) carried = from; return from ?? (notes[1].length && !(side && sealed) ? { number: Chain.number, first: Chain.first, note: [...notes[1]] } : null); },
    /** What was carried here, if it follows the stone with this number. */
    carried(number: number) { const c = carried; carried = null; return c?.number === number && Array.isArray(c.note) && c.note.every(v => typeof v === 'number') ? c : null; },
    /** Goes on with what he has online, or with what he has offline. */
    online(on: boolean) { if (side === +on) return; turning.from(); side = +on; worn = wears(); turning.to(); if (m) begin(m); },
    /** What the page does right before that, and as soon as `worn` is the other one. */
    turn(does: typeof turning) { turning = does; },
    /** Whether a note written at `now` can honestly follow another written at `since`, see play/kept.blood. An empty `before` is a new player. */
    fair: (before: number[], after: number[], since: number, now: number) => !!m && both(m, before, after, (a, b) => m!.play_kept_fair(a, before.length, b, after.length, since, now)) === 1,
    /** The same note, written so that others sign it, and from when on they do. Null when it can't follow. */
    paid(before: number[], after: number[], since: number) { if (m && !before.length) after = today(m, after); const until = m ? both(m, before, after, (a, b) => m!.play_kept_bill(a, before.length, b, after.length, since)) : -1; return until < 0 ? null : { note: after.map((v, i) => i === PAID ? until : v), until }; },
    /** Whether two notes say the same, whatever is paid. */
    same: (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i] || i === PAID),
    /** He has another form now, and with it other values. */
    grow(to: number) { if (form === to) return; form = to; if (m) read(m); for (const f of listeners) f(); }, get form() { return form; },
    changed(tell: () => void) { listeners.push(tell); },
    /** He has come across one of a species. The device remembers which he has seen: it is no progress, so nobody signs it. */
    meet(species: number) { if (met.has(species)) return; met.add(species); try { Saved.set(MET, JSON.stringify([...met])); } catch { /* For this visit only. */ } },
    /** Whether he has ever come across one of a species, or been one. */
    knows: (species: number) => met.has(species) || list.some(w => Beast.species(w) === species),
    open(module: PlayModule) { begin(module); },
    /** What he has here comes from a later version of the game, so it is not shown and nothing is written over it. */
    get sealed() { return sealed; },
    /** Whether this is only to try things out. */
    get trial() { return trial > 0; },
    /** 0 offline, 1 online. */
    get side() { return side; }, settle,
    /** What he has in the campaign, empty while nothing has happened there, and the same from another device, see campaign.ts. */
    get alone() { const n = notes[0]; if (!m || !n.length) return [...n]; const id = opened(m, [], Math.max(0, wornIn(n))), plain = JSON.stringify(written(m, id)); m.play_kept_close(id); return JSON.stringify(n) === plain ? [] : [...n]; }, get met() { return [...met]; },
    adopt(note: number[]) {
      if (!side) turning.from(); let fits = true; notes[0] = [...note]; if (real && !quiet) try { Saved.set(ALONE, JSON.stringify(note)); } catch { fits = false; }
      if (!side) { worn = wears(); remember(worn); turning.to(); if (m) begin(m); } return fits;
    },
    /** Another window of this browser has gone on with it. */
    reread() { quiet = true; try { this.adopt(saved()); } finally { quiet = false; } },
    /** It comes from a later version of the game. */
    get later() { const note = notes[0]; return !m || lent<Float64Array, boolean>(m, note.length * 8, at => { new Float64Array(m!.memory.buffer, at, note.length).set(note); return m!.play_kept_newer(at, note.length) === 1; }); }, ALONE,
    clear() { notes[0] = []; Saved.set(ALONE, ''); },
    /** The highest level in a note, and how many creatures. */
    about(note: number[]) {
      const id = m ? opened(m, note) : 0n; if (!m || !id) return { level: 1, creatures: 1 }; const n = written(m, id); let level = 1; for (let s = 0; s < 10; s++) level = Math.max(level, m.play_kept_level(id, s)); m.play_kept_close(id); return { level, creatures: Math.floor((n.length - 6 - 8 * n[4]) / 3) };
    },
    /** Another player goes on here, or somebody new, who begins as any of the starters. */
    forget(anew: boolean) { Saved.set(OWED, ''); if (anew) Saved.set(FIRST, ''); Forms.forget(); },
  };
})();
