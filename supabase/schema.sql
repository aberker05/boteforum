-- ============================================================================
-- BÖTEFORUM / NOVAFORUM - SUPABASE (POSTGRESQL) VERİTABANI ŞEMASI
-- Bu dosyayı doğrudan Supabase Dashboard -> SQL Editor içerisine yapıştırıp
-- "Run" butonuna basarak tüm tabloları, indeksleri, RLS güvenlik katmanını
-- ve başlangıç kategorilerini tek tıkla oluşturabilirsiniz.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "username" TEXT NOT NULL UNIQUE,
  "email" TEXT NOT NULL UNIQUE,
  "password" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "bio" TEXT,
  "avatarColor" TEXT NOT NULL DEFAULT '#6366f1',
  "role" TEXT NOT NULL DEFAULT 'MEMBER',
  "reputation" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Category" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "description" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT 'MessageSquare',
  "color" TEXT NOT NULL DEFAULT '#6366f1',
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Thread" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "content" TEXT NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  "isPinned" BOOLEAN NOT NULL DEFAULT false,
  "isLocked" BOOLEAN NOT NULL DEFAULT false,
  "isSolved" BOOLEAN NOT NULL DEFAULT false,
  "tags" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "categoryId" TEXT NOT NULL REFERENCES "Category"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "Comment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "content" TEXT NOT NULL,
  "isAccepted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "threadId" TEXT NOT NULL REFERENCES "Thread"("id") ON DELETE CASCADE,
  "parentId" TEXT REFERENCES "Comment"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "Vote" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "value" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "threadId" TEXT REFERENCES "Thread"("id") ON DELETE CASCADE,
  "commentId" TEXT REFERENCES "Comment"("id") ON DELETE CASCADE,
  UNIQUE("userId", "threadId"),
  UNIQUE("userId", "commentId")
);

CREATE TABLE IF NOT EXISTS "Bookmark" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "threadId" TEXT NOT NULL REFERENCES "Thread"("id") ON DELETE CASCADE,
  UNIQUE("userId", "threadId")
);

CREATE TABLE IF NOT EXISTS "TechNews" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "summary" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "badgeColor" TEXT NOT NULL DEFAULT '#6366f1',
  "source" TEXT NOT NULL DEFAULT 'NovaTech Radar',
  "readTime" TEXT NOT NULL DEFAULT '3 dk okuma',
  "isFeatured" INTEGER NOT NULL DEFAULT 0,
  "views" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL,
  "imageUrl" TEXT NOT NULL DEFAULT '',
  "videoUrl" TEXT NOT NULL DEFAULT ''
);

ALTER TABLE "TechNews" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "TechNews" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "TechNewsComment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "newsId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "parentId" TEXT,
  "createdAt" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "ThreadPoll" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "threadId" TEXT NOT NULL UNIQUE,
  "question" TEXT NOT NULL,
  "expiresAt" TEXT,
  "allowMultiple" INTEGER NOT NULL DEFAULT 0,
  "isClosed" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "ThreadPoll" ADD COLUMN IF NOT EXISTS "expiresAt" TEXT;
ALTER TABLE "ThreadPoll" ADD COLUMN IF NOT EXISTS "allowMultiple" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ThreadPoll" ADD COLUMN IF NOT EXISTS "isClosed" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "ThreadPollOption" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pollId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "ThreadPollVote" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pollId" TEXT NOT NULL,
  "optionId" TEXT NOT NULL,
  "selectedOptionIds" TEXT,
  "userId" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("pollId", "userId")
);

ALTER TABLE "ThreadPollVote" ADD COLUMN IF NOT EXISTS "selectedOptionIds" TEXT;

CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "actorUsername" TEXT NOT NULL,
  "actorDisplayName" TEXT NOT NULL,
  "actorAvatarColor" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "link" TEXT NOT NULL,
  "isRead" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ContentReport" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "reporterId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "threadSlug" TEXT NOT NULL,
  "targetSummary" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "details" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "PasswordReset" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL
);

ALTER TABLE "PasswordReset" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "SiteSettings" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "siteNamePrimary" TEXT NOT NULL,
  "siteNameAccent" TEXT NOT NULL,
  "siteTagline" TEXT NOT NULL,
  "logoType" TEXT NOT NULL DEFAULT 'icon',
  "logoIcon" TEXT NOT NULL DEFAULT 'Terminal',
  "logoText" TEXT NOT NULL DEFAULT 'NF',
  "logoImageUrl" TEXT NOT NULL DEFAULT '',
  "brandColor" TEXT NOT NULL DEFAULT '#10B981',
  "footerDescription" TEXT NOT NULL,
  "copyrightText" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);

