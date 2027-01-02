// Who you are for good: a pair of keys made on this device from 128 random bits. The public one names you to the players you
// are connected to, with the private one you sign. The bits are also twelve words (words.ts), which carry the same
// player to another device. Neither the bits nor the private key are ever sent to anybody.
const Player = (() => {
  const KEEP = 'wildbeat.player', ED = 'Ed25519';
  const text = (b: Uint8Array) => btoa(String.fromCharCode(...b)), bytes = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const bits = () => {
    try { const had = bytes(Saved.get(KEEP) ?? ''); if (had.length === 16) return had; } catch { /* Made anew. */ }
    const made = crypto.getRandomValues(new Uint8Array(16)); try { Saved.set(KEEP, text(made)); } catch { /* Without storage he is somebody new next time. */ }
    return made;
  };
  // A private key in the form browsers read: these 16 bytes say "Ed25519", 32 bytes of key follow.
  const HEAD = Uint8Array.of(0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x70, 4, 0x22, 4, 0x20);
  type Keys = { open: Uint8Array<ArrayBuffer>; secret: CryptoKey };
  let had: Uint8Array<ArrayBuffer> | null = null, made: Promise<Keys | null> | null = null;
  const make = async (): Promise<Keys | null> => {
    try {
      const label = new TextEncoder().encode('wildbeat player 1'), all = new Uint8Array(label.length + 16); all.set(label); all.set(had ??= bits(), label.length);
      const seed = new Uint8Array(await crypto.subtle.digest('SHA-256', all)), file = new Uint8Array(48); file.set(HEAD); file.set(seed, 16);
      const whole = await crypto.subtle.importKey('pkcs8', file, ED, true, ['sign']), { x } = await crypto.subtle.exportKey('jwk', whole);
      return { open: bytes(x!.replace(/-/g, '+').replace(/_/g, '/')), secret: await crypto.subtle.importKey('pkcs8', file, ED, false, ['sign']) };
    } catch { return null; } // An old browser without Ed25519 plays without a name.
  };
  const keys = () => made ??= make();
  const NAME = 'wildbeat.name'; let name = ''; try { name = localStorage.getItem(NAME) ?? ''; } catch { /* Without one. */ }
  // Nothing that is invisible, turns the direction of writing, or makes a line high.
  const tidy = (s: string) => [...s.replace(/[\p{C}\p{Zl}\p{Zp}]|\p{M}{3,}/gu, '')].slice(0, 16).join('');
  return {
    tidy,
    /** The name he has chosen, '' for none. It is no proof of who he is. */
    get name() { return tidy(name).trim(); }, set name(s: string) { name = tidy(s); try { localStorage.setItem(NAME, name.trim()); } catch { /* For this visit only. */ } },
    /** His twelve words. */
    words: () => Twelve.say(had ??= bits()),
    /** Becomes the player of these bits. The page has to be loaded again. */
    become(bits: Uint8Array) { Saved.set(KEEP, text(bits)); },
    /** The public key, 32 bytes, or null in a browser that is too old for it. */
    async open() { return (await keys())?.open ?? null; },
    /** A key of his own that nobody else can have, to seal something with. */
    async seal(what: string) {
      const base = await crypto.subtle.importKey('raw', had ??= bits(), 'HKDF', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode(`wildbeat ${what}`) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
    async sign(what: Uint8Array<ArrayBuffer>) { const k = await keys(); return k && new Uint8Array(await crypto.subtle.sign(ED, k.secret, what)); },
    async signed(open: Uint8Array<ArrayBuffer>, what: Uint8Array<ArrayBuffer>, by: Uint8Array<ArrayBuffer>) {
      try { return await crypto.subtle.verify(ED, await crypto.subtle.importKey('raw', open, ED, false, ['verify']), by, what); } catch { return false; }
    },
  };
})();
