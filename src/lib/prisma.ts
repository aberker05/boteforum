import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  corePostgresRlsApplied?: boolean;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error'],
  });

// Hem geliştirme hem de üretim (sıcak sunucu örnekleri) ortamında bağlantı havuzunu tekilleştir
globalForPrisma.prisma = prisma;

export type RlsProtectedTable =
  | 'TechNews'
  | 'TechNewsComment'
  | 'ThreadPoll'
  | 'ThreadPollOption'
  | 'ThreadPollVote'
  | 'Notification'
  | 'ContentReport'
  | 'PasswordReset'
  | 'SiteSettings'
  | 'SupportTicket'
  | 'RateLimitBucket'
  | 'ThreadSubscription'
  | 'ModerationLog'
  | 'UserMute';

export function isPostgresDatabase(): boolean {
  const url = (process.env.DATABASE_URL || '').trim().toLowerCase();
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

export async function enablePostgresRls(table: RlsProtectedTable): Promise<void> {
  if (!isPostgresDatabase()) return;

  if (!globalForPrisma.corePostgresRlsApplied) {
    globalForPrisma.corePostgresRlsApplied = true;
    await Promise.all([
      prisma.$executeRaw`ALTER TABLE "User" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`ALTER TABLE "Thread" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`ALTER TABLE "Comment" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`ALTER TABLE "Vote" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`ALTER TABLE "Bookmark" ENABLE ROW LEVEL SECURITY`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_thread_pinned_updated" ON "Thread"("isPinned" DESC, "updatedAt" DESC)`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_thread_category_updated" ON "Thread"("categoryId", "updatedAt" DESC)`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_comment_thread_accepted" ON "Comment"("threadId", "isAccepted" DESC, "createdAt" ASC)`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_comment_author_accepted" ON "Comment"("authorId", "isAccepted")`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_comment_parent" ON "Comment"("parentId")`.catch(() => {}),
      prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_user_role_reputation" ON "User"("role", "reputation" DESC)`.catch(() => {}),
    ]);
  }

  switch (table) {
    case 'TechNews':
      await prisma.$executeRaw`ALTER TABLE "TechNews" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'TechNewsComment':
      await prisma.$executeRaw`ALTER TABLE "TechNewsComment" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'ThreadPoll':
      await prisma.$executeRaw`ALTER TABLE "ThreadPoll" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'ThreadPollOption':
      await prisma.$executeRaw`ALTER TABLE "ThreadPollOption" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'ThreadPollVote':
      await prisma.$executeRaw`ALTER TABLE "ThreadPollVote" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'Notification':
      await prisma.$executeRaw`ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_notification_link" ON "Notification"("link")`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_notification_user_created" ON "Notification"("userId", "createdAt" DESC)`.catch(() => {});
      break;
    case 'ContentReport':
      await prisma.$executeRaw`ALTER TABLE "ContentReport" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_content_report_status_created" ON "ContentReport"("status", "createdAt" DESC)`.catch(() => {});
      break;
    case 'PasswordReset':
      await prisma.$executeRaw`ALTER TABLE "PasswordReset" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_password_reset_email_created" ON "PasswordReset"("email", "createdAt" DESC)`.catch(() => {});
      break;
    case 'SiteSettings':
      await prisma.$executeRaw`ALTER TABLE "SiteSettings" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      break;
    case 'SupportTicket':
      await prisma.$executeRaw`ALTER TABLE "SupportTicket" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_support_ticket_user_created" ON "SupportTicket"("userId", "createdAt" DESC)`.catch(() => {});
      break;
    case 'RateLimitBucket':
      await prisma.$executeRaw`ALTER TABLE "RateLimitBucket" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_rate_limit_reset" ON "RateLimitBucket"("resetAt")`.catch(() => {});
      break;
    case 'ThreadSubscription':
      await prisma.$executeRaw`ALTER TABLE "ThreadSubscription" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_thread_sub_thread" ON "ThreadSubscription"("threadId")`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_thread_sub_user" ON "ThreadSubscription"("userId", "createdAt" DESC)`.catch(() => {});
      break;
    case 'ModerationLog':
      await prisma.$executeRaw`ALTER TABLE "ModerationLog" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_modlog_created" ON "ModerationLog"("createdAt" DESC)`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_modlog_actor" ON "ModerationLog"("actorId")`.catch(() => {});
      break;
    case 'UserMute':
      await prisma.$executeRaw`ALTER TABLE "UserMute" ENABLE ROW LEVEL SECURITY`.catch(() => {});
      await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "idx_usermute_until" ON "UserMute"("mutedUntil")`.catch(() => {});
      break;
  }
}