-- ============================================================================
-- PERFORMANS İNDEKSLERİ (Foreign Key & Sorgu Optimizasyonu)
-- ============================================================================
CREATE INDEX IF NOT EXISTS "idx_thread_category" ON "Thread"("categoryId");
CREATE INDEX IF NOT EXISTS "idx_thread_category_updated" ON "Thread"("categoryId", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_thread_pinned_updated" ON "Thread"("isPinned" DESC, "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_thread_author" ON "Thread"("authorId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_thread_solved" ON "Thread"("isSolved");
CREATE INDEX IF NOT EXISTS "idx_thread_updated" ON "Thread"("updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_comment_thread" ON "Comment"("threadId");
CREATE INDEX IF NOT EXISTS "idx_comment_thread_accepted" ON "Comment"("threadId", "isAccepted" DESC, "createdAt" ASC);
CREATE INDEX IF NOT EXISTS "idx_comment_author" ON "Comment"("authorId", "isAccepted");
CREATE INDEX IF NOT EXISTS "idx_comment_parent" ON "Comment"("parentId");
CREATE INDEX IF NOT EXISTS "idx_user_role_reputation" ON "User"("role", "reputation" DESC);
CREATE INDEX IF NOT EXISTS "idx_vote_thread" ON "Vote"("threadId");
CREATE INDEX IF NOT EXISTS "idx_vote_comment" ON "Vote"("commentId");
CREATE INDEX IF NOT EXISTS "idx_bookmark_user" ON "Bookmark"("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_notification_user" ON "Notification"("userId", "isRead");
CREATE INDEX IF NOT EXISTS "idx_notification_user_created" ON "Notification"("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_notification_link" ON "Notification"("link");
CREATE INDEX IF NOT EXISTS "idx_technews_comment_news" ON "TechNewsComment"("newsId");
CREATE INDEX IF NOT EXISTS "idx_technews_comment_author" ON "TechNewsComment"("authorId");
CREATE INDEX IF NOT EXISTS "idx_technews_comment_parent" ON "TechNewsComment"("parentId");
CREATE INDEX IF NOT EXISTS "idx_threadpoll_option_poll" ON "ThreadPollOption"("pollId", "orderIndex" ASC);
CREATE INDEX IF NOT EXISTS "idx_threadpoll_vote_option" ON "ThreadPollVote"("optionId");
CREATE INDEX IF NOT EXISTS "idx_threadpoll_vote_user" ON "ThreadPollVote"("userId");
CREATE INDEX IF NOT EXISTS "idx_content_report_reporter" ON "ContentReport"("reporterId");
CREATE INDEX IF NOT EXISTS "idx_content_report_status_created" ON "ContentReport"("status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_password_reset_user" ON "PasswordReset"("userId");
CREATE INDEX IF NOT EXISTS "idx_password_reset_email_created" ON "PasswordReset"("email", "createdAt" DESC);

-- ============================================================================
-- SUPABASE ROW LEVEL SECURITY (RLS) KORUMASI
-- Sunucu tarafı Prisma (postgres rolü) tam erişime devam ederken,
-- dışarıya açık PostgREST / Data API (anon) üzerinden doğrudan erişim kapatılır.
-- ============================================================================
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Thread" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Vote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Bookmark" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TechNews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TechNewsComment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ThreadPoll" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ThreadPollOption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ThreadPollVote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ContentReport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PasswordReset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SiteSettings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "SupportTicket" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'SUPPORT',
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "adminReply" TEXT NOT NULL DEFAULT '',
  "repliedAt" TEXT NOT NULL DEFAULT '',
  "createdAt" TEXT NOT NULL
);
ALTER TABLE "SupportTicket" ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS "idx_support_ticket_user_created" ON "SupportTicket"("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_support_ticket_status_created" ON "SupportTicket"("status", "createdAt" DESC);

-- Dağıtık (çoklu serverless örneği uyumlu) hız sınırı ve brute-force kilit tablosu
CREATE TABLE IF NOT EXISTS "RateLimitBucket" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "count" INTEGER NOT NULL DEFAULT 1,
  "resetAt" BIGINT NOT NULL,
  "lockedUntil" BIGINT
);
ALTER TABLE "RateLimitBucket" ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS "idx_rate_limit_reset" ON "RateLimitBucket"("resetAt");

-- Konu Abonelikleri ("Takip Et")
CREATE TABLE IF NOT EXISTS "ThreadSubscription" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  UNIQUE("userId", "threadId")
);
ALTER TABLE "ThreadSubscription" ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS "idx_thread_sub_thread" ON "ThreadSubscription"("threadId");
CREATE INDEX IF NOT EXISTS "idx_thread_sub_user" ON "ThreadSubscription"("userId", "createdAt" DESC);

-- Moderasyon Denetim Kaydı (Audit Log)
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
);
ALTER TABLE "ModerationLog" ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS "idx_modlog_created" ON "ModerationLog"("createdAt" DESC);
CREATE INDEX IF NOT EXISTS "idx_modlog_actor" ON "ModerationLog"("actorId");

-- Süreli Susturma (Timeout)
CREATE TABLE IF NOT EXISTS "UserMute" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "mutedUntil" BIGINT NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  "mutedById" TEXT NOT NULL,
  "mutedByUsername" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL
);
ALTER TABLE "UserMute" ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS "idx_usermute_until" ON "UserMute"("mutedUntil");

-- ============================================================================
-- YARDIMCI TABLOLARDA VERİTABANI SEVİYESİ FOREIGN KEY & CASCADE BÜTÜNLÜĞÜ
-- Mevcut canlı kurulumlarda olası yetim kayıtları güvenle temizleyip
-- idempotent (tekrar çalıştırılabilir) ON DELETE CASCADE kısıtlarını uygular.
-- ============================================================================
DELETE FROM "TechNewsComment" WHERE "newsId" NOT IN (SELECT "id" FROM "TechNews") OR "authorId" NOT IN (SELECT "id" FROM "User");
UPDATE "TechNewsComment" SET "parentId" = NULL WHERE "parentId" IS NOT NULL AND "parentId" NOT IN (SELECT "id" FROM "TechNewsComment");
DELETE FROM "ThreadPoll" WHERE "threadId" NOT IN (SELECT "id" FROM "Thread");
DELETE FROM "ThreadPollOption" WHERE "pollId" NOT IN (SELECT "id" FROM "ThreadPoll");
DELETE FROM "ThreadPollVote" WHERE "pollId" NOT IN (SELECT "id" FROM "ThreadPoll") OR "optionId" NOT IN (SELECT "id" FROM "ThreadPollOption") OR "userId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "Notification" WHERE "userId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "ContentReport" WHERE "reporterId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "PasswordReset" WHERE "userId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "SupportTicket" WHERE "userId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "ThreadSubscription" WHERE "userId" NOT IN (SELECT "id" FROM "User") OR "threadId" NOT IN (SELECT "id" FROM "Thread");
DELETE FROM "ModerationLog" WHERE "actorId" NOT IN (SELECT "id" FROM "User");
DELETE FROM "UserMute" WHERE "userId" NOT IN (SELECT "id" FROM "User");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_technews_comment_news') THEN
    ALTER TABLE "TechNewsComment" ADD CONSTRAINT "fk_technews_comment_news" FOREIGN KEY ("newsId") REFERENCES "TechNews"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_technews_comment_author') THEN
    ALTER TABLE "TechNewsComment" ADD CONSTRAINT "fk_technews_comment_author" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_technews_comment_parent') THEN
    ALTER TABLE "TechNewsComment" ADD CONSTRAINT "fk_technews_comment_parent" FOREIGN KEY ("parentId") REFERENCES "TechNewsComment"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_threadpoll_thread') THEN
    ALTER TABLE "ThreadPoll" ADD CONSTRAINT "fk_threadpoll_thread" FOREIGN KEY ("threadId") REFERENCES "Thread"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_threadpoll_option_poll') THEN
    ALTER TABLE "ThreadPollOption" ADD CONSTRAINT "fk_threadpoll_option_poll" FOREIGN KEY ("pollId") REFERENCES "ThreadPoll"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_threadpoll_vote_poll') THEN
    ALTER TABLE "ThreadPollVote" ADD CONSTRAINT "fk_threadpoll_vote_poll" FOREIGN KEY ("pollId") REFERENCES "ThreadPoll"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_threadpoll_vote_option') THEN
    ALTER TABLE "ThreadPollVote" ADD CONSTRAINT "fk_threadpoll_vote_option" FOREIGN KEY ("optionId") REFERENCES "ThreadPollOption"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_threadpoll_vote_user') THEN
    ALTER TABLE "ThreadPollVote" ADD CONSTRAINT "fk_threadpoll_vote_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_notification_user') THEN
    ALTER TABLE "Notification" ADD CONSTRAINT "fk_notification_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_content_report_reporter') THEN
    ALTER TABLE "ContentReport" ADD CONSTRAINT "fk_content_report_reporter" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_password_reset_user') THEN
    ALTER TABLE "PasswordReset" ADD CONSTRAINT "fk_password_reset_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_support_ticket_user') THEN
    ALTER TABLE "SupportTicket" ADD CONSTRAINT "fk_support_ticket_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_thread_sub_user') THEN
    ALTER TABLE "ThreadSubscription" ADD CONSTRAINT "fk_thread_sub_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_thread_sub_thread') THEN
    ALTER TABLE "ThreadSubscription" ADD CONSTRAINT "fk_thread_sub_thread" FOREIGN KEY ("threadId") REFERENCES "Thread"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_modlog_actor') THEN
    ALTER TABLE "ModerationLog" ADD CONSTRAINT "fk_modlog_actor" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_usermute_user') THEN
    ALTER TABLE "UserMute" ADD CONSTRAINT "fk_usermute_user" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
  END IF;
END $$;

-- ============================================================================
-- SUPABASE STORAGE: MEDYA BUCKET ('forum-media') & OKUMA POLİTİKASI
-- Yazma işlemleri yalnızca sunucu tarafı /api/upload (service_role) üzerinden yapılır;
-- istemcilere sadece 'forum-media' içindeki görselleri okuma (SELECT) izni verilir.
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'forum-media',
      'forum-media',
      true,
      4194304,
      ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/gif']
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND policyname = 'Public read forum-media'
    ) THEN
      CREATE POLICY "Public read forum-media"
        ON storage.objects FOR SELECT
        TO anon, authenticated
        USING (bucket_id = 'forum-media');
    END IF;
  END IF;
