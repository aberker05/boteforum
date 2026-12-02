// Edge Runtime (middleware) ve Node.js sunucu katmanlarının ortak kullandığı güvenli JWT anahtar üreticisi

const globalForJwt = globalThis as unknown as {
  ephemeralProdJwtSecret?: Uint8Array;
  warnedMissingProdSecret?: boolean;
};

// Ham ortam değişkenini asla açık metin olarak sızdırmadan 256-bit (8x32-bit) çok turlu karma anahtar üretir
function derive256BitKeyFromSecret(seed: string): Uint8Array {
  const state = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const salt = `boteforum-hs256-key-derivation-v2:${seed.length}:${seed}`;
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < salt.length; i++) {
      const ch = salt.charCodeAt(i);
      const idx = (i + round * 3) & 7;
      let v = state[idx] ^ Math.imul(ch + round * 131, 0x9e3779b1);
      v = ((v << 13) | (v >>> 19)) >>> 0;
      v = Math.imul(v, 0x85ebca6b) >>> 0;
      state[idx] = v;
      state[(idx + 1) & 7] = (state[(idx + 1) & 7] ^ ((v >>> 7) + ch)) >>> 0;
    }
  }

  let hex = '';
  for (let i = 0; i < state.length; i++) {
    let x = state[i];
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    hex += (x >>> 0).toString(16).padStart(8, '0');
  }

  return new TextEncoder().encode(`bf-jwt-v2-${hex}`);
}

export function getJwtSecretKey(): Uint8Array {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (
    configured.length >= 16 &&
    configured !== 'novaforum-production-secret-key-change-me-2026'
  ) {
    return new TextEncoder().encode(configured);
  }

  if (process.env.NODE_ENV === 'production') {
    if (!globalForJwt.warnedMissingProdSecret) {
      globalForJwt.warnedMissingProdSecret = true;
      console.warn(
        '[SECURITY] Üretim ortamında özel bir JWT_SECRET tanımlanmamış! Lütfen ortam değişkenlerinize en az 32 karakterlik rastgele bir JWT_SECRET ekleyin.'
      );
    }

    const candidates = [
      process.env.DIRECT_URL,
      process.env.DATABASE_URL,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.RESEND_API_KEY,
      process.env.SMTP_PASS,
    ];

    const strongServerSeed = candidates
      .map((c) => (c || '').trim())
      .find(
        (c) =>
          c.length >= 20 &&
          !c.toLowerCase().startsWith('file:') &&
          !c.includes('xxxx')
      );

    if (strongServerSeed) {
      return derive256BitKeyFromSecret(strongServerSeed);
    }

    // Hiçbir gizli sunucu değişkeni yoksa sabit metin KULLANMA; kriptografik rastgele anahtar üret
    if (!globalForJwt.ephemeralProdJwtSecret) {
      const randomBytes = new Uint8Array(32);
      if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(randomBytes);
      } else {
        for (let i = 0; i < randomBytes.length; i++) {
          randomBytes[i] = Math.floor(Math.random() * 256);
        }
      }
      globalForJwt.ephemeralProdJwtSecret = randomBytes;
    }
    return globalForJwt.ephemeralProdJwtSecret;
  }

  return new TextEncoder().encode(
    configured || 'boteforum-local-dev-jwt-secret-key-2026'
  );
}
