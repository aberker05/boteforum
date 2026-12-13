import { prisma, enablePostgresRls } from './prisma';

const globalForSubs = globalThis as unknown as {
  subscriptionTableReady?: boolean;
};

export async function ensureSubscriptionTable(): Promise<void> {
  if (globalForSubs.subscriptionTableReady) return;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "ThreadSubscription" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "threadId" TEXT NOT NULL,
      "createdAt" TEXT NOT NULL,
      UNIQUE("userId", "threadId")
    )
  `;
  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS "idx_thread_sub_thread" ON "ThreadSubscription"("threadId")
  `.catch(() => {});
  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS "idx_thread_sub_user" ON "ThreadSubscription"("userId", "createdAt" DESC)
  `.catch(() => {});

  await enablePostgresRls('ThreadSubscription');
  globalForSubs.subscriptionTableReady = true;
}

export async function getThreadSubscriptionState(
  threadId: string,
  userId?: string
): Promise<{ subscribed: boolean; count: number }> {
  try {
    await ensureSubscriptionTable();
    const [countRows, userRows] = await Promise.all([
      prisma.$queryRaw<Array<{ count: number | bigint }>>`
        SELECT COUNT(*) as count FROM "ThreadSubscription" WHERE "threadId" = ${threadId}
      `,
      userId
        ? prisma.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "ThreadSubscription"
            WHERE "threadId" = ${threadId} AND "userId" = ${userId}
            LIMIT 1
          `
        : Promise.resolve([]),
    ]);

    return {
      subscribed: userRows.length > 0,
      count: countRows[0] ? Number(countRows[0].count) : 0,
    };
  } catch {
    return { subscribed: false, count: 0 };
  }
}

export async function getThreadSubscriberIds(
  threadId: string,
  limit = 150
): Promise<string[]> {
  try {
    await ensureSubscriptionTable();
    const rows = await prisma.$queryRaw<Array<{ userId: string }>>`
      SELECT "userId" FROM "ThreadSubscription"
      WHERE "threadId" = ${threadId}
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `;
    return rows.map((r) => r.userId);
  } catch {
    return [];
  }
}

export async function toggleThreadSubscription(
  userId: string,
  threadId: string
): Promise<{ subscribed: boolean; count: number }> {
  await ensureSubscriptionTable();

  const existing = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "ThreadSubscription"
    WHERE "userId" = ${userId} AND "threadId" = ${threadId}
    LIMIT 1
  `;

  let subscribed = false;
  if (existing.length > 0) {
    await prisma.$executeRaw`
      DELETE FROM "ThreadSubscription"
      WHERE "userId" = ${userId} AND "threadId" = ${threadId}
    `;
    subscribed = false;
  } else {
    const id = `sub_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const nowIso = new Date().toISOString();
    await prisma.$executeRaw`
      INSERT INTO "ThreadSubscription" ("id", "userId", "threadId", "createdAt")
      VALUES (${id}, ${userId}, ${threadId}, ${nowIso})
      ON CONFLICT ("userId", "threadId") DO NOTHING
    `;
    subscribed = true;
  }

  const countRows = await prisma.$queryRaw<Array<{ count: number | bigint }>>`
    SELECT COUNT(*) as count FROM "ThreadSubscription" WHERE "threadId" = ${threadId}
  `;

  return {
    subscribed,
    count: countRows[0] ? Number(countRows[0].count) : 0,
  };
}

export async function deleteSubscriptionsByThreadId(threadId: string): Promise<void> {
  try {
    await ensureSubscriptionTable();
    await prisma.$executeRaw`
      DELETE FROM "ThreadSubscription" WHERE "threadId" = ${threadId}
    `;
  } catch {
    // yoksay
  }
}
