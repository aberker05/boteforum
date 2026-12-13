import { prisma, enablePostgresRls } from './prisma';

export type ModerationActionType =
  | 'USER_ROLE'
  | 'USER_BAN'
  | 'USER_MUTE'
  | 'USER_UNMUTE'
  | 'USER_DELETE'
  | 'THREAD_PIN'
  | 'THREAD_LOCK'
  | 'THREAD_DELETE'
  | 'COMMENT_DELETE'
  | 'REPORT_STATUS'
  | 'POLL_CLOSE';

export interface ModerationLogItem {
  id: string;
  actorId: string;
  actorUsername: string;
  action: ModerationActionType;
  targetType: string;
  targetId: string;
  targetSummary: string;
  reason: string;
  createdAt: string;
}

export interface ActiveUserMuteInfo {
  muted: boolean;
  mutedUntil?: number;
  remainingLabel?: string;
  reason?: string;
  mutedByUsername?: string;
}

export interface ActiveMutedUserRecord {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  role: string;
  mutedUntil: number;
  remainingLabel: string;
  reason: string;
  mutedByUsername: string;
  createdAt: string;
}

const MUTE_CACHE_TTL_MS = 15_000;

const globalForModeration = globalThis as unknown as {
  moderationTablesReady?: boolean;
  muteCache?: Map<string, { data: ActiveUserMuteInfo; expiresAt: number }>;
};

export function formatRemainingMuteDuration(mutedUntilMs: number): string {
  const diffMs = mutedUntilMs - Date.now();
  if (diffMs <= 0) return 'süresi doldu';
  const mins = Math.ceil(diffMs / 60_000);
  if (mins < 60) return `${mins} dakika`;
  const hours = Math.ceil(diffMs / 3600_000);
  if (hours < 48) return `${hours} saat`;
  const days = Math.ceil(hours / 24);
  return `${days} gün`;
}

export function invalidateMuteCache(userId?: string): void {
  if (!globalForModeration.muteCache) return;
  if (userId) {
    globalForModeration.muteCache.delete(userId);
  } else {
    globalForModeration.muteCache.clear();
  }
}

export async function ensureModerationTables(): Promise<void> {
  if (globalForModeration.moderationTablesReady) return;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "ModerationLog" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "actorId" TEXT NOT NULL,
      "actorUsername" TEXT NOT NULL,
      "action" TEXT NOT NULL,
      "targetType" TEXT NOT NULL,
      "targetId" TEXT NOT NULL,
      "targetSummary" TEXT NOT NULL,
      "reason" TEXT NOT NULL DEFAULT '',
      "createdAt" TEXT NOT NULL
    )
  `;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "UserMute" (
      "userId" TEXT NOT NULL PRIMARY KEY,
      "mutedUntil" BIGINT NOT NULL,
      "reason" TEXT NOT NULL DEFAULT '',
      "mutedById" TEXT NOT NULL,
      "mutedByUsername" TEXT NOT NULL,
      "createdAt" TEXT NOT NULL
    )
  `;

  await Promise.all([
    enablePostgresRls('ModerationLog'),
    enablePostgresRls('UserMute'),
  ]);
  globalForModeration.moderationTablesReady = true;
}

export async function recordModerationLog(input: {
  actorId: string;
  actorUsername: string;
  action: ModerationActionType;
  targetType: 'USER' | 'THREAD' | 'COMMENT' | 'REPORT' | 'NEWS' | 'POLL';
  targetId: string;
  targetSummary: string;
  reason?: string;
}): Promise<void> {
  try {
    await ensureModerationTables();
    const id = `modlog_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const summary = (input.targetSummary || '').trim().slice(0, 220);
    const reason = (input.reason || '').trim().slice(0, 300);

    await prisma.$executeRaw`
      INSERT INTO "ModerationLog" (
        "id", "actorId", "actorUsername", "action", "targetType", "targetId", "targetSummary", "reason", "createdAt"
      ) VALUES (
        ${id}, ${input.actorId}, ${input.actorUsername}, ${input.action}, ${input.targetType}, ${input.targetId}, ${summary}, ${reason}, ${nowIso}
      )
    `;
  } catch {
    // Denetim kaydı hatası ana işlemi engellemez
  }
}

export async function getRecentModerationLogs(
  limit = 80
): Promise<ModerationLogItem[]> {
  try {
    await ensureModerationTables();
    const rows = await prisma.$queryRaw<ModerationLogItem[]>`
      SELECT * FROM "ModerationLog"
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `;
    return rows;
  } catch {
    return [];
  }
}

export async function getActiveUserMute(
  userId: string
): Promise<ActiveUserMuteInfo> {
  if (!userId) return { muted: false };

  if (!globalForModeration.muteCache) {
    globalForModeration.muteCache = new Map();
  }
  const now = Date.now();
  const cached = globalForModeration.muteCache.get(userId);
  if (cached && cached.expiresAt > now) {
    if (cached.data.muted && cached.data.mutedUntil && cached.data.mutedUntil <= now) {
      globalForModeration.muteCache.delete(userId);
    } else {
      return cached.data;
    }
  }

  try {
    await ensureModerationTables();
    const rows = await prisma.$queryRaw<
      Array<{
        userId: string;
        mutedUntil: number | bigint;
        reason: string;
        mutedByUsername: string;
      }>
    >`
      SELECT "userId", "mutedUntil", "reason", "mutedByUsername"
      FROM "UserMute"
      WHERE "userId" = ${userId}
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) {
      const res: ActiveUserMuteInfo = { muted: false };
      globalForModeration.muteCache.set(userId, {
        data: res,
        expiresAt: now + MUTE_CACHE_TTL_MS,
      });
      return res;
    }

    const mutedUntil = Number(row.mutedUntil);
    if (mutedUntil <= now) {
      await prisma.$executeRaw`
        DELETE FROM "UserMute" WHERE "userId" = ${userId}
      `.catch(() => {});
      const res: ActiveUserMuteInfo = { muted: false };
      globalForModeration.muteCache.set(userId, {
        data: res,
        expiresAt: now + MUTE_CACHE_TTL_MS,
      });
      return res;
    }

    const active: ActiveUserMuteInfo = {
      muted: true,
      mutedUntil,
      remainingLabel: formatRemainingMuteDuration(mutedUntil),
      reason: row.reason || '',
      mutedByUsername: row.mutedByUsername,
    };
    globalForModeration.muteCache.set(userId, {
      data: active,
      expiresAt: Math.min(mutedUntil, now + MUTE_CACHE_TTL_MS),
    });
    return active;
  } catch {
    return { muted: false };
  }
}

