import { prisma, enablePostgresRls } from './prisma';

export interface PollOptionView {
  id: string;
  text: string;
  orderIndex: number;
  voteCount: number;
  percentage: number;
}

export interface ThreadPollView {
  id: string;
  threadId: string;
  question: string;
  totalVotes: number;
  totalVoters: number;
  userVotedOptionId: string | null;
  userVotedOptionIds: string[];
  allowMultiple: boolean;
  isClosed: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  options: PollOptionView[];
}

interface RawPollRow {
  id: string;
  threadId: string;
  question: string;
  expiresAt?: string | null;
  allowMultiple?: number | boolean | null;
  isClosed?: number | boolean | null;
}

const globalForPolls = globalThis as unknown as {
  pollTablesInitialized?: boolean;
};

export async function ensurePollTables() {
  if (globalForPolls.pollTablesInitialized) return;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "ThreadPoll" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "threadId" TEXT NOT NULL UNIQUE,
      "question" TEXT NOT NULL,
      "expiresAt" TEXT,
      "allowMultiple" INTEGER NOT NULL DEFAULT 0,
      "isClosed" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "ThreadPollOption" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "pollId" TEXT NOT NULL,
      "text" TEXT NOT NULL,
      "orderIndex" INTEGER NOT NULL DEFAULT 0
    )
  `;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "ThreadPollVote" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "pollId" TEXT NOT NULL,
      "optionId" TEXT NOT NULL,
      "selectedOptionIds" TEXT,
      "userId" TEXT NOT NULL,
      "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE("pollId", "userId")
    )
  `;

  // Mevcut kurulumlara yeni anket sütunlarını güvenle ekle (SQLite + PostgreSQL uyumlu)
  await Promise.all([
    prisma.$executeRaw`ALTER TABLE "ThreadPoll" ADD COLUMN "expiresAt" TEXT`.catch(() => {}),
    prisma.$executeRaw`ALTER TABLE "ThreadPoll" ADD COLUMN "allowMultiple" INTEGER NOT NULL DEFAULT 0`.catch(() => {}),
    prisma.$executeRaw`ALTER TABLE "ThreadPoll" ADD COLUMN "isClosed" INTEGER NOT NULL DEFAULT 0`.catch(() => {}),
    prisma.$executeRaw`ALTER TABLE "ThreadPollVote" ADD COLUMN "selectedOptionIds" TEXT`.catch(() => {}),
  ]);

  await Promise.all([
    enablePostgresRls('ThreadPoll'),
    enablePostgresRls('ThreadPollOption'),
    enablePostgresRls('ThreadPollVote'),
  ]);
  globalForPolls.pollTablesInitialized = true;
}

function parseSelectedOptionIds(
  row: { optionId: string; selectedOptionIds?: string | null },
  allowMultiple: boolean,
  validOptionSet: Set<string>
): string[] {
  if (allowMultiple && row.selectedOptionIds && row.selectedOptionIds.trim()) {
    const parsed = Array.from(
      new Set(
        row.selectedOptionIds
          .split(',')
          .map((s) => s.trim())
          .filter((id) => validOptionSet.has(id))
      )
    );
    if (parsed.length > 0) return parsed;
  }
  return validOptionSet.has(row.optionId) ? [row.optionId] : [];
}

function computeIsExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  const ms = new Date(expiresAt).getTime();
  return Number.isFinite(ms) && ms <= Date.now();
}

