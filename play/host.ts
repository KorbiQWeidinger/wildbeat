// The game page. The forest draws itself (biomes/voltwood/host.ts) and asks `Flyer`, made
// here, for the camera and for the creatures. Everything that happens is calculated in Blood: play/root.blood moves the player, his
// joints and the camera, and play/wild.blood steers the wild ones. This file hands over the controls
// and carries the numbers to the graphics card. How a creature is drawn is in flock.ts, what only one kind of them has in its plug.ts (see plugs.ts), what was won in collection.ts.

/** On a page that shares the game's files the forest stays empty, to try moves in. */
declare const WILD: boolean;
/** The way to the game's own page; its files are in a folder of their version, BASE. `own` takes one of them. */
declare const ROOT: string;
declare const own: (file: string) => Promise<ArrayBuffer>;

interface Window {
  /** For pictures and tests, with #hold in the address. */
  flight: {
    ready: boolean;
    /** Lets the player be beaten. */
    fall(): void;
    /** Turns him into that form at once. */
    grow(form: number): Promise<void>;
    start(x: number, y: number, z: number, yaw: number): void;
    fly(seconds: number, wish?: Partial<Asked>): Record<string, number>;
    /** A moment on the way in: stage 0 is the title, 1 the blood that covers the picture, 2 the birth at a place. */
    title(w: number, h: number, stage: number, t: number, at?: [number, number, number, number]): Promise<string>;
    picture(w: number, h: number, around?: { yaw: number; up: number; far: number; wide?: number }): Promise<string>;
    /** Puts a wild one `ahead` metres in front of him, `side` to the right and `up` above, flying the same way. */
    wild(seed: number, ahead: number, side: number, up: number, form?: number, level?: number): void;
    /** Draws all in one form, to compare them: see flock.ts. */
    form(form: number): void;
    /** Flies towards the next nest from `far` metres away. The next egg there hatches in `wait` seconds. */
    nest(far: number, wait: number): { x: number; y: number; z: number; yaw: number };
    /** Lets time pass for the wild ones and the eggs while he and the camera stay. */
    wait(seconds: number): void;
    /** The wild ones: number and metres from the camera. */
    target(): number;
    /** Which form he has, and the seconds since he began to evolve, below 0 while he does not. */
    forms(): { now: number; evolving: number };
    /** The other players near him. */
    rivals(): Rival[];
    wilds(): { seed: number; level: number; size: number; metres: number; /** The same from himself. */ away: number; health: number; /** Seconds since an attack at him hit nobody. */ slipped: number; charge: number; gone: number; stun: number; kind: number; age: number; numbers: Float32Array }[];
  };
}