export async function getActiveMutedUsers(): Promise<ActiveMutedUserRecord[]> {
  try {
    await ensureModerationTables();
    const nowBig = BigInt(Date.now());
    const rows = await prisma.$queryRaw<
      Array<{
        userId: string;
        mutedUntil: number | bigint;
        reason: string;
        mutedByUsername: string;
        createdAt: string;
      }>
    >`
      SELECT "userId", "mutedUntil", "reason", "mutedByUsername", "createdAt"
      FROM "UserMute"
      WHERE "mutedUntil" > ${nowBig}
      ORDER BY "createdAt" DESC
    `;

    if (rows.length === 0) return [];
    const users = await prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.userId) } },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarColor: true,
        role: true,
      },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    return rows
      .map((r) => {
        const u = userMap.get(r.userId);
        if (!u) return null;
        const mutedUntil = Number(r.mutedUntil);
        return {
          userId: r.userId,
          username: u.username,
          displayName: u.displayName,
          avatarColor: u.avatarColor,
          role: u.role,
          mutedUntil,
          remainingLabel: formatRemainingMuteDuration(mutedUntil),
          reason: r.reason || '',
          mutedByUsername: r.mutedByUsername,
          createdAt: r.createdAt,
        };
      })
      .filter((x): x is ActiveMutedUserRecord => x !== null);
  } catch {
    return [];
  }
}

export async function muteUser(input: {
  targetUserId: string;
  targetUsername: string;
  durationHours: number;
  reason?: string;
  actorId: string;
  actorUsername: string;
}): Promise<{ mutedUntil: number; remainingLabel: string }> {
  await ensureModerationTables();
  const safeHours = Math.min(720, Math.max(1, Math.round(input.durationHours)));
  const mutedUntil = Date.now() + safeHours * 3600_000;
  const mutedUntilBig = BigInt(Math.trunc(mutedUntil));
  const cleanReason = (input.reason || '').trim().slice(0, 260);
  const nowIso = new Date().toISOString();

  await prisma.$executeRaw`
    INSERT INTO "UserMute" ("userId", "mutedUntil", "reason", "mutedById", "mutedByUsername", "createdAt")
    VALUES (${input.targetUserId}, ${mutedUntilBig}, ${cleanReason}, ${input.actorId}, ${input.actorUsername}, ${nowIso})
    ON CONFLICT ("userId") DO UPDATE SET
      "mutedUntil" = ${mutedUntilBig},
      "reason" = ${cleanReason},
      "mutedById" = ${input.actorId},
      "mutedByUsername" = ${input.actorUsername},
      "createdAt" = ${nowIso}
  `;

  invalidateMuteCache(input.targetUserId);
  await recordModerationLog({
    actorId: input.actorId,
    actorUsername: input.actorUsername,
    action: 'USER_MUTE',
    targetType: 'USER',
    targetId: input.targetUserId,
    targetSummary: `@${input.targetUsername} (${safeHours} saat susturuldu)`,
    reason: cleanReason,
  });

  return {
    mutedUntil,
    remainingLabel: formatRemainingMuteDuration(mutedUntil),
  };
}

export async function unmuteUser(input: {
  targetUserId: string;
  targetUsername: string;
  actorId: string;
  actorUsername: string;
}): Promise<void> {
  await ensureModerationTables();
  await prisma.$executeRaw`
    DELETE FROM "UserMute" WHERE "userId" = ${input.targetUserId}
  `;
  invalidateMuteCache(input.targetUserId);

  await recordModerationLog({
    actorId: input.actorId,
    actorUsername: input.actorUsername,
    action: 'USER_UNMUTE',
    targetType: 'USER',
    targetId: input.targetUserId,
    targetSummary: `@${input.targetUsername} susturma kaldırıldı`,
  });
}
