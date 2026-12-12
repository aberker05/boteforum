import { prisma, enablePostgresRls } from './prisma';
import {
  checkRateLimit,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
} from './security';

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const DB_PRUNE_INTERVAL_MS = 5 * 60 * 1000;

const globalForRateLimit = globalThis as unknown as {
  rateLimitTableReady?: boolean;
  lastRateLimitDbPrune?: number;
};

async function ensureRateLimitTable(): Promise<void> {
  if (globalForRateLimit.rateLimitTableReady) return;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "RateLimitBucket" (
      "key" TEXT NOT NULL PRIMARY KEY,
      "count" INTEGER NOT NULL DEFAULT 1,
      "resetAt" BIGINT NOT NULL,
      "lockedUntil" BIGINT
    )
  `;
  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS "idx_rate_limit_reset" ON "RateLimitBucket"("resetAt")
  `.catch(() => {});
  await enablePostgresRls('RateLimitBucket');
  globalForRateLimit.rateLimitTableReady = true;
}

function pruneExpiredBucketsIfNeeded(now: number): void {
  const last = globalForRateLimit.lastRateLimitDbPrune || 0;
  if (now - last < DB_PRUNE_INTERVAL_MS) return;
  globalForRateLimit.lastRateLimitDbPrune = now;
  const nowBig = BigInt(Math.trunc(now));
  prisma.$executeRaw`
    DELETE FROM "RateLimitBucket"
    WHERE "resetAt" < ${nowBig}
      AND ("lockedUntil" IS NULL OR "lockedUntil" < ${nowBig})
  `.catch(() => {});
}

// Çoklu serverless (Vercel) örnekleri arasında ortak çalışan atomik hız sınırı.
// Aynı sıcak konteynerdeki ani taşmaları bellek içinden <1ms reddeder, diğerlerinde SQL ile senkronize eder.
export async function checkDistributedRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const normalizedKey = `rl:${key.trim().toLowerCase().slice(0, 160)}`;
  const memResult = checkRateLimit(key, maxRequests, windowMs);
  if (!memResult.allowed) {
    return memResult;
  }

  try {
    await ensureRateLimitTable();
    const now = Date.now();
    const nowBig = BigInt(Math.trunc(now));
    const nextResetBig = BigInt(Math.trunc(now + windowMs));

    const rows = await prisma.$queryRaw<
      Array<{ count: number | bigint; resetAt: number | bigint }>
    >`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "lockedUntil")
      VALUES (${normalizedKey}, 1, ${nextResetBig}, NULL)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${nowBig} THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${nowBig} THEN ${nextResetBig}
          ELSE "RateLimitBucket"."resetAt"
        END
      RETURNING "count", "resetAt"
    `;

    pruneExpiredBucketsIfNeeded(now);

    const row = rows[0];
    if (row && Number(row.count) > maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((Number(row.resetAt) - now) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return memResult;
  }
}

export async function checkDistributedLoginLock(key: string): Promise<{
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds?: number;
}> {
  const memResult = checkLoginRateLimit(key);
  if (!memResult.allowed) {
    return memResult;
  }

  const dbKey = `login:${key.trim().toLowerCase().slice(0, 160)}`;
  try {
    await ensureRateLimitTable();
    const now = Date.now();
    const rows = await prisma.$queryRaw<
      Array<{
        count: number | bigint;
        resetAt: number | bigint;
        lockedUntil: number | bigint | null;
      }>
    >`
      SELECT "count", "resetAt", "lockedUntil"
      FROM "RateLimitBucket"
      WHERE "key" = ${dbKey}
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) return memResult;

    const lockedUntil = row.lockedUntil !== null ? Number(row.lockedUntil) : null;
    if (lockedUntil && lockedUntil > now) {
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - now) / 1000)),
      };
    }

    if (Number(row.resetAt) <= now) {
      return { allowed: true, remainingAttempts: LOGIN_MAX_ATTEMPTS };
    }

    const attempts = Number(row.count);
    return {
      allowed: true,
      remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - attempts),
    };
  } catch {
    return memResult;
  }
}

export async function recordDistributedFailedLogin(key: string): Promise<{
  locked: boolean;
  remainingAttempts: number;
}> {
  const memFail = recordFailedLogin(key);
  const dbKey = `login:${key.trim().toLowerCase().slice(0, 160)}`;

  try {
    await ensureRateLimitTable();
    const now = Date.now();
    const nowBig = BigInt(Math.trunc(now));
    const nextResetBig = BigInt(Math.trunc(now + LOGIN_WINDOW_MS));
    const nextLockBig = BigInt(Math.trunc(now + LOGIN_LOCK_MS));

    const rows = await prisma.$queryRaw<
      Array<{ count: number | bigint; lockedUntil: number | bigint | null }>
    >`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "lockedUntil")
      VALUES (${dbKey}, 1, ${nextResetBig}, NULL)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${nowBig} THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${nowBig} THEN ${nextResetBig}
          ELSE "RateLimitBucket"."resetAt"
        END,
        "lockedUntil" = CASE
          WHEN "RateLimitBucket"."resetAt" <= ${nowBig} THEN NULL
          WHEN "RateLimitBucket"."count" + 1 >= ${LOGIN_MAX_ATTEMPTS} THEN ${nextLockBig}
          ELSE "RateLimitBucket"."lockedUntil"
        END
      RETURNING "count", "lockedUntil"
    `;

    pruneExpiredBucketsIfNeeded(now);

    const row = rows[0];
    if (row) {
      const attempts = Number(row.count);
      const locked =
        attempts >= LOGIN_MAX_ATTEMPTS ||
        (row.lockedUntil !== null && Number(row.lockedUntil) > now);
      return {
        locked,
        remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - attempts),
      };
    }
  } catch {
    // Veritabanı erişim hatasında bellek içi sonuca geri dön
  }

  return memFail;
}

export async function clearDistributedLoginAttempts(key: string): Promise<void> {
  clearLoginAttempts(key);
  const dbKey = `login:${key.trim().toLowerCase().slice(0, 160)}`;
  try {
    await ensureRateLimitTable();
    await prisma.$executeRaw`
      DELETE FROM "RateLimitBucket" WHERE "key" = ${dbKey}
    `;
  } catch {
    // yoksay
  }
}
