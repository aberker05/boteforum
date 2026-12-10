import { cache } from 'react';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';
import { getJwtSecretKey } from './jwtSecret';

const JWT_SECRET = getJwtSecretKey();

export const COOKIE_NAME = 'novaforum_session';
export const OAUTH_STATE_COOKIE = 'novaforum_oauth_state';
export const OAUTH_NEXT_COOKIE = 'novaforum_oauth_next';
export const OAUTH_UNSET_PREFIX = 'OAUTH_UNSET:';
export const VERIFIED_PWD_PREFIX = 'VERIFIED_PWD:';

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

const RESERVED_OAUTH_USERNAMES = new Set([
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

export function isReservedUsername(username: string): boolean {
  return RESERVED_OAUTH_USERNAMES.has(username.trim().toLowerCase());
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

export function resolveAppOrigin(request: Request): string {
  const envOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  if (envOrigin) {
    const isLocalEnv =
      envOrigin.includes('localhost') || envOrigin.includes('127.0.0.1');
    if (process.env.NODE_ENV !== 'production' || !isLocalEnv) {
      try {
        return new URL(envOrigin).origin;
      } catch {
        // ignore malformed env URL and continue
      }
    }
  }

  const fwdHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const fwdProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim();

  if (
    fwdHost &&
    /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(fwdHost) &&
    (fwdProto === 'https' || fwdProto === 'http')
  ) {
    return `${fwdProto}://${fwdHost}`;
  }

  return new URL(request.url).origin;
}

const GOOGLE_AVATAR_COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#8b5cf6',
  '#14b8a6',
  '#f43f5e',
];

function sanitizeUsernameFromEmail(email: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
  };
  const prefix = email
    .split('@')[0]
    .toLowerCase()
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .replace(/[.\-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);

  return prefix.length >= 3 ? prefix : `google_${prefix || 'user'}`;
}

export async function claimOrCreateGoogleUser(
  email: string,
  displayName: string
) {
  const cleanEmail = email.trim().toLowerCase();
  let revokedUnverifiedPassword = false;

  let user = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (user && user.role !== 'BANNED') {
    const parsedPw = parseStoredPassword(user.password);
    if (!parsedPw.isEmailVerified) {
      // Pre-Account Takeover Koruması: E-posta sahipliği doğrulanmadan açılmış yerel hesabın
      // şifresini ve aktif oturumlarını (pwdVer değişimiyle) Google doğrulaması anında düşür.
      const freshRandomHash = await bcrypt.hash(
        `google_oauth_claim_${Date.now()}_${Math.random()}`,
        10
      );
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          password: `${OAUTH_UNSET_PREFIX}${freshRandomHash}`,
        },
      });
      invalidateUserCache(user.id);
      revokedUnverifiedPassword = true;
    }
  }

  if (!user) {
    const totalUsers = await prisma.user.count();
    const isFirstUser = totalUsers === 0;

    const rawBaseUsername = sanitizeUsernameFromEmail(cleanEmail);
    const baseUsername =
      !isFirstUser && RESERVED_OAUTH_USERNAMES.has(rawBaseUsername)
        ? `${rawBaseUsername}_uye`
        : rawBaseUsername;
    let finalUsername = baseUsername;

    for (let attempt = 0; attempt < 5; attempt++) {
      const existingUsername = await prisma.user.findUnique({
        where: { username: finalUsername },
      });
      if (!existingUsername) break;
      finalUsername = `${baseUsername.slice(0, 18)}_${Math.floor(100 + Math.random() * 900)}`;
    }

    const randomPassword = await bcrypt.hash(
      `google_oauth_${Date.now()}_${Math.random()}`,
      10
    );
    const randomColor =
      GOOGLE_AVATAR_COLORS[Math.floor(Math.random() * GOOGLE_AVATAR_COLORS.length)];

    const formattedName =
      displayName.trim().slice(0, 40) ||
      baseUsername
        .split('_')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

    user = await prisma.user.create({
      data: {
        username: finalUsername,
        email: cleanEmail,
        password: `${OAUTH_UNSET_PREFIX}${randomPassword}`,
        displayName: formattedName,
        bio: 'Google hesabı ile katıldı.',
        avatarColor: randomColor,
        role: isFirstUser ? 'ADMIN' : 'MEMBER',
        reputation: isFirstUser ? 600 : 0,
      },
    });
  }

  return { user, revokedUnverifiedPassword };
}

export async function findOrCreateGoogleUser(email: string, displayName: string) {
  const { user } = await claimOrCreateGoogleUser(email, displayName);
  return user;
}

export interface SessionPayload {
  userId: string;
  username: string;
  role: string;
  pwdVer?: string;
}

export function getPasswordVersion(hashedPassword: string): string {
  return (hashedPassword || '').slice(-10);
}

export async function signToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

const globalForAuthCache = globalThis as unknown as {
  userSessionCache?: Map<
    string,
    {
      data: {
        id: string;
        username: string;
        email: string;
        displayName: string;
        bio: string | null;
        avatarColor: string;
        role: string;
        reputation: number;
        createdAt: Date;
      } | null;
      expiresAt: number;
    }
  >;
};

const USER_SESSION_TTL_MS = 15_000;

export function invalidateUserCache(userId?: string) {
  if (!globalForAuthCache.userSessionCache) return;
  if (userId) {
    globalForAuthCache.userSessionCache.delete(userId);
  } else {
    globalForAuthCache.userSessionCache.clear();
  }
}

export const getCurrentUser = cache(async function getCurrentUserImpl() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = await verifyToken(token);
    if (!payload?.userId) return null;

    if (!globalForAuthCache.userSessionCache) {
      globalForAuthCache.userSessionCache = new Map();
    }

    const now = Date.now();
    const cached = globalForAuthCache.userSessionCache.get(payload.userId);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        username: true,
        email: true,
        password: true,
        displayName: true,
        bio: true,
        avatarColor: true,
        role: true,
        reputation: true,
        createdAt: true,
      },
    });

    if (
      !dbUser ||
      dbUser.role === 'BANNED' ||
      (payload.pwdVer && payload.pwdVer !== getPasswordVersion(dbUser.password))
    ) {
      globalForAuthCache.userSessionCache.set(payload.userId, {
        data: null,
        expiresAt: now + USER_SESSION_TTL_MS,
      });
      return null;
    }

    const { password: _ignoredPassword, ...user } = dbUser;
    void _ignoredPassword;

    globalForAuthCache.userSessionCache.set(payload.userId, {
      data: user,
      expiresAt: now + USER_SESSION_TTL_MS,
    });

    return user;
  } catch {
    return null;
  }
});
