export const COOKIE_NAME = 'novaforum_session';
export const OAUTH_STATE_COOKIE = 'novaforum_oauth_state';
export const OAUTH_NEXT_COOKIE = 'novaforum_oauth_next';
export const OAUTH_UNSET_PREFIX = 'OAUTH_UNSET:';
export const VERIFIED_PWD_PREFIX = 'VERIFIED_PWD:';

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'yonetici',
  'moderator',
  'mod',
  'root',
  'system',
  'sistem',
  'support',
  'destek',
  'boteforum',
  'novaforum',
  'official',
  'resmi',
  'security',
  'guvenlik',
  'help',
  'api',
  'uyeler',
  'haberler',
  'konu',
  'kullanici',
  'kurallar',
  'gizlilik',
  'giris',
  'kayit',
  'yeni_konu',
  'sifremi_unuttum',
  'null',
  'undefined',
]);

export function parseStoredPassword(storedPassword: string): {
  isOAuthUnset: boolean;
  isEmailVerified: boolean;
  bcryptHash: string;
} {
  if (storedPassword.startsWith(OAUTH_UNSET_PREFIX)) {
    return {
      isOAuthUnset: true,
      isEmailVerified: true,
      bcryptHash: storedPassword.slice(OAUTH_UNSET_PREFIX.length),
    };
  }
  if (storedPassword.startsWith(VERIFIED_PWD_PREFIX)) {
    return {
      isOAuthUnset: false,
      isEmailVerified: true,
      bcryptHash: storedPassword.slice(VERIFIED_PWD_PREFIX.length),
    };
  }
  return {
    isOAuthUnset: false,
    isEmailVerified: false,
    bcryptHash: storedPassword,
  };
}

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAMES.has(username.trim().toLowerCase());
}

export function sanitizeNextPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.startsWith('/giris') ||
    trimmed.startsWith('/kayit') ||
    trimmed.startsWith('/api/')
  ) {
    return '/';
  }
  return trimmed;
}

export function getPasswordVersion(hashedPassword: string): string {
  return (hashedPassword || '').slice(-10);
}