EXCEPTION
  WHEN insufficient_privilege OR undefined_table THEN
    NULL;
END $$;

-- Dışa açık Supabase PostgREST / Data API rollerinin (anon, authenticated)
-- doğrudan tablo erişimini kapat (sunucu tarafı Prisma bağlantısı tam yetkili çalışmaya devam eder)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

-- ============================================================================
-- VARSAYILAN FORUM KATEGORİLERİ (İlk Kurulum İçin Otomatik Yüklenir)
-- ============================================================================
INSERT INTO "Category" ("id", "name", "slug", "description", "icon", "color", "order")
VALUES
  ('cat_genel', 'Genel Tartışma & Duyurular', 'genel-tartisma', 'Topluluk duyuruları, tanışma, teknoloji dünyasından güncel haberler ve sohbet.', 'Megaphone', '#6366f1', 1),
  ('cat_web', 'Web & Mobil Geliştirme', 'web-mobil-gelistirme', 'React, Next.js, Vue, Node.js, React Native, Flutter ve modern web mimarileri.', 'Code2', '#3b82f6', 2),
  ('cat_ai', 'Yapay Zeka & Veri Bilimi', 'yapay-zeka-veri', 'LLM modelleri, otonom ajanlar, makine öğrenmesi, Python ve veri mühendisliği.', 'Sparkles', '#10b981', 3),
  ('cat_tasarim', 'UI/UX & Ürün Tasarımı', 'ui-ux-tasarim', 'Arayüz tasarımı, Figma, tasarım sistemleri, CSS sanatları ve kullanıcı deneyimi.', 'Palette', '#ec4899', 4),
  ('cat_kariyer', 'Kariyer & Proje Vitrin', 'kariyer-proje-vitrin', 'Kendi projelerinizi tanıtın, geri bildirim alın, mülakat deneyimleri ve kariyer tavsiyeleri.', 'Rocket', '#f59e0b', 5),
  ('cat_yardim', 'Soru & Cevap (Teknik Yardım)', 'soru-cevap', 'Kodunuzda takıldığınız noktalar, hata çözümleri ve mimari danışmanlık soruları.', 'HelpCircle', '#8b5cf6', 6),
  ('cat_edtech', 'Eğitim Teknolojileri', 'egitim-teknolojileri', 'Dijital öğrenme araçları, öğretim tasarımı, LMS sistemleri ve eğitimde yapay zeka uygulamaları.', 'BookOpen', '#6366f1', 7),
  ('cat_bote', 'BÖTE & Akademi', 'bote-ve-akademi', 'Bilgisayar ve Öğretim Teknolojileri Eğitimi akademik çalışmaları, öğretmenlik deneyimleri ve bölüm topluluğu.', 'GraduationCap', '#0ea5e9', 8)
ON CONFLICT ("slug") DO NOTHING;