(() => {
  const $ = (id: string) => document.getElementById(id)!, canvas = $('view') as HTMLCanvasElement;
  const load = async <M extends BloodModule>(file: string) => {
    const x = (await WebAssembly.instantiate(await own(file), {})).instance.exports as unknown as M;
    x.__wasm_call_ctors?.(); return x;
  };
  const room = <A>(m: BloodModule, bytes: number) => { const p = m.blood_alloc(bytes, 16) >>> 0; if (!p) throw Error('out of memory'); return p as At<A>; };
  const /** Whose eggs lie in the nests. The page is not ready without him, so that nobody waits for what hatches. */ NESTS = Plugs.nests, YOUNG = (NESTS?.family ?? 0) * 3, modules = Promise.all([load<PlayModule>('play.wasm'), ...(NESTS ? [load(`${NESTS.forms[0].from}.wasm`)] : [])]), blood = load<DropsModule>('drops.wasm');

  // Nothing on the screen explains the controls. They stand in the menu.
  let started = false, clock = 0;
  const controls = Controls(canvas); Menu.begin(controls);

  // The page for trying his moves is this one too, but without the title.
  const TRY = ROOT !== './', shown = () => { started = true; $('hud').hidden = false; };
  // How he leaves the place he was born at: up and ahead, where spawn.blood has found the way free.
  const LEAVE: Asked = { turn: 0, climb: .7, flap: 1, dive: 0, lookX: 0, lookY: 0, zoom: 1, attack: 0 };
  const REST: Asked = { turn: 0, climb: 0, flap: 0, dive: 0, lookX: 0, lookY: 0, zoom: 1, attack: 0 };
  const HOME = [0, 17, 34, 0] as const, VIEW = 188, DRAWN = 72, REACH = 44, WILDS = 17, SHOWN = DRAWN + 49, EGGS = 24, SPARKS = 34, BURST = 150, GATHER = 46, STATIC = 336, LIMBS = 114;
  const cam = { x: 0, y: 17, z: 38, yaw: 0, pitch: 0, step: (dt: number, now: number) => { Rings.step(dt, cam.yaw); if (Title.step(dt)) { suit(dt); if (Title.home) Title.lay(); Drop.step(dt, Title.home); return; } clock = now; suit(dt); const front = Menu.front(dt); Drop.step(dt, Menu.isOpen, true); if (evolves(dt, now)) return; Menu.step(); move(!started ? null : Menu.isOpen ? REST : controls.asked(dt), dt, now, front); } };
  let x: PlayModule, id = 0n, start: (a: number, b: number, c: number, yaw: number) => void = () => {}, forest: Forest.Ground;
  const seen = new Float32Array(4);
  let v = new Float32Array(VIEW), beating = false, jump = 0, fails = 0, spent = -9, sputter = 0, wood = [1e9, 1e9];
  // The wild ones, and what is left of the last one caught: where, when and in which colour.
  let flock = 0n, wild: { seed: number; numbers: Float32Array; at: Float32Array; way: Float32Array; level: number; health: number; charge: number; aims: boolean; stun: number; form: number; burst: readonly [number, number, number, number]; since: number; met: number; slipped: number; shown: Float32Array; gone: number }[] = [], eggs: Egg[] = [], caught: { at: number[]; since: number; tint: number[] } | null = null;
  // How far the clock of the nests is set ahead: only for pictures, and to try out hatching with ?hatch in the address.
  let ahead = 0, turns = 0, leap = 0, nested = [1e9, 1e9]; const HATCH = new URLSearchParams(location.search).has('hatch');
  let showAt: At<Float32Array>, seedAt: At<Uint32Array>, eggAt: At<Float32Array>, /** The creature the player is, see `Beast`. */ me = 0, birds: Flock;
  const HELD = location.hash === '#hold';
  let viewAt: At<Float32Array>, strikesAt: At<Float32Array>, camAt: At<Float64Array>, woodAt: At<Float64Array>, limbsAt: At<Float32Array>;
  const aspect = () => canvas.width / Math.max(1, canvas.height);
  // Which creature the player is: the one worn, or for a visit the one in the address. A new look is put on once it has grown.
  const asked = Math.max(0, Math.floor(Number(new URLSearchParams(location.search).get('hoozap')) || 0));
  // Which of his forms the player has now, and how he turns into another one when he has chosen it: he dissolves into light and
  // comes back out of it. How he evolves is in evolve.ts.
  const CHANGES = .3, WAITS = 1.5; let shape = 0, change = -1, calm = 0, evolution: ReturnType<typeof Evolve> | null = null;
  const { seed: seedOf, species: kindOf } = Beast;
  /** Gets a creature of his ready in the form it would have. */
  const ready = (who: number) => birds.ready(seedOf(who), Forms.wants(who));
  /** How somebody with a long body holds himself, nothing for all others, see `play_limbs`: the player with 0, anybody else by his number in a fight. */
  const limbs = (who: number, form: number, flight = id) => Forms.of(form).walks && x.play_limbs(flight, flock, others, who, limbsAt, LIMBS) ? new Float32Array(x.memory.buffer as ArrayBuffer, limbsAt, LIMBS).slice() : undefined;
  const put = (form: number) => { shape = form; if (kindOf(me) !== Forms.species(form)) me = Collection.worn(); x.play_become(id, form); Collection.grow(form); arm(); };
  /** How much of him is there while he changes. */
  const whole = () => change < 0 ? 1 : change < CHANGES ? 1 - change / CHANGES : (change - CHANGES) / CHANGES;
  const suit = (dt: number) => {
    if (HELD || asked || !evolution || evolution.now) return; const want = Forms.want();
    if (change >= 0) { const was = change; change += dt; if (was < CHANGES && change >= CHANGES) put(want); if (change >= 2 * CHANGES) change = -1; return; }
    if (want === shape || !birds.has(seedOf(Forms.species(want) === kindOf(me) ? me : Collection.worn()), want) || Fights.on && !Title.hidden && Forms.species(want) === kindOf(me)) return; if (Title.hidden) put(want); else change = 0;
  };
  /** He evolves once nothing else is going on: in the world, with the menu closed and nobody fighting him. True while he does. */
  const evolves = (dt: number, now: number) => {
    const e = evolution; if (HELD || !e) return false; if (e.now && (Menu.isOpen || !Title.over || state[2] >= 0)) { e.stop(); calm = 0; }
    if (!e.now) {
      const next = Forms.due(), quiet = next > 0 && started && WILD && Title.over && !Menu.isOpen && !Drop.out && !document.hidden && !Fights.on && state[1] > 0 && state[2] < 0 && change < 0 && shape === next - 1; calm = quiet ? calm + dt : 0;
      if (!next || shape !== next - 1 || !Title.over) return false;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { if (quiet && birds.has(seedOf(me), next)) Forms.became(next); return false; }
      if (!e.ready(shape, seedOf(me)) || calm < WAITS) return false; e.begin(shape);
    }
    // What the player presses meanwhile is not done afterwards.
    controls.asked(dt); const from = e.now!.form, s = e.step(dt); if (!s) { calm = 0; return false; }
    if (s.grown && shape === from) { Forms.became(from + 1); put(from + 1); }
    x.play_where(id, camAt, 5); const [a, , c] = new Float64Array(x.memory.buffer, camAt, 3); around(a, c); x.play_alone(id, flock, others, 0);
    x.play_evolve(id, s.k, s.half, s.over, dt, aspect()); hunt(dt, now); see(canvas.height); meet(dt, canvas.height); fight(dt); greet(dt); point(); return true;
  };
  /** His body in a form, as large as it is while he evolves. */
  const bodyAs = (form: number, metre: number, tall: number) => { x.play_body(id, form, metre, tall, canvas.height, viewAt, DRAWN); return new Float32Array(x.memory.buffer as ArrayBuffer, viewAt, DRAWN).slice(); };
  /** The light and the stones around him while he evolves, see `draw` in evolve.ts. */
  const surround = (which: number) => { x.play_where(id, camAt, 5); evolution?.draw(which, v.subarray(0, 16), seen, new Float64Array(x.memory.buffer, camAt, 5)[3], canvas.height, v[87], birds.kin(seedOf(me), shape)); };
  const see = (high: number) => {
    if (!x.play_see(id, high, viewAt, VIEW, camAt, 5)) throw Error('the flight is gone');
    v.set(new Float32Array(x.memory.buffer, viewAt, VIEW)); const at = new Float64Array(x.memory.buffer, camAt, 5); [cam.x, cam.y, cam.z, cam.yaw, cam.pitch] = at;
    x.play_where(id, camAt, 5); const [bx, by, bz] = new Float64Array(x.memory.buffer, camAt, 5); seen.set([bx - cam.x, by - cam.y, bz - cam.z, 1.9]);
    seeWild(high);
  };
  // How far away the camera stands, in parts of the usual distance. The device remembers it.
  let far = 1; try { far = Number(localStorage.getItem('wildbeat.zoom')) || 1; } catch {}
  const near = (v: number) => { far = x.play_zoom(id, v); try { localStorage.setItem('wildbeat.zoom', far.toFixed(2)); } catch {} };
  // The other players, from the network to the picture.
  const OTHERS = 24, OTHER = DRAWN + 16, FLASHES = 24; let others = 0n, newsAt: At<Float64Array>, bodyAt: At<Float32Array>, flashAt: At<Float32Array>, looksAt: At<Uint32Array>, birthsAt: At<Float64Array>;
  let friends: InFlock[] = [], rivals: Rival[] = [], duels: ReturnType<typeof Duels>, comer: (who: number) => Comer = () => { throw Error('not open yet'); }, leaps: { seed: number; shown: Float32Array }[] = []; const coming = new Map<string, ReturnType<typeof Births.begin>>();
  // Above every person near stand the name and the level.
  const NAMED = 60, labels = new Map<string, ReturnType<typeof Rings.person>>(), over = (n: Float32Array, size: number) => {
    const w = n[15], up = 1.15 * size / (n[23] * w); return `translate(${((n[12] / w * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - (n[13] / w + up) * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  }, inView = (n: Float32Array) => { const w = n[15]; return w > 1 && Math.abs(n[12]) < w * .95 && Math.abs(n[13]) < w * .9; };
  const name = () => {
    const near = rivals.filter(p => p.gone < 0 && Math.hypot(...p.at) < NAMED && inView(p.numbers)), shown = near.length ? Together.shown() : null;
    for (const [id, l] of labels) if (!near.some(p => p.id === id)) { l.e.remove(); labels.delete(id); }
    for (const p of near) { const s = shown!.get(p.id); if (!s) continue; let l = labels.get(p.id); if (!l) { labels.set(p.id, l = Rings.person()); document.body.append(l.e); } l.set(s.level, s.name, p.health, p); l.e.style.transform = over(p.numbers, .7 * Forms.of(p.form).large); }
  };
  /** Nobody else is seen any more. */
  const alone = () => { friends = []; rivals = []; leaps = []; name(); };
  /** How brightly somebody crackles: before a strike of the computer, and when he is hit. */
  const charged = (glow: number, since: number) => Math.max(glow, since < .35 ? 1 - since / .35 : 0);
  const meet = (dt: number, high: number) => {
    if (!Together.on && !friends.length && !rivals.length) return;
    // He hangs in the air until he flies off by himself; until then the others are told of his birth.
    const born = Title.birth, age = born && born.phase < 1 ? Math.max(0, Births.clock - born.at) : -1;
    x.play_where(id, camAt, 5); const [a, b, c] = new Float64Array(x.memory.buffer, camAt, 5);
    if (x.play_form(id, age, born?.seed ?? 0, looksAt, 4)) Together.fly({ x: a, y: b, z: c }, seedOf(me), new Uint32Array(x.memory.buffer, looksAt, 4));
    duels.talk(id, rivals); const news = Together.news(); new Float64Array(x.memory.buffer, newsAt, news.length).set(news); x.play_others_friendly(others, Together.friendly ? 1 : 0); x.play_others_step(others, id, newsAt, news.length, dt);
    const n = x.play_others_see(others, id, high, bodyAt, OTHERS * OTHER, looksAt, OTHERS * 4, birthsAt, OTHERS * 7), all = new Float32Array(x.memory.buffer as ArrayBuffer, bodyAt, n * OTHER).slice(), looks = new Uint32Array(x.memory.buffer, looksAt, n * 4).slice(), births = new Float64Array(x.memory.buffer, birthsAt, n * 7).slice();
    const now = new Set<string>(); friends = []; rivals = [];
    for (let i = 0; i < n; i++) {
      const [seed, isBorn, birth, who] = looks.subarray(i * 4, i * 4 + 4), numbers = all.subarray(i * OTHER, i * OTHER + DRAWN), at = all.subarray(i * OTHER + DRAWN + 4, i * OTHER + DRAWN + 7), [wx, wy, wz, apart, , , , level, health, since, charge, gone, stun, form, met, slipped] = all.subarray(i * OTHER + DRAWN, (i + 1) * OTHER), f: InFlock = { seed, numbers, form, body: limbs(who, form), player: true };
      const place = births.subarray(i * 7, i * 7 + 3); if (!isBorn) rivals.push({ id: (BigInt(births[i * 7 + 5]) | BigInt(births[i * 7 + 6]) << 32n).toString(16).padStart(16, '0'), who, seed, level, health, since, charge, gone, stun, form, met, slipped, numbers, at, place });
      if (apart >= 1) continue; f.burst = [apart, wx, wy, wz]; f.charge = charged(charge, since);
      if (isBorn) {
        // The same words as his own page used, so everybody near sees the same birth.
        const [bx, by, bz, yaw, age] = births.subarray(i * 7, i * 7 + 5), key = `${birth} ${bx.toFixed(1)} ${bz.toFixed(1)}`; now.add(key);
        let b = coming.get(key); if (!b) coming.set(key, b = Births.begin({ ...comer(Beast.of(Forms.species(form), seed)), seed: birth, x: bx, y: by, z: bz, yaw, at: Births.clock - age }));
        f.whole = b.whole; f.tint = b.tint; if (b.whole <= 0) continue;
      }
      friends.push(f);
    }
    // Their attacks, each with its place from the camera.
    const m = x.play_others_strikes(others, id, flashAt, FLASHES * 28, looksAt, FLASHES), shown = new Float32Array(x.memory.buffer as ArrayBuffer, flashAt, m * 28).slice(), whose = new Uint32Array(x.memory.buffer, looksAt, m);
    leaps = [...whose].map((seed, i) => ({ seed, shown: shown.subarray(i * 28, i * 28 + 28) }));
    duels.watch(id, rivals); name();
    for (const k of coming.keys()) if (!now.has(k)) coming.delete(k);
  };
  const WOODS = 400; let sprung = 0;
  /** Writes down what stands around a place, for Blood, and returns how many numbers that is. */
  const woods = (bx: number, bz: number) => {
    const all = forest.near(bx, bz, REACH).filter(p => Math.abs(p.x - bx) < REACH + 12 && Math.abs(p.z - bz) < REACH + 12).slice(0, WOODS);
    new Float64Array(x.memory.buffer, woodAt, all.length * 7).set(all.flatMap(p => [p.x, p.y, p.z, p.shape, p.turn, p.size, p.beat])); return all.length * 7;
  };
  /** Tells him of the trees and stones around him, whenever he has gone some way. */
  const around = (bx: number, bz: number) => {
    if (Math.abs(bx - wood[0]) <= 12 && Math.abs(bz - wood[1]) <= 12 && forest.sprung() === sprung) return;
    wood = [bx, bz]; sprung = forest.sprung(); x.play_wood(id, woodAt, woods(bx, bz));
  };
  const hour = (now: number) => (HELD ? 1.8e9 + now : Date.now() / 1000) + ahead;
  // Where nests are is found out square by square, the nearest first, because looking at a new piece of land takes a while.
  const PLOT = 64; let plots: [number, number][] = [];
  const survey = (a: number, b: number) => {
    const all = forest.near(a + PLOT / 2, b + PLOT / 2, 1).slice(0, WOODS); if (!all.length) return;
    new Float64Array(x.memory.buffer, woodAt, all.length * 7).set(all.flatMap(p => [p.x, p.y, p.z, p.shape, p.turn, p.size, p.beat])); x.play_wild_nests(flock, woodAt, all.length * 7);
  };
  /** Tells the wild ones of all nests up to `now` metres around a place, and of those up to 340 one by one in the next pictures. */
  const roosts = (bx: number, bz: number, now: number) => {
    nested = [bx, bz]; plots = []; const far = (p: [number, number]) => Math.hypot(p[0] + PLOT / 2 - bx, p[1] + PLOT / 2 - bz);
    for (let i = Math.floor((bx - 340) / PLOT); i * PLOT < bx + 340; i++) for (let j = Math.floor((bz - 340) / PLOT); j * PLOT < bz + 340; j++) if (x.play_wild_nesting(i * PLOT, j * PLOT, PLOT)) plots.push([i * PLOT, j * PLOT]);
    plots.sort((p, q) => far(q) - far(p)); while (plots.length && far(plots[plots.length - 1]) < now) survey(...plots.pop()!);
  };
  const nextEgg = (now: number) => { if (!x.play_wild_nest(flock, id, hour(now), camAt, 5)) return null; const [a, b, c, yaw, wait] = new Float64Array(x.memory.buffer, camAt, 5); return { x: a, y: b, z: c, yaw, wait }; };
  /** He has beaten somebody: a light flies from there to him, and that one is his. */
  const win = (who: number, level: number, at: ArrayLike<number>, person = false) => { caught = { at: [at[0], at[1], at[2]], since: 0, tint: birds.tint(seedOf(who), kindOf(who) * 3) }; forest.push(at[0], at[1], at[2], 2.2); if (!HELD) Collection.beat(who, level, person); };
  const hunt = (dt: number, now: number, time = hour(now)) => {
    x.play_where(id, camAt, 5); const [px, , pz] = new Float64Array(x.memory.buffer, camAt, 3); if (Math.hypot(px - nested[0], pz - nested[1]) > 40) roosts(px, pz, HELD ? 400 : nested[0] > 1e8 ? 150 : 0); else if (plots.length && ++turns % 3 === 0) survey(...plots.pop()!);
    // To try it out the clock of the nests jumps ahead, but not before the last young one has left his shell.
    if (HATCH && now > leap) { const e = nextEgg(now); if (e && e.wait > 5) { ahead += e.wait - 5; leap = now + 12; } }
    x.play_wild_step(flock, id, dt, now, time);
    // One of them at a time learns what stands around him, so that no picture has to wait for all.
    const who = x.play_wild_asks(flock, camAt, 5); if (who) { const [a, b] = new Float64Array(x.memory.buffer, camAt, 2); x.play_wild_wood(flock, who, woodAt, woods(a, b)); }
    for (let seed; (seed = x.play_wild_fallen(flock, camAt, 6) >>> 0);) {
      const [a, b, c, level, mine, form] = new Float64Array(x.memory.buffer, camAt, 6).slice(); const person = duels.fell(seed, [a, b, c]); if (mine) win(Beast.of(Forms.species(form), seed), level, [a, b, c], person);
    }
  };
  // What is written down of him, see left.ts: how he stands and who is fighting him. `way` tells whether he is coming back to
  // that, has been put there, or is on his way to somewhere new.
  const SELF = 11, FOE = 14, NOTE = SELF + WILDS * FOE, BEATEN = 10, LONGEST = 30; let noteAt: At<Float64Array>, way: 'new' | 'coming' | 'there' = 'new', returning = { me: [] as number[], ghosts: [] as Ghost[], since: 0, stays: false, elsewhere: false };
  const keep = () => {
    if (HELD || !WILD || !flock || !Title.begun || way === 'coming' || Title.departs) return;
    // On his way to a new place there is nothing to come back to but the game itself.
    if (!Title.over && way === 'new') { Left.keep(Collection.side, [], [], false, Title.grave); return; }
    const n = x.play_leave(id, flock, noteAt, NOTE); if (n) { const me = Array.from(new Float64Array(x.memory.buffer, noteAt, n)); Left.keep(Collection.side, me, duels.saved(), n > SELF || me[BEATEN] === 1); }
  };
  /** Lets the computer fight in his place for as long as he was away. Offline nobody can play on for him, so there the fight waits. It ends early when he is beaten or nobody fights him any more. */
  const pass = (from: number, seconds: number): 'on' | 'over' | 'lost' => {
    let time = from;
    for (let left = Math.min(seconds, LONGEST); ; left -= .1) {
      x.play_state(id, flock, others, stateAt, STATE); const s = new Float32Array(x.memory.buffer, stateAt, STATE); if (s[2] >= 0) return 'lost'; if (!s[6]) return 'over'; if (left <= .001) return 'on';
      const d = Math.min(.1, left); clock += d; time += d; x.play_where(id, camAt, 5); const [a, , c] = new Float64Array(x.memory.buffer, camAt, 3); around(a, c);
      x.play_alone(id, flock, others, 1); x.play_fly(id, 0, 0, 0, 0, 0, 0, d, clock, aspect()); hunt(d, clock, time);
    }
  };
  // How the player stands, and those who are falling apart: where, for how long, and who it is.
  const FALLEN = 2.2, PLACED = 16; const STATE = 11; let stateAt: At<Float32Array>, state = new Float32Array(STATE), down = false, falls: { who: number; at: number[]; since: number; seed: number; form: number }[] = []; const struck = new Map<number, number>();
  /** A strong and a weak hit are heard, whoever is hit: once each time the seconds since somebody's last hit begin again. */
  const hits = new Map<number, number>();
  const beat = () => {
    for (const b of [{ seed: 0, since: state[3], met: state[8], at: seen }, ...wild, ...rivals.map(r => ({ seed: r.who, since: r.since, met: r.met, at: r.at }))]) {
      const again = b.since < (hits.get(b.seed) ?? 0); hits.set(b.seed, b.since); if (again && b.since < .3 && Math.abs(b.met - 1) > .01) window.Sound?.play(b.met > 1 ? 'hit.strong' : 'hit.weak', { metres: Math.hypot(b.at[0], b.at[1], b.at[2]) });
    }
  };
  const fight = (dt: number) => {
    x.play_state(id, flock, others, stateAt, STATE); state = new Float32Array(x.memory.buffer, stateAt, STATE).slice(); const [health, most, gone, , , , on] = state;
    Rings.set('health', { part: health / most, of: [health, most].map(v => Math.ceil(v / most * Collection.strength().values[0])) as [number, number], stopped: state[10] > 0 }); Rings.struck({ since: state[3], met: state[8], slipped: state[9] }); beat(); Fights.on = on > 0;
    // Kept longer than they are seen, so that somebody who stays listed as beaten does not leave twice.
    falls = falls.filter(f => (f.since += dt) < 6);
    const begin = (who: number, seed: number, form: number, at: ArrayLike<number>) => { if (!falls.some(f => f.who === who)) { falls.push({ who, seed, form, at: [at[0] + cam.x, at[1] + cam.y, at[2] + cam.z], since: 0 }); Births.part({ ...comer(Beast.of(Forms.species(form), seed)), seed: seed % 65536, x: at[0] + cam.x, y: at[1] + cam.y, z: at[2] + cam.z }); window.Sound?.play(Forms.plug(form).breaks, { metres: Math.hypot(at[0], at[1], at[2]) }); } };
    for (const b of wild) {
      if (b.gone >= 0) begin(b.seed, b.seed, b.form, b.at);
      const last = struck.get(b.seed); if (last !== b.shown[12]) { struck.set(b.seed, b.shown[12]); if (last !== undefined && b.shown[9] < .3) Plugs.cry(b.shown[16], { metres: Math.hypot(b.at[0], b.at[1], b.at[2]) }); }
    }
    for (const r of rivals) if (r.gone >= 0) begin(r.who, r.seed, r.form, r.at);
    for (const { seed, shown } of leaps) { if (shown[9] < .3 && struck.get(seed) !== shown[12]) Plugs.cry(shown[16], { metres: Math.hypot(shown[3], shown[4], shown[5]) }); struck.set(seed, shown[12]); }
    if (struck.size > 60) for (const seed of struck.keys()) if (!wild.some(b => b.seed === seed) && !leaps.some(l => l.seed === seed)) struck.delete(seed);
    if (gone < 0) down = false; else if (gone < 1) begin(-1, seedOf(me), shape, seen);
    // Beaten. Once the lightning has died away the next one comes into the world.
    if (gone > FALLEN && !down) { down = true; Fights.on = false; fall(); }
  };
  // Whoever comes near shows his level and his health for a moment, and again when he is hit. One at a time, so that no
  // drop covers another.
  const MEET = 40, COMES = 130, PART = 60, SHOWS = 3, FADES = .3, met = new Map<number, number>(), foe = { seed: -1, left: 0 }, { e: ring, set: tell } = Rings.foe(), second = Rings.foe(); let warned = { seed: 0, left: 0 }, aim = 0; document.body.append(ring, second.e);
  // Its drop stays inside the picture and beside what stands at the top. When he is out of the picture it waits at the
  // edge on his side.
  const EDGE = 34, HIGH = 23, corners = ['hud', 'online', 'news'].map(id => document.getElementById(id)!);
  // The further away he is, the smaller his drop, so that whoever runs away sees whether he gains ground.
  const sides = new Map<number, number>(), place = (n: Float32Array, at: ArrayLike<number>, seed: number) => {
    const size = at[3], nearby = 1.12 - .5 * Math.min(1, Math.max(0, Math.hypot(at[0] - seen[0], at[1] - seen[1], at[2] - seen[2]) - 8) / 40);
    const w = n[15], wide = innerWidth / 2, high = innerHeight / 2, boxes = corners.map(e => e.getBoundingClientRect()), hud = boxes[0], side = innerWidth - hud.right + EDGE / 2, top = hud.top + HIGH, low = HIGH + 14;
    // From the middle of the picture to the middle of the drop. Whoever is behind is mostly to the side.
    // Straight behind he keeps to the side he was on, or his drop would jump from one edge to the other.
    if (w > 0 || Math.abs(n[12]) > -w * .5 || !sides.has(seed)) { if (sides.size > 40) sides.clear(); sides.set(seed, Math.sign(n[12]) || 1); }
    let px = w > 0 ? n[12] / w * wide : sides.get(seed)! * Math.max(Math.abs(n[12]), -w) * wide, py = (w > 0 ? -n[13] / w : -n[13]) * high - (w > 1 ? 1.15 * size / (n[23] * w) * high + HIGH : 0);
    const out = Math.max(Math.abs(px) / (wide - side), -py / (high - top), py / (high - low)); if (w <= 0 || out > 1) { px /= out; py /= out; }
    for (const b of boxes) if (b.width && px + wide > b.left - EDGE / 2 - 6 && px + wide < b.right + EDGE / 2 + 6) py = Math.max(py, b.bottom + 18 + HIGH - high);
    return `translate(${(px + wide).toFixed(1)}px,${(py + high).toFixed(1)}px) translate(-50%,-50%) scale(${nearby.toFixed(2)})`;
  };
  /** Who has this number, wherever he is. */
  const rival = (who: number) => wild.find(b => b.seed === who) ?? persons().find(r => r.seed === who);
  /** The players without their name above them, by their number in a fight. */
  const persons = () => rivals.filter(r => r.gone < 0 && !labels.has(r.id)).map(r => ({ seed: r.who, level: r.level, health: r.health, since: r.since, met: r.met, slipped: r.slipped, numbers: r.numbers, at: [...r.at, 1], person: true }));
  const greet = (dt: number) => {
    type Near = NonNullable<ReturnType<typeof rival>>; const far = (b: Near) => Math.hypot(b.at[0], b.at[1], b.at[2]), inside = (b: Near) => inView(b.numbers);
    for (const seed of met.keys()) { const b = rival(seed); if (!b || far(b) > PART) met.delete(seed); }
    foe.left -= dt;
    // The one the player has as his target keeps it.
    const held = aim = Menu.isOpen ? 0 : x.play_target(id) >>> 0; const mine = held ? rival(held) : undefined;
    // Whoever is on his way to the player shows from afar on which side he comes.
    const comer = held || Menu.isOpen || state[2] >= 0 ? undefined : wild.filter(b => b.aims && b.gone < 0 && far(b) < COMES).sort((a, b) => far(a) - far(b))[0];
    if (mine) { foe.seed = held; foe.left = SHOWS; met.set(held, mine.health); tell(mine.level, mine.health, mine, held); }
    else if (comer) { foe.seed = comer.seed; foe.left = SHOWS; met.set(comer.seed, comer.health); tell(comer.level, comer.health, comer, comer.seed); }
    else if (!Menu.isOpen && state[2] < 0) {
      let next: typeof wild[number] | null = null, first = Infinity;
      for (const b of wild) {
        const last = met.get(b.seed), hit = last !== undefined && b.health < last, d = far(b); if (hit) met.set(b.seed, b.health);
        if (!inside(b) || !(hit || last === undefined && d < MEET && foe.left < -FADES)) continue;
        if (d - (hit ? 1000 : 0) < first) { first = d - (hit ? 1000 : 0); next = b; }
      }
      if (next) {
        met.set(next.seed, next.health); foe.seed = next.seed; foe.left = SHOWS; tell(next.level, next.health, next, next.seed);
      }
    }
    // Whoever else is about to strike nearby has a drop of his own for that moment.
    warned.left -= dt; if (!Menu.isOpen && state[2] < 0 && warned.left <= 0) { const o = wild.find(b => b.aims && b.charge > 0 && b.gone < 0 && b.seed !== foe.seed && far(b) < MEET); if (o) warned = { seed: o.seed, left: 1.2 }; }
    const other = warned.left > 0 && warned.seed !== foe.seed && state[2] < 0 && !Menu.isOpen ? wild.find(b => b.seed === warned.seed && b.gone < 0) : undefined;
    second.e.classList.toggle('on', !!other); if (other) { second.set(other.level, other.health, undefined, other.seed); second.e.classList.toggle('strikes', other.charge > 0); second.e.style.transform = place(other.numbers, other.at, other.seed); }
    const b = foe.left > -FADES && state[2] < 0 ? rival(foe.seed) : undefined, on = !!b && (b.seed === held || b.seed === comer?.seed || inside(b));
    if (!on) foe.left = Math.min(foe.left, -FADES); else { tell(b.level, b.health, b, b.seed); if ('form' in b) Collection.meet(Forms.species(b.form)); }
    ring.classList.toggle('on', on && foe.left > 0); if (!on) return; ring.classList.toggle('human', 'person' in b); ring.classList.toggle('strikes', !('person' in b) && b.aims && b.charge > 0);
    ring.style.transform = place(b.numbers, b.at, b.seed);
  };
  // A yellow light on a short piece of the picture's edge shows the way to the closest player, as on a compass: at the top he is
  // ahead, at the bottom behind. Once his name stands in the picture, or his drop, it is not needed.
  const edge = document.createElement('div'); edge.className = 'toward'; edge.setAttribute('aria-hidden', 'true'); edge.innerHTML = '<i></i>'.repeat(4); document.body.append(edge);
  const lights = [...edge.children] as HTMLElement[], FAR = -9999;
  const point = () => {
    const to = Menu.closest && !Menu.isOpen && Title.over ? Together.nearest : null, on = !!to && !labels.has(to.id) && !(ring.classList.contains('on') && rivals.some(r => r.id === to.id && r.who === foe.seed)); edge.classList.toggle('on', on); if (!on) return;
    const turn = Math.atan2(to.x - cam.x - seen[0], cam.z + seen[2] - to.z) - cam.yaw, sin = Math.sin(turn), cos = Math.cos(turn), wide = innerWidth, high = innerHeight, far = Math.min(wide / 2 / Math.abs(sin), high / 2 / Math.abs(cos));
    const px = wide / 2 + sin * far, py = high / 2 - cos * far, side = Math.abs(sin) * high > Math.abs(cos) * wide;
    // One light for each side: top, bottom, left, right. Near a corner it goes on round it, as if the edge were one line.
    const lies = (own: boolean, along: number, off: boolean, back: number, end: boolean, long: number) => own ? along : off ? FAR : end ? long + back : -back;
    const across = [py, high - py].map((back, k) => lies(!side && (k ? cos < 0 : cos > 0), px, !side, back, sin > 0, wide)), down = [px, wide - px].map((back, k) => lies(side && (k ? sin > 0 : sin < 0), py, side, back, cos < 0, high));
    across.forEach((v, k) => { lights[k].style.transform = `translateX(${v.toFixed(1)}px)`; }); down.forEach((v, k) => { lights[2 + k].style.transform = `translateY(${v.toFixed(1)}px)`; });
  };
  /** What the level gives: the drop, his stamina, and how strong those are that come from now on. */
  const level = () => { const s = Collection.strength(); Rings.set('level', { part: s.experience / s.needed, shown: s.level, of: [s.experience, s.needed] }); };
  const arm = () => { if (!id) return; const s = Collection.strength(); x.play_become(id, shape); x.play_reserve(id, s.now[1], s.now[3], s.now[4], s.now[5]); x.play_strength(id, s.level, s.now[0], s.now[2]); if (flock) x.play_wild_near(flock, s.level); x.play_choose(id, Attacks.now(0).kind, Attacks.now(1).kind, Attacks.now(2).kind, Attacks.now(3).kind, s.level); };
  let homes: { seed: number; at: Float32Array }[] = [], homely = 1;
  const seeWild = (high: number) => {
    const n = x.play_wild_see(flock, id, high, showAt, WILDS * SHOWN, seedAt, WILDS), all = new Float32Array(x.memory.buffer, showAt, n * SHOWN).slice();
    wild = [...new Uint32Array(x.memory.buffer, seedAt, n)].map((seed, i) => ({ seed, numbers: all.subarray(i * SHOWN, i * SHOWN + DRAWN), at: all.subarray(i * SHOWN + DRAWN, i * SHOWN + DRAWN + 4), way: all.subarray(i * SHOWN + DRAWN + 4, i * SHOWN + DRAWN + 8), level: all[i * SHOWN + DRAWN + 8], health: all[i * SHOWN + DRAWN + 9], charge: all[i * SHOWN + DRAWN + 10], aims: all[i * SHOWN + DRAWN + 47] > 0, since: all[i * SHOWN + DRAWN + 11], met: all[i * SHOWN + DRAWN + 46], slipped: all[i * SHOWN + DRAWN + 48], stun: all[i * SHOWN + DRAWN + 44], form: all[i * SHOWN + DRAWN + 45], shown: all.subarray(i * SHOWN + DRAWN + 12, i * SHOWN + DRAWN + 40), burst: [...all.subarray(i * SHOWN + DRAWN + 23, i * SHOWN + DRAWN + 24), ...all.subarray(i * SHOWN + DRAWN + 40, i * SHOWN + DRAWN + 43)] as unknown as readonly [number, number, number, number], gone: all[i * SHOWN + DRAWN + 43] }));
    const at = x.play_wild_homes(flock, id, eggAt, EGGS * 6, seedAt, EGGS), stand = new Float32Array(x.memory.buffer, eggAt, at * 4).slice(); homes = [...new Uint32Array(x.memory.buffer, seedAt, at)].map((seed, i) => ({ seed, at: stand.subarray(i * 4, i * 4 + 4) }));
    const m = x.play_wild_eggs(flock, id, eggAt, EGGS * 6, seedAt, EGGS), laid = new Float32Array(x.memory.buffer, eggAt, m * 6).slice();
    eggs = [...new Uint32Array(x.memory.buffer, seedAt, m)].map((seed, i) => ({ seed, at: laid.subarray(i * 6, i * 6 + 4), turn: laid[i * 6 + 4], age: laid[i * 6 + 5] }));
  };
  const move = (w: Asked | null, dt: number, now: number, front: ReturnType<typeof Menu.front> = null) => {
    x.play_where(id, camAt, 5); const [bx, by, bz] = new Float64Array(x.memory.buffer, camAt, 5);
    around(bx, bz);
    if (w?.attack) x.play_attack(id, w.attack);
    // While the menu is open the camera is at his front, and the computer flies him.
    x.play_front(id, front?.k ?? 0, front?.x ?? 0, front?.y ?? 0, front?.wide ?? 2, front?.high ?? 2); x.play_alone(id, flock, others, document.hidden ? 1 : front?.k ?? 0);
    if (w && w.zoom !== 1) near(far * w.zoom);
    if (w) x.play_fly(id, w.turn, w.climb, w.flap, w.dive, w.lookX, w.lookY, dt, now, aspect());
    if (caught && (caught.since += dt) > 1.4) caught = null;
    if (w && WILD) hunt(dt, now);
    see(canvas.height); meet(dt, canvas.height); if (w && WILD) { fight(dt); greet(dt); point(); } controls.afoot = v[140] > 1.5;
    // The number of the attack counts up with each one.
    if (v[116] !== jump) { jump = v[116]; if (v[113] < .3) Plugs.cry(v[120]); }
    // Each wing beat is a gust for whatever hangs around him.
    if (v[103] > .5 && !beating) forest.push(bx, by - 1, bz, 1.6); beating = v[103] > .5 && v[100] < .9;
    const most = Collection.strength().values[1]; Rings.set('stamina', { part: v[95], of: [v[95] * most, most], worn: v[96] > .5 });
    // He was too tired for a move; for an attack he begins to come apart and falls back together. Behind the menu the computer flies him.
    if (v[151] !== fails) { const more = v[151] > fails; fails = v[151]; if (more && w && !Menu.isOpen) { spent = fails % 1 ? now : -9; Rings.deny('stamina'); window.Sound?.play('hoozap.tired'); } }
    sputter = now - spent < .5 ? .42 * Math.abs(Math.sin((now - spent) * 6 * Math.PI)) * (1 - (now - spent) / .5) : 0;
  };

  const burst = () => [v[115], v[128], v[129], v[130]] as const; // how far he has come apart, and the way he goes in his own axes
  // Beside each crystal: what a hit took from it, or that it was missed.
  const practise = new URLSearchParams(location.search).has('practise'), words: HTMLElement[] = [], places: [number, number][] = [];
  const say = (targets: Float32Array) => {
    for (let i = 0; i < targets.length / 9; i++) {
      const t = targets.subarray(i * 9, i * 9 + 9), hit = t[5] < t[6], age = Math.min(t[5], t[6]);
      const word = words[i] ??= document.body.appendChild(Object.assign(document.createElement('span'), { className: 'struck' }));
      const at = [0, 1, 3].map(r => v[r] * t[0] + v[4 + r] * t[1] + v[8 + r] * t[2] + v[12 + r]);
      word.hidden = age > 1.1; if (word.hidden) continue;
      word.textContent = hit ? `−${t[8]}` : 'Miss'; word.style.opacity = String(Math.min(1, (1.1 - age) * 2.5));
      // He soon flies past it. Then the word stays where it was last seen, inside the picture.
      const inside = (k: number) => Math.min(88, Math.max(12, k * 100)); if (at[2] > 3) places[i] = [inside(at[0] / at[2] * .5 + .5), inside(.5 - at[1] / at[2] * .5) - 6];
      const [left, top] = places[i] ?? [50, 35]; word.style.left = `${left}%`; word.style.top = `${top - age * 5}%`;
    }
  };
  let fall = () => {}, solid = (_clock: number) => 0, light = (_clock: number) => {}, steam = (_lens: Float32Array) => {};
  const open = async (f: Forest.Ground) => {
    forest = f; const gl = f.gl, [play, young] = await modules; x = play;
    viewAt = room(x, VIEW * 4); strikesAt = room(x, 1120); camAt = room(x, 48); limbsAt = room(x, LIMBS * 4); stateAt = room(x, STATE * 4); woodAt = room(x, WOODS * 56); showAt = room(x, WILDS * SHOWN * 4); seedAt = room(x, Math.max(WILDS, EGGS) * 4); eggAt = room(x, EGGS * 24);
    others = x.play_others(); noteAt = room(x, NOTE * 8); newsAt = room(x, 64 * 88); bodyAt = room(x, OTHERS * OTHER * 4); looksAt = room(x, OTHERS * 16); flashAt = room(x, FLASHES * 112); birthsAt = room(x, OTHERS * 56);
    // He costs about a hundred thousand triangles, so on a phone the forest gives up some of its own.
    if (f.small) f.Q.detail = .5;

    const TEXT = 65536, textX = room<Uint8Array>(x, TEXT);
    const program = (vs: string, fs: string) => {
      const p = gl.createProgram(), at: Record<string, WebGLUniformLocation | null> = {};
      for (const [t, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(t)!; gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(`shader: ${gl.getShaderInfoLog(s)}`);
      }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? 'link');
      return { p, u: (n: string) => at[n] ??= gl.getUniformLocation(p, n) };
    };
    // Making the text may move the memory, so its buffer is only looked up afterwards.
    const read = (m: BloodModule, at: number, n: number) => new TextDecoder().decode(new Uint8Array(m.memory.buffer, at, n));
    const own = (i: number) => { const n = x.play_shader(i, textX, TEXT); return read(x, textX, n); };
    const air = program(own(8), own(9)), places = program(own(12), own(13)), placed = room<Float32Array>(x, PLACED * 24 * 4), shade = program(own(10), own(11)), scene = (fragment: string) => fragment.replace('void main(){', 'void bare_(){') + own(15);
    // Every plugged creature gets ready what it draws its own attacks with, see plugs.ts.
    const tools = (p: Plug): PlugTools => ({ gl, x, program, shader: n => own(Plugs.shader(p.family, n)), scene, room: bytes => room(x, bytes), dye: (seed, form) => birds.kin(seed, form), tint: (seed, form) => birds.tint(seed, form) });
    const plugged = [...Plugs.all].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0)).flatMap(p => p.attacks ? [p.attacks(tools(p))] : []);

    Collection.open(x); birds = Flock(gl, young ? [[YOUNG, young]] : [], f.small, load, own(14), own(15)); evolution = Evolve(gl, birds, load, () => { const f = Forms.of(shape); return f.soles ? f.soles * f.unit : seen[1] + v[33]; });
    // He begins in the form he had last. If it can't be had he begins in the first one.
    me = asked || Collection.worn();
    if (!HELD || kindOf(me)) { shape = asked ? 0 : Forms.want(); try { await birds.ready(seedOf(me), shape); } catch (e) { console.error(e); shape = kindOf(me) * 3; } Collection.grow(shape); }
    // One of another species is put on together with its form, see `suit`.
    const dress = async (who: number) => { if (kindOf(who) !== kindOf(me)) { await ready(who); return; } await birds.ready(seedOf(who), shape); if (kindOf(who) === Forms.species(shape) && (who === Collection.worn() || who === asked)) me = who; };
    await birds.ready(seedOf(me), shape);
    let worn = Collection.worn(); level();
    Collection.changed(() => { level(); arm(); if (Collection.worn() !== worn) { worn = Collection.worn(); if (!Title.leaving) void dress(worn); } });
    Collection.dresses(ready); Attacks.changed(arm);
    flock = x.play_wild_open(); if (!flock) throw Error('no room for the wild ones');
    // `?wild=water` in the address of a preview: the wild ones count as water or fire, to try strong and weak hits.
    if (Saved.test) { const of = { water: 2, fire: 3, frost: 4, stone: 5 }[new URLSearchParams(location.search).get('wild') ?? '']; if (of) x.play_wild_element(flock, of); }
    duels = Duels(x, flock, others, bytes => room(x, bytes), { won: (who, level, at) => win(who, level, at, true), me: () => ({ who: me, level: Collection.strength().level }) });

    // Whoever leaves the team has a flight of his own while he is seen before the blood.
    let farewell = 0n; /** The forms in which those left who are gone, by their numbers. */ const left = new Map<number, number>(), leftAs = (who: number) => left.get(who) ?? kindOf(who) * 3, leaver = new Float32Array(DRAWN), none = gl.createVertexArray();
    const shells = NESTS?.eggs?.(tools(NESTS), young);

    start = (a, b, c, yaw) => { const old = id; id = x.play_start(a, b, c, yaw, aspect()); if (!id) { id = old; throw Error('no room for a flight'); } if (old) x.play_end(old); x.play_zoom(id, far); arm(); if (!HELD) x.play_wounded(id, Pledge.returned(a, c)); if (practise) x.play_practise(id); wood = [1e9, 1e9]; nested = [1e9, 1e9];
      // Whoever he has does not come any more.
      const won = HELD ? [] : Collection.list(), at = room<Uint32Array>(x, won.length * 4 + 4); new Uint32Array(x.memory.buffer, at, won.length).set(won); x.play_wild_clear(flock, at, won.length); x.blood_free(at, won.length * 4 + 4);
      const who = asked || Collection.worn(); if (who !== me) void dress(who);
    };
    // When the page was loaded again the forest grows where he was.
    const run = Left.running?.side === Collection.side ? Left.running : null, [px, py, pz, pw] = run?.me ?? []; if (run?.me.length) start(px, py, pz, pw); else start(...HOME); see(canvas.height);
    // The title, and how he comes into the world, are in title.ts, in his colour.
    const FLAME: Vec3 = [.9, .33, .05]; comer = who => { const form = kindOf(who) * 3, seed = seedOf(who), tint = Forms.plug(form).dawn?.(birds.kin(seed, form)) ?? birds.tint(seed, form); return { species: Forms.of(form).key, tint: tint.some(v => v > 0) ? tint : FLAME }; };
    const paint: Painter = (a, b) => program(own(a), own(b)), space = <A>(bytes: number) => room<A>(x, bytes);
    // Who is to come out of the next drop, until he is worn.
    let goal = -1, patient = 0, had = Collection.worn(); Collection.changed(() => { if (Collection.worn() !== had) { had = Collection.worn(); goal = -1; } });
    await Drop.open(gl, await blood, {
      // After a defeat it is the drop of the one who was lost, and letting it fall is the farewell.
      blood: () => Title.departs && Title.parting ? Look.blood(birds.kin(seedOf(Title.parting), leftAs(Title.parting))) : Look.blood(birds.kin(seedOf(Collection.worn()), Forms.want())),
      there: () => Title.departs ? Title.cuts : (!window.voltwood?.growing || performance.now() > patient) && goal < 0 && me === Collection.worn() && shape === Forms.want() && change < 0,
      grown: () => Title.full,
      next() {
        if (Title.departs) { Title.depart(); return; }
        const all = Collection.list(), own = kindOf(Collection.worn()), any = <T>(of: T[]) => of[Math.floor(Math.random() * of.length)];
        // First which kind, so that the many of one do not hide the few of another; then one of them, as far grown as it can be.
        const kinds = [...new Set(all.map(kindOf))].filter(k => k !== own), kind = kinds.length ? any(kinds) : own, one = any(all.filter(w => kindOf(w) === kind && w !== Collection.worn()));
        Forms.grown(kind); if (one === undefined) return; goal = one; patient = performance.now() + 5000;
        // Whoever has started in the meantime stays who he is.
        void ready(one).then(() => { if (goal !== one || !Title.home) return; Collection.wear(one); Title.become(comer(one), ready(one)); }, e => { console.error(e); if (goal === one) goal = -1; });
      },
    }, $('cover'));
    Births.open(gl, x, paint, space); for (const name of [...Object.values(Plugs.cries), 'hit.strong', 'hit.weak']) window.Sound?.prepare(name);
    await Title.open(gl, x, paint, space, {
      start, land(at) { const place = room<Float64Array>(x, 32); new Float64Array(x.memory.buffer, place, 4).set(at); x.play_land(Forms.wants(Collection.worn()), place, 4, Math.floor(Math.random() * 1e6)); const found = [...new Float64Array(x.memory.buffer, place, 4)]; x.blood_free(place, 32); return found; },
      beside(at, close) { const place = room<Float64Array>(x, 32); x.play_beside(place, 4, Forms.wants(Collection.worn()), at.x, at.y, at.z, close ? 1 : 0, Math.floor(Math.random() * 1e6)); const found = [...new Float64Array(x.memory.buffer, place, 4)]; x.blood_free(place, 32); return found; },
      title(t, dt, calm) { x.play_title(id, t, dt, aspect(), calm); see(canvas.height); },
      born(phase, swing, dt) {
        x.play_swing(id, swing); if (!phase) { x.play_hang(id, dt, aspect()); if (WILD) hunt(dt, clock); see(canvas.height); meet(dt, canvas.height); return; }
        clock += dt; move(phase === 1 ? LEAVE : controls.asked(dt), dt, clock);
      },
      gone(dt) { clock += dt; if (WILD) hunt(dt, clock); see(canvas.height); },
      arrived() { x.play_swing(id, 0); shown(); },
      async back() {
        way = 'coming'; if (!Collection.side) await Campaign.enters(); const side = Collection.side, run = Left.take(), seed = asked || (side && await Chain.had, Collection.worn()); Title.become(comer(seed), ready(seed));
        const nowhere = (at?: number[]) => { if (at?.length) Title.fell({ x: at[0], z: at[2] }); else if (run?.side === side && run.grave) Title.fell(run.grave); Left.over(side); way = 'new'; return null; };
        const stays = run?.side === side && run.me.length > 0; let m = stays ? run : Left.fight(side);
        if (side && (Pledge.left || Pledge.back)) {
          await Together.fight(); const p = Pledge.back;
          // The other one's device knows where the computer has flown him and what is left of him.
          if (p) { const [, , , yaw = 0, , , strength = .6] = m?.me ?? []; returning = { me: [p.x, p.y, p.z, yaw, 0, 11, strength, p.part, 0, 0, 0, ...m?.me.slice(SELF) ?? []], ghosts: m?.ghosts ?? [], since: 0, stays: true, elsewhere: true }; return [p.x, p.y, p.z, yaw]; }
          // It is over. What came of it follows from what they have told.
          if (Pledge.told === Pledge.LOST) return nowhere(m?.me); if (Pledge.told === Pledge.WON) m = stays ? { ...run, me: run.me.slice(0, SELF), ghosts: [] } : null;
        }
        if (!m?.me.length) return nowhere();
        if (m.me[BEATEN] === 1) { beaten(); return nowhere(m.me); }
        returning = { me: m.me, ghosts: m.ghosts, since: m.at, stays, elsewhere: false }; return m.me.slice(0, 4);
      },
      resume() {
        const c = returning, first = way === 'coming', now = Date.now();
        if (first) { way = 'there'; const at = room<Float64Array>(x, c.me.length * 8); new Float64Array(x.memory.buffer, at, c.me.length).set(c.me); x.play_rejoin(id, flock, at, c.me.length); x.blood_free(at, c.me.length * 8); duels.again(c.ghosts); }
        else if (c.elsewhere && Pledge.newest) {
          // The computer has flown on with him while the forest grew.
          const p = Pledge.newest, me = [p.x, p.y, p.z, ...c.me.slice(3, 7), p.part, 0, 0, 0], at = room<Float64Array>(x, SELF * 8); new Float64Array(x.memory.buffer, at, SELF).set(me); x.play_rejoin(id, flock, at, SELF); x.blood_free(at, SELF * 8);
        }
        // While another device plays on for him, nothing happens to him here.
        const how = c.elsewhere ? 'on' : c.me.length > SELF ? pass(c.since / 1000, Collection.side ? (now - c.since) / 1000 : 0) : 'over'; c.since = now;
        // Beaten while the forest grew, he is seen falling.
        if (first && how === 'lost') { beaten(); Left.over(Collection.side); return 'lost'; }
        if (first && how === 'over' && !c.stays) { Left.over(Collection.side); return 'over'; }
        keep(); return 'on';
      },
      wait(dt) { clock += dt; see(canvas.height); meet(dt, canvas.height); },
      // As if he had closed the page: a fight waits for him, and with others the computer plays on for him.
      leaves() { evolution?.stop(); keep(); alone(); way = 'new'; Menu.close(); Fights.on = false; Together.enter(false); Together.meet(''); if (Collection.side) { Together.stop(); void Together.join(); } },
      home() { Campaign.home(); alone(); start(...HOME); state = new Float32Array(STATE); state[2] = -1; down = false; see(canvas.height); },
      parting(seed, t, dt, calm) {
        if (!farewell) { farewell = x.play_start(0, 400, 0, 0, aspect()); if (farewell) x.play_become(farewell, leftAs(seed)); } const part = farewell ? x.play_parting(farewell, t, dt, aspect(), calm) : -1;
        if (part < 0) { if (farewell) x.play_end(farewell); farewell = 0n; return -1; }
        x.play_see(farewell, canvas.height, viewAt, VIEW, camAt, 5); const n = new Float32Array(x.memory.buffer, viewAt, VIEW); leaver.set(n.subarray(16, 80)); leaver.set(n.subarray(132, 140), 64); return part;
      },
    }, comer(me));
    if (TRY || HATCH) Title.skip();
    if (HATCH) { roosts(HOME[0], HOME[2], 150); const e = nextEgg(0); if (e) start(e.x + Math.sin(e.yaw) * 40, e.y + 6, e.z - Math.cos(e.yaw) * 40, e.yaw + Math.PI); }

    /** Beaten while he was away. */
    const beaten = () => { lose(); const next = Collection.worn(); Title.become(comer(next), ready(next)); };
    // The player was beaten: one of theirs is gone. They say goodbye to it and go on from the home screen as the one they are now.
    const lose = () => { const had = Forms.wants(Collection.worn()), gone = Collection.lose(who => birds.look(seedOf(who), kindOf(who) * 3).met); if (gone < 0) return; left.set(gone, kindOf(gone) === Forms.species(shape) ? shape : had); const all = Collection.list(); Title.lost(gone, Forms.of(leftAs(gone)).name, Forms.of(kindOf(gone) * 3).name, all.filter(w => kindOf(w) === kindOf(gone)).length, all.length, birds.ready(seedOf(gone), leftAs(gone))); Forms.fell(); }, leave = (beaten: boolean) => {
      evolution?.stop();
      x.play_where(id, camAt, 5); const [a, , c] = new Float64Array(x.memory.buffer, camAt, 3); Menu.close(); if (Title.over) Together.enter(false);
      const next = Collection.worn(); Title.again(comer(next), { x: a, z: c }, ready(next), beaten);
    };
    fall = () => { lose(); Left.over(Collection.side); way = 'new'; leave(true); };
    // How a fight ended that he had left. In the world he comes apart like anybody who is beaten.
    Pledge.on({ lost() { if (Title.over && state[2] < 0) x.play_wounded(id, 0); else fall(); }, won: (who, level) => Collection.beat(who, level, true), hurt: part => { x.play_wounded(id, part); return Title.over; } });
    // Behind another window nothing is drawn, but the others still see him. The computer flies him on, so that nobody hides there.
    let behind = 0; setInterval(() => {
      const now = performance.now(), gone = behind ? Math.min(1.5, (now - behind) / 1000) : 0; behind = document.hidden ? now : 0; if (!document.hidden || !started || !Together.on || !Title.over || HELD) return;
      for (let left = gone; left > .001; left -= .1) { const d = Math.min(.1, left); clock += d; if (!evolves(d, clock)) move(REST, d, clock); }
    }, 250);
    // Between offline and online he is somebody else with a world of his own. Whoever has just been beaten has lost first.
    Collection.turn({ from() { evolution?.stop(); if (WILD && Title.over && !down && state[2] >= 0 && state[1] > 0) { lose(); Left.over(Collection.side); } else if (Title.over) keep(); Fights.on = false; }, to() { leave(false); }, owed: lose }); Collection.settle(); Campaign.begin();
    setInterval(keep, 500); addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

    // What flock.ts needs of him: his feet stand further back in the view.
    const body = new Float32Array(DRAWN), mine = () => { body.set(v.subarray(16, 80)); body.set(v.subarray(132, 140), 64); return body; };
    // What is seen of everybody who is where he is not at home, over water and lava. See places.blood.
    steam = lens => {
      const n = Title.hidden || Title.part > 0 || evolution?.now ? 0 : x.play_places(id, flock, others, placed, PLACED * 24); if (!n) return;
      const all = new Float32Array(x.memory.buffer, placed, n * PLACED); gl.useProgram(places.p); gl.uniform1i(places.u('uDepth'), 4); gl.uniformMatrix4fv(places.u('lens'), false, lens); gl.uniform1f(places.u('time'), clock % 1000);
      gl.bindVertexArray(none); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (let i = 0; i < n; i++) { gl.uniform4fv(places.u('body'), all.subarray(i * PLACED, (i + 1) * PLACED)); gl.drawArrays(gl.TRIANGLES, 0, 26 * 6); } gl.blendFunc(gl.ONE, gl.ONE);
    };
    /** He crackles before he strikes, and for a moment when he is hit. */
    solid = clock => {
      if (Title.part > 0) { const seed = seedOf(Title.parting), form = leftAs(Title.parting); return birds.solid([{ seed, numbers: leaver, form, body: limbs(0, form, farewell), me: true, whole: Title.part, tint: birds.tint(seed, form) }], clock); }
      const laid = eggs.length && shells ? shells(eggs, v.subarray(0, 16), clock) : 0;
      surround(0); return laid + birds.solid([...(Title.hidden || state[2] >= .55 || burst()[0] >= 1 ? [] : evolution?.now ? evolution.show(seedOf(me), bodyAs, limbs(0, shape)) : [{ seed: seedOf(me), numbers: mine(), form: shape, body: limbs(0, shape), me: true, whole: Math.min(Title.whole, whole()), tint: Title.tint, burst: state[2] >= 0 ? [state[2] / .55, 0, .5, .5] as const : sputter ? [sputter, 0, 1, 0] as const : burst(), charge: Math.max(charged(state[4], state[3]), v[124]) }]), ...friends, ...wild.filter(b => b.burst[0] < 1).map(b => ({ ...b, body: limbs(b.seed, b.form), charge: charged(b.charge, b.since) }))], clock);
    };
    // Light is added after the sky: the shine of their feathers and their sparks.
    if (run) Title.resume();
    light = clock => {
      gl.enable(gl.BLEND);
      if (Title.part > 0) { gl.blendFunc(gl.ONE, gl.ONE); birds.light(); gl.disable(gl.BLEND); return; }
      // First the shade he throws on the ground.
      if (!Title.hidden && burst()[0] < 1 && v[150] > .01) { gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.useProgram(shade.p); gl.uniformMatrix4fv(shade.u('lens'), false, v.subarray(0, 16)); gl.uniform4fv(shade.u('spot'), v.subarray(144, 148)); gl.uniform4fv(shade.u('lie'), v.subarray(148, 152)); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); surround(1); gl.blendFunc(gl.ONE, gl.ONE);
      birds.light();
      // Of many bolts in one place only the brightest counts, or they would blind.
      gl.blendEquation(gl.MAX); surround(2); gl.blendEquation(gl.FUNC_ADD);
      gl.useProgram(air.p); gl.uniformMatrix4fv(air.u('lens'), false, v.subarray(0, 16)); gl.uniform1f(air.u('time'), clock % 1000); gl.bindVertexArray(none);
      // Who has lightning in his feathers leaves sparks in its colour, so that a rare wild one is known from afar. On the ground there are none.
      gl.uniform1i(air.u('kind'), 2);
      for (const b of wild) if (Forms.plug(b.form).crackles) { const k = Math.min(1, (b.way[3] - 2) / 4), [r, g, l] = birds.tint(b.seed, b.form); if (k <= 0) continue; gl.uniform4fv(air.u('at'), b.at); gl.uniform4fv(air.u('way'), b.way); gl.uniform3f(air.u('tint'), r * k, g * k, l * k); gl.drawArrays(gl.TRIANGLES, 0, SPARKS * 6); }
      // A glow around each of them, so that they stand out from the dark. The target's shines through leaves too.
      gl.uniform1i(air.u('kind'), 7);
      for (const b of wild) if (b.gone < 0 && (b.at[3] > .6 || b.way[3] > 2)) {
        const mine = b.seed === aim, shine = (k: number) => { gl.uniform4fv(air.u('at'), b.at); gl.uniform4f(air.u('way'), b.seed % 97, 0, 0, k); gl.uniform3f(air.u('tint'), ...birds.tint(b.seed, b.form)); gl.drawArrays(gl.TRIANGLES, 0, 6); };
        shine(mine ? .52 : .40); if (mine) { gl.disable(gl.DEPTH_TEST); shine(.08); gl.enable(gl.DEPTH_TEST); }
      }
      // A shaft of light over every nest somebody lives in shows from afar where to go. Not in a fight.
      gl.uniform1i(air.u('kind'), 8); if (!Menu.isOpen) homely += ((aim ? 0 : 1) - homely) * .03;
      if (homely > .01) for (const h of homes) { gl.uniform4fv(air.u('at'), h.at); gl.uniform4f(air.u('way'), h.seed % 97, 0, 0, homely); gl.uniform3f(air.u('tint'), ...birds.tint(h.seed, YOUNG)); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      // The light that breaks out of an egg goes over to the young one.
      for (const e of eggs) if (e.age > 0 && e.age < 1.6) {
        gl.uniform1i(air.u('kind'), 3); gl.uniform4f(air.u('at'), e.at[0], e.at[1], e.at[2], e.age); gl.uniform4f(air.u('way'), e.at[0], e.at[1] + .3, e.at[2], .3); gl.uniform3f(air.u('tint'), ...birds.tint(e.seed, YOUNG)); gl.drawArrays(gl.TRIANGLES, 0, BURST * 6);
      }
      // Light gathers in whoever is about to strike, and sparks fly off whoever is hit.
      const glow = (kind: number, at: ArrayLike<number>, k: number, b: { seed: number; form: number }, met = 1) => { gl.uniform1i(air.u('kind'), kind); gl.uniform4f(air.u('at'), at[0], at[1], at[2], k); gl.uniform4f(air.u('way'), 0, 1, 0, met); gl.uniform3f(air.u('tint'), ...birds.tint(b.seed, b.form)); gl.drawArrays(gl.TRIANGLES, 0, GATHER * 6); };
      for (const b of [...wild, ...rivals, ...(state[2] < 0 && !Title.hidden ? [{ at: seen, charge: state[4], since: state[3], met: state[8], stun: state[7], seed: seedOf(me), form: shape, gone: -1 }] : [])]) {
        if (b.gone >= 0) continue; if (b.charge > 0) glow(4, b.at, b.charge, b); if (b.since < .5) glow(5, b.at, b.since / .5, b, b.met);
        // Over whom no static runs when he is paralyzed, he throws sparks again and again.
        else if (b.stun > 0 && !Forms.plug(b.form).crackles) glow(5, b.at, clock * 1.6 % 1, b);
      }
      // Static runs over whoever is paralyzed, along his wings and his back. So it is drawn in his own measure, by his own matrix.
      gl.uniform1i(air.u('kind'), 6); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      for (const b of [...wild, ...rivals, ...(!Title.hidden ? [{ stun: state[7], seed: seedOf(me), form: shape, numbers: mine() }] : [])]) if (b.stun > 0 && Forms.plug(b.form).crackles) { gl.uniformMatrix4fv(air.u('lens'), false, b.numbers.subarray(0, 16)); gl.uniform4f(air.u('at'), b.numbers[16], b.numbers[17], b.numbers[18], b.stun); gl.uniform4f(air.u('way'), b.seed % 97, 0, 0, 0); gl.uniform3f(air.u('tint'), ...birds.tint(b.seed, b.form)); gl.drawArrays(gl.TRIANGLES, 0, STATIC * 6); }
      gl.uniformMatrix4fv(air.u('lens'), false, v.subarray(0, 16)); gl.blendFunc(gl.ONE, gl.ONE);
      if (caught) {
        const [a, b, c] = caught.at; gl.uniform1i(air.u('kind'), 3); gl.uniform4f(air.u('at'), a - cam.x, b - cam.y, c - cam.z, caught.since); gl.uniform4f(air.u('way'), seen[0], seen[1], seen[2], 2.4);
        gl.uniform3f(air.u('tint'), caught.tint[0], caught.tint[1], caught.tint[2]); gl.drawArrays(gl.TRIANGLES, 0, BURST * 6);
      }
      gl.bindVertexArray(null);
      // Every attack that is to be seen. Places are counted from whoever it belongs to, here they are needed from the camera.
      const moved = (shown: Float32Array, at: ArrayLike<number>) => { const s = shown.slice(); for (const o of [0, 3, 24]) for (let k = 0; k < 3; k++) s[o + k] += at[k]; return s; };
      const many = x.play_strikes(id, strikesAt, 280), all = new Float32Array(x.memory.buffer, strikesAt, many * 28).slice(), strikes = [
        ...wild.filter(b => b.shown[9] < 1.9).map(b => ({ seed: b.seed, mine: false, shown: moved(b.shown, b.at) })), ...leaps.map(l => ({ seed: l.seed, mine: false, shown: l.shown })),
        ...Array.from({ length: many }, (_, i) => ({ seed: seedOf(me), mine: true, shown: moved(all.subarray(i * 28, i * 28 + 28), seen) }))];
      const targets = v.slice(152, 152 + v[131] * 9); for (let i = 0; i < targets.length; i++) if (i % 9 < 3) targets[i] += seen[i % 9];
      // What the plugged creatures draw of their attacks, in the order of their `layer`.
      const frame: PlugFrame = { id, flock, others, me: seedOf(me), lens: v.subarray(0, 16), cam, clock, high: canvas.height, strikes, targets, falls: falls.map(f => ({ seed: f.seed, form: f.form, since: f.since, at: [f.at[0] - cam.x, f.at[1] - cam.y, f.at[2] - cam.z] })) };
      for (const draw of plugged) draw(frame);
      say(targets);
      gl.disable(gl.BLEND);
    };
  };

  const sign = (a: number) => `${a < -.05 ? '−' : '+'}${Math.abs(a).toFixed(1)}`;
  window.Flyer = {
    cam, open, seen,
    arrival: Births.numbers, glow() { const lens = v.subarray(0, 16); if (!Title.part) Births.glow(lens, v[91], cam); steam(lens); Title.glow(lens); },
    view(U, w, h) { if (Title.over) x.play_fly(id, 0, 0, 0, 0, 0, 0, 0, 0, w / h); see(h); Births.feel(cam); if (evolution?.glow) Births.numbers.set([seen[0], seen[1], seen[2], evolution.glow, ...birds.tint(seedOf(me), shape), 0]); U.set(v.subarray(0, 16), 0); U.set(v.subarray(80, 92), 20); },
    into: (w, h) => Drop.into(w, h), over(w, h) { Drop.draw(w, h); Title.write(w, h); Rings.draw(w, h); },
    solid: clock => solid(clock), light: clock => light(clock),
    lines: () => [`flight     ${Math.round(v[92] * 3.6)} km/h, ${v[140] > 1.5 ? 'on his feet' : `${v[99].toFixed(0)} m high`}`, `           ${sign(v[93])} m/s${v[94] > .8 ? ' in rising air' : ''}`],
    ready() { window.flight.ready = true; if (Together.agreed && !Left.replaced && !TRY && !HELD) void Together.join(); if (TRY || HATCH) shown(); else Title.grown(); },
  };
  let held = 0;
  window.flight = {
    ready: false, fall: () => { x.play_wounded(id, 0); }, async grow(form) { Forms.became(form); await ready(me); put(form); }, forms: () => ({ now: shape, evolving: evolution?.now?.t ?? -1 }),
    start(...a) { Title.skip(); start(...a); },
    fly(seconds, w = {}) {
      Title.skip();
      for (let i = 0; i < Math.round(seconds * 60); i++) { held += 1 / 60; move({ turn: 0, climb: 0, flap: 0, dive: 0, lookX: 0, lookY: 0, zoom: 1, attack: 0, ...w, ...(i ? { attack: 0, zoom: 1 } : {}) }, 1 / 60, held); }
      window.voltwood!.clock = held; x.play_where(id, camAt, 5); const [a, b, c, yaw] = new Float64Array(x.memory.buffer, camAt, 5);
      return { x: a, y: b, z: c, yaw, speed: v[92], rise: v[93], air: v[94], stamina: v[95], height: v[99], touched: v[101], swerve: v[102], on: v[140], attacking: v[113], attack: v[120], charge: v[124], crystals: v[131], crystalX: v[152], crystalY: v[153], crystalZ: v[154] };
    },
    async title(w, h, stage, t, at) {
      canvas.width = w; canvas.height = h;
      Title.pose(stage, t, at ?? [-52.08, 13.39, -256.22, 2.45]); if (Title.home) Title.lay(); for (let i = 0; i < 240; i++) Drop.step(1 / 60, Title.home); see(h);
      const forest = window.voltwood!; await forest.settle(w, h); return forest.shot(w, h);
    },
    async picture(w, h, a) {
      Title.skip();
      canvas.width = w; canvas.height = h; const f = a ? null : Menu.front(9); x.play_front(id, f?.k ?? 0, f?.x ?? 0, f?.y ?? 0, f?.wide ?? 2, f?.high ?? 2);
      x.play_fly(id, 0, 0, 0, 0, 0, 0, 0, held, w / h); if (a) x.play_turn_camera(id, a.yaw, a.up, a.far, a.wide ?? .35);
      see(h);
      const forest = window.voltwood!; await forest.settle(w, h); forest.draw(w, h); await birds.settled(); return forest.shot(w, h);
    },
    wild(seed, ahead, side, up, form = 0, level = 1) {
      x.play_where(id, camAt, 5); const [a, b, c, yaw] = new Float64Array(x.memory.buffer, camAt, 5), s = Math.sin(yaw), k = Math.cos(yaw);
      x.play_wild_put(flock, form, level, seed, a + s * ahead + k * side, b + up, c - k * ahead + s * side, yaw); see(canvas.height);
    },
    nest(far, wait) {
      x.play_where(id, camAt, 5); const [a, , c] = new Float64Array(x.memory.buffer, camAt, 3); roosts(a, c, 400);
      const e = nextEgg(held); if (!e) throw Error('no nest near'); ahead += e.wait - wait;
      start(e.x + Math.sin(e.yaw) * far, e.y + 3, e.z - Math.cos(e.yaw) * far, e.yaw + Math.PI); see(canvas.height); return e;
    },
    wait(seconds) { for (let i = 0; i < Math.round(seconds * 60); i++) { held += 1 / 60; hunt(1 / 60, held); } window.voltwood!.clock = held; },
    form: form => birds.only(form),
    target: () => x.play_target(id) >>> 0,
    rivals: () => rivals,
    wilds: () => wild.map(b => ({ seed: b.seed, form: b.form, level: b.level, size: b.at[3], metres: Math.hypot(b.at[0], b.at[1], b.at[2]), away: Math.hypot(b.at[0] - seen[0], b.at[1] - seen[1], b.at[2] - seen[2]), health: b.health, slipped: b.slipped, charge: b.charge, gone: b.gone, stun: b.stun, kind: b.shown[16], age: b.shown[9], numbers: b.numbers })),
  };
})();