export async function createPollForThread(
  threadId: string,
  question: string,
  options: string[],
  settings?: {
    durationHours?: number;
    allowMultiple?: boolean;
  }
) {
  await ensurePollTables();

  const cleanQuestion = question.trim().slice(0, 200);
  const cleanOptions = options
    .map((o) => String(o).trim().slice(0, 120))
    .filter((o) => o.length > 0)
    .slice(0, 6);

  if (!cleanQuestion || cleanOptions.length < 2) {
    return null;
  }

  const rawHours = Number(settings?.durationHours || 0);
  const expiresAt =
    Number.isFinite(rawHours) && rawHours > 0
      ? new Date(
          Date.now() + Math.min(720, Math.max(1, Math.round(rawHours))) * 3600_000
        ).toISOString()
      : null;
  const allowMultiple = settings?.allowMultiple ? 1 : 0;

  const pollId = `poll_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const nowIso = new Date().toISOString();

  await prisma.$executeRaw`
    INSERT INTO "ThreadPoll" ("id", "threadId", "question", "expiresAt", "allowMultiple", "isClosed", "createdAt")
    VALUES (${pollId}, ${threadId}, ${cleanQuestion}, ${expiresAt}, ${allowMultiple}, 0, ${nowIso})
  `;

  for (let i = 0; i < cleanOptions.length; i++) {
    const optId = `popt_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`;
    const optText = cleanOptions[i];
    await prisma.$executeRaw`
      INSERT INTO "ThreadPollOption" ("id", "pollId", "text", "orderIndex")
      VALUES (${optId}, ${pollId}, ${optText}, ${i})
    `;
  }

  return pollId;
}

export async function getPollByThreadId(
  threadId: string,
  currentUserId?: string
): Promise<ThreadPollView | null> {
  await ensurePollTables();
  const polls = await prisma.$queryRaw<RawPollRow[]>`
    SELECT "id", "threadId", "question", "expiresAt", "allowMultiple", "isClosed"
    FROM "ThreadPoll"
    WHERE "threadId" = ${threadId}
    LIMIT 1
  `;

  if (polls.length === 0) return null;
  return getPollDetailsByRow(polls[0], currentUserId);
}

async function getPollDetailsByRow(
  poll: RawPollRow,
  currentUserId?: string
): Promise<ThreadPollView> {
  const allowMultiple = Boolean(Number(poll.allowMultiple || 0));
  const isClosed = Boolean(Number(poll.isClosed || 0));
  const expiresAt = poll.expiresAt || null;
  const isExpired = computeIsExpired(expiresAt);

  const [options, votes] = await Promise.all([
    prisma.$queryRaw<
      Array<{ id: string; text: string; orderIndex: number }>
    >`SELECT "id", "text", "orderIndex" FROM "ThreadPollOption" WHERE "pollId" = ${poll.id} ORDER BY "orderIndex" ASC`,
    prisma.$queryRaw<
      Array<{ optionId: string; selectedOptionIds?: string | null; userId: string }>
    >`SELECT "optionId", "selectedOptionIds", "userId" FROM "ThreadPollVote" WHERE "pollId" = ${poll.id}`,
  ]);

  const validOptionSet = new Set(options.map((o) => o.id));
  const countsByOption = new Map<string, number>();
  let totalSelections = 0;
  let userVotedOptionIds: string[] = [];

  for (const vote of votes) {
    const chosen = parseSelectedOptionIds(vote, allowMultiple, validOptionSet);
    if (currentUserId && vote.userId === currentUserId) {
      userVotedOptionIds = chosen;
    }
    for (const optId of chosen) {
      countsByOption.set(optId, (countsByOption.get(optId) || 0) + 1);
      totalSelections += 1;
    }
  }

  const totalVoters = votes.length;
  const denominator = allowMultiple ? totalVoters : totalSelections;

  const formattedOptions: PollOptionView[] = options.map((opt) => {
    const voteCount = countsByOption.get(opt.id) || 0;
    const percentage =
      denominator > 0 ? Math.min(100, Math.round((voteCount / denominator) * 100)) : 0;
    return {
      id: opt.id,
      text: opt.text,
      orderIndex: Number(opt.orderIndex),
      voteCount,
      percentage,
    };
  });

  return {
    id: poll.id,
    threadId: poll.threadId,
    question: poll.question,
    totalVotes: totalVoters,
    totalVoters,
    userVotedOptionId: userVotedOptionIds[0] || null,
    userVotedOptionIds,
    allowMultiple,
    isClosed,
    isExpired,
    expiresAt,
    options: formattedOptions,
  };
}

export async function voteInPoll(
  pollId: string,
  optionId: string,
  userId: string
): Promise<{ poll?: ThreadPollView; error?: 'NOT_FOUND' | 'POLL_CLOSED' }> {
  await ensurePollTables();

  const polls = await prisma.$queryRaw<RawPollRow[]>`
    SELECT "id", "threadId", "question", "expiresAt", "allowMultiple", "isClosed"
    FROM "ThreadPoll"
    WHERE "id" = ${pollId}
    LIMIT 1
  `;

  if (polls.length === 0) return { error: 'NOT_FOUND' };
  const poll = polls[0];

  const isClosed = Boolean(Number(poll.isClosed || 0));
  const isExpired = computeIsExpired(poll.expiresAt || null);
  if (isClosed || isExpired) {
    return { error: 'POLL_CLOSED' };
  }

  const allOptions = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "ThreadPollOption" WHERE "pollId" = ${pollId}
  `;
  const validOptionSet = new Set(allOptions.map((o) => o.id));
  if (!validOptionSet.has(optionId)) {
    return { error: 'NOT_FOUND' };
  }

  const allowMultiple = Boolean(Number(poll.allowMultiple || 0));
  const existing = await prisma.$queryRaw<
    Array<{ id: string; optionId: string; selectedOptionIds?: string | null }>
  >`
    SELECT "id", "optionId", "selectedOptionIds"
    FROM "ThreadPollVote"
    WHERE "pollId" = ${pollId} AND "userId" = ${userId}
    LIMIT 1
  `;

  const nowIso = new Date().toISOString();

  if (allowMultiple) {
    const currentSelection = existing[0]
      ? parseSelectedOptionIds(existing[0], true, validOptionSet)
      : [];
    const nextSelection = currentSelection.includes(optionId)
      ? currentSelection.filter((id) => id !== optionId)
      : [...currentSelection, optionId];

    if (nextSelection.length === 0) {
      if (existing[0]) {
        await prisma.$executeRaw`
          DELETE FROM "ThreadPollVote" WHERE "id" = ${existing[0].id}
        `;
      }
    } else {
      const serialized = nextSelection.join(',');
      if (existing[0]) {
        await prisma.$executeRaw`
          UPDATE "ThreadPollVote"
          SET "optionId" = ${nextSelection[0]}, "selectedOptionIds" = ${serialized}, "createdAt" = ${nowIso}
          WHERE "id" = ${existing[0].id}
        `;
      } else {
        const voteId = `pvote_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        await prisma.$executeRaw`
          INSERT INTO "ThreadPollVote" ("id", "pollId", "optionId", "selectedOptionIds", "userId", "createdAt")
          VALUES (${voteId}, ${pollId}, ${nextSelection[0]}, ${serialized}, ${userId}, ${nowIso})
        `;
      }
    }
  } else if (existing.length > 0) {
    await prisma.$executeRaw`
      UPDATE "ThreadPollVote"
      SET "optionId" = ${optionId}, "selectedOptionIds" = NULL, "createdAt" = ${nowIso}
      WHERE "id" = ${existing[0].id}
    `;
  } else {
    const voteId = `pvote_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    await prisma.$executeRaw`
      INSERT INTO "ThreadPollVote" ("id", "pollId", "optionId", "selectedOptionIds", "userId", "createdAt")
      VALUES (${voteId}, ${pollId}, ${optionId}, NULL, ${userId}, ${nowIso})
    `;
  }

  const updated = await getPollDetailsByRow(poll, userId);
  return { poll: updated };
}

export async function setPollClosedState(
  pollId: string,
  closed: boolean,
  currentUserId?: string
): Promise<ThreadPollView | null> {
  await ensurePollTables();
  const polls = await prisma.$queryRaw<RawPollRow[]>`
    SELECT "id", "threadId", "question", "expiresAt", "allowMultiple", "isClosed"
    FROM "ThreadPoll"
    WHERE "id" = ${pollId}
    LIMIT 1
  `;
  if (polls.length === 0) return null;

  const flag = closed ? 1 : 0;
  await prisma.$executeRaw`
    UPDATE "ThreadPoll" SET "isClosed" = ${flag} WHERE "id" = ${pollId}
  `;

  return getPollDetailsByRow(
    { ...polls[0], isClosed: flag },
    currentUserId
  );
}
