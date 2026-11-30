// Edge Runtime (middleware) ve Node.js sunucu katmanlarının ortak kullandığı güvenli JWT anahtar üreticisi

let warnedMissingProdSecret = false;

function buildDeterministicFallback(seed: string): string {
  // Açık kaynak depoda sabit anahtar kullanılmasını önler:
  // Üretimde JWT_SECRET unutulsa bile yalnızca sunucunun bildiği DATABASE_URL üzerinden türetilir.
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `boteforum-derived-jwt-${partA}${partB}-${seed.slice(-16)}`;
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
    if (!warnedMissingProdSecret) {
      warnedMissingProdSecret = true;
      console.warn(
        '[SECURITY] Üretim ortamında özel bir JWT_SECRET tanımlanmamış! Lütfen ortam değişkenlerinize en az 32 karakterlik rastgele bir JWT_SECRET ekleyin.'
      );
    }
    const envSeed =
      process.env.DIRECT_URL ||
      process.env.DATABASE_URL ||
      process.env.GOOGLE_CLIENT_SECRET ||
      'boteforum-prod-fallback-seed';
    return new TextEncoder().encode(buildDeterministicFallback(envSeed));
  }

  return new TextEncoder().encode(
    configured || 'boteforum-local-dev-jwt-secret-key-2026'
  );
}
