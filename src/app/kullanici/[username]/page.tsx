import React, { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Award,
  Calendar,
  ArrowLeft,
  CheckCircle2,
  Shield,
  Sparkles,
  Flame,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, OAUTH_UNSET_PREFIX } from '@/lib/auth';
import { getSiteSettings, getSiteBaseUrl } from '@/lib/siteSettings';
import { getUserBadges, getUserLevelInfo } from '@/lib/badges';
import { sanitizeCardPreviewContent } from '@/lib/searchIndexCache';
import { ProfileEditModal } from '@/components/ProfileEditModal';
import { ProfileContentTabs } from '@/components/ProfileContentTabs';
import { UserAvatar } from '@/components/UserAvatar';

interface ProfilePageProps {
  params: Promise<{ username: string }>;
}

const getProfileUserByUsername = cache(async function getProfileUserByUsernameImpl(
  username: string
) {
  return prisma.user.findUnique({
    where: { username },
    include: {
      _count: {
        select: {
          threads: true,
          comments: true,
        },
      },
      threads: {
        orderBy: { createdAt: 'desc' },
        take: 60,
        include: {
          author: {
            select: {
              username: true,
              displayName: true,
              avatarColor: true,
              role: true,
              reputation: true,
            },
          },
          category: {
            select: {
              name: true,
              slug: true,
              color: true,
              icon: true,
            },
          },
          votes: {
            select: {
              userId: true,
              value: true,
            },
          },
          comments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              createdAt: true,
              author: {
                select: {
                  username: true,
                  displayName: true,
                  avatarColor: true,
                },
              },
            },
          },
          _count: {
            select: { comments: true },
          },
        },
      },
      comments: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          thread: {
            select: {
              title: true,
              slug: true,
            },
          },
        },
      },
    },
  });
});

export async function generateMetadata({
  params,
}: ProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const [user, settings] = await Promise.all([
    getProfileUserByUsername(username),
    getSiteSettings(),
  ]);
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;

  if (!user) {
    return { title: `Kullanıcı Bulunamadı — ${fullName}` };
  }

  const siteUrl = getSiteBaseUrl();
  const canonicalPath = `/kullanici/${user.username}`;
  const desc =
    user.bio ||
    `${user.displayName} kullanıcısının ${fullName} profili, açtığı konular ve katkıları.`;
  const pageTitle = `${user.displayName} (@${user.username}) — ${fullName}`;

  return {
    title: pageTitle,
    description: desc,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'profile',
      url: `${siteUrl}${canonicalPath}`,
      siteName: fullName,
      title: pageTitle,
      description: desc,
      images: [{ url: '/api/og', width: 1200, height: 630, alt: pageTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: desc,
      images: ['/api/og'],
    },
  };
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { username } = await params;
  const [currentUser, profileUser] = await Promise.all([
    getCurrentUser(),
    getProfileUserByUsername(username),
  ]);

  if (!profileUser) {
    notFound();
  }

  const isOwnProfile = currentUser?.id === profileUser.id;

  const [acceptedSolutionsCount, userBookmarks] = await Promise.all([
    prisma.comment.count({
      where: { authorId: profileUser.id, isAccepted: true },
    }),
    isOwnProfile
      ? prisma.bookmark.findMany({
          where: { userId: profileUser.id },
          orderBy: { createdAt: 'desc' },
          take: 60,
          include: {
            thread: {
              include: {
                author: {
                  select: {
                    username: true,
                    displayName: true,
                    avatarColor: true,
                    role: true,
                    reputation: true,
                  },
                },
                category: {
                  select: {
                    name: true,
                    slug: true,
                    color: true,
                    icon: true,
                  },
                },
                votes: {
                  select: {
                    userId: true,
                    value: true,
                  },
                },
                comments: {
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                  select: {
                    createdAt: true,
                    author: {
                      select: {
                        username: true,
                        displayName: true,
                        avatarColor: true,
                      },
                    },
                  },
                },
                _count: {
                  select: { comments: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const levelInfo = getUserLevelInfo(profileUser.reputation);
  const badges = getUserBadges({
    reputation: profileUser.reputation,
    threadCount: profileUser._count.threads,
    commentCount: profileUser._count.comments,
    acceptedSolutionsCount,
    role: profileUser.role,
  });

  const formattedThreads = profileUser.threads.map((t) => ({
    id: t.id,
    title: t.title,
    slug: t.slug,
    content: sanitizeCardPreviewContent(t.content, 460),
    views: t.views,
    isPinned: t.isPinned,
    isLocked: t.isLocked,
    isSolved: t.isSolved,
    tags: t.tags,
    createdAt: t.createdAt,
    score: t.votes.filter((v) => v.value === 1).length,
    userVote:
      currentUser &&
        t.votes.some((v) => v.userId === currentUser.id && v.value === 1)
        ? 1
        : 0,
    commentCount: t._count.comments,
    author: t.author,
    category: t.category,
    lastReply: t.comments[0]
      ? {
          createdAt: t.comments[0].createdAt,
          author: t.comments[0].author,
        }
      : null,
  }));

  const formattedBookmarks = userBookmarks.map((b) => {
    const t = b.thread;
    return {
      id: t.id,
      title: t.title,
      slug: t.slug,
      content: sanitizeCardPreviewContent(t.content, 460),
      views: t.views,
      isPinned: t.isPinned,
      isLocked: t.isLocked,
      isSolved: t.isSolved,
      tags: t.tags,
      createdAt: t.createdAt,
      score: t.votes.filter((v) => v.value === 1).length,
      userVote:
        currentUser &&
        t.votes.some((v) => v.userId === currentUser.id && v.value === 1)
          ? 1
          : 0,
      commentCount: t._count.comments,
      author: t.author,
      category: t.category,
      lastReply: t.comments[0]
        ? {
            createdAt: t.comments[0].createdAt,
            author: t.comments[0].author,
          }
        : null,
    };
  });

  const formattedComments = profileUser.comments.map((c) => ({
    id: c.id,
    contentPreview: c.content
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '[Görsel]')
      .replace(/\[🎬\s*Video:[^\]]*\]\([^)]+\)/g, '[Video]')
      .replace(/```[\s\S]*?```/g, '[Kod Bloğu]')
      .replace(/[#>*_`~-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180),
    isAccepted: c.isAccepted,
    createdAt: c.createdAt,
    threadTitle: c.thread.title,
    threadSlug: c.thread.slug,
  }));

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Ana Sayfaya Dön
      </Link>

      {/* Üst Profil Kartı */}
      <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <UserAvatar
              name={profileUser.displayName}
              avatar={profileUser.avatarColor}
              className="w-16 h-16 rounded-md text-2xl font-bold border border-[#232730]"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-[#E6EDF3]">
                  {profileUser.displayName}
                </h1>
                {profileUser.role === 'ADMIN' && (
                  <span className="px-2 py-0.5 font-mono text-[10px] font-semibold rounded-sm bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/35">
                    YÖNETİCİ
                  </span>
                )}
                {profileUser.role === 'MODERATOR' && (
                  <span className="px-2 py-0.5 font-mono text-[10px] font-semibold rounded-sm bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35">
                    MODERATÖR
                  </span>
                )}
                {profileUser.role === 'BANNED' && (
                  <span className="px-2 py-0.5 font-mono text-[10px] font-semibold rounded-sm bg-rose-500/15 text-rose-400 border border-rose-500/35">
                    ASKIYA ALINDI
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-[#8B949E] mt-0.5">
                @{profileUser.username}
              </p>
              <p className="mt-2.5 text-sm text-[#E6EDF3]/90 max-w-2xl leading-relaxed">
                {profileUser.bio || 'Henüz biyografi eklenmemiş.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-mono text-[#8B949E]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#10B981]" />
                  Katılım: {new Date(profileUser.createdAt).toLocaleDateString('tr-TR')}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#F59E0B]">
                  <Award className="w-3.5 h-3.5" />
                  {profileUser.reputation} İtibar Puanı
                </span>
              </div>
            </div>
          </div>

          {isOwnProfile && (
            <div className="shrink-0">
              <ProfileEditModal
                initialUsername={profileUser.username}
                initialDisplayName={profileUser.displayName}
                initialEmail={profileUser.email}
                initialBio={profileUser.bio || ''}
                initialColor={profileUser.avatarColor}
                hasLocalPassword={
                  !profileUser.password.startsWith(OAUTH_UNSET_PREFIX)
                }
              />
            </div>
          )}
        </div>

        {/* İstatistik Kutuları */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-[#232730]">
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-xl font-mono font-bold text-[#10B981]">
              {profileUser._count.threads}
            </p>
            <p className="text-[11px] font-mono text-[#8B949E] mt-0.5">
              Açılan Konu
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-xl font-mono font-bold text-[#3B82F6]">
              {profileUser._count.comments}
            </p>
            <p className="text-[11px] font-mono text-[#8B949E] mt-0.5">
              Toplam Yorum
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-xl font-mono font-bold text-[#10B981]">
              {acceptedSolutionsCount}
            </p>
            <p className="text-[11px] font-mono text-[#8B949E] mt-0.5">
              Çözüm Kabulü
            </p>
          </div>
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-xl font-mono font-bold text-[#F59E0B]">
              {profileUser.reputation}
            </p>
            <p className="text-[11px] font-mono text-[#8B949E] mt-0.5">
              İtibar Puanı
            </p>
          </div>
        </div>

        {/* Seviye Çubuğu ve Rozetler */}
        <div className="mt-5 pt-5 border-t border-[#232730] grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 p-3.5 rounded-md bg-[#0D0F12] border border-[#232730] space-y-2">
            <div className="flex items-center justify-between font-mono">
              <span
                className="px-2 py-0.5 rounded-sm text-xs font-semibold border border-[#232730] bg-[#15181E]"
                style={{ color: levelInfo.color }}
              >
                Lv.{levelInfo.level} • {levelInfo.title}
              </span>
              <span className="text-xs font-bold text-[#E6EDF3] tabular-nums">
                {levelInfo.level === 5
                  ? `${profileUser.reputation}p (Maks.)`
                  : `${profileUser.reputation} / ${levelInfo.nextLevelPoints}p`}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-sm bg-[#15181E] overflow-hidden">
              <div
                className="h-full rounded-sm transition-all"
                style={{
                  width: `${levelInfo.progressPercent}%`,
                  backgroundColor: levelInfo.color,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-[#8B949E]">
              <span>
                {levelInfo.level === 5
                  ? 'En yüksek rütbeye ulaşıldı'
                  : `Sonraki seviyeye ${levelInfo.remainingPoints}p kaldı`}
              </span>
              <Link
                href="/kurallar"
                className="font-semibold text-[#10B981] hover:underline"
              >
                Puan Tablosu →
              </Link>
            </div>
          </div>

          <div className="md:col-span-7">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E] mb-2">
              KAZANILAN ROZETLER ({badges.length})
            </p>
            {badges.length === 0 ? (
              <p className="text-xs text-[#8B949E]">
                Henüz rozet kazanılmadı. Konu açarak ve çözümler üreterek rozet kazanabilirsiniz.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    title={b.description}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-[#232730] bg-[#0D0F12]"
                  >
                    {b.icon === 'Shield' || b.icon === 'ShieldCheck' ? (
                      <Shield className="w-3.5 h-3.5" style={{ color: b.color }} />
                    ) : b.icon === 'Sparkles' ? (
                      <Sparkles className="w-3.5 h-3.5" style={{ color: b.color }} />
                    ) : b.icon === 'Flame' ? (
                      <Flame className="w-3.5 h-3.5" style={{ color: b.color }} />
                    ) : b.icon === 'CheckCircle2' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: b.color }} />
                    ) : (
                      <Award className="w-3.5 h-3.5" style={{ color: b.color }} />
                    )}
                    <span className="text-[#E6EDF3]">{b.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Alt İçerik Sekmeleri: Açtığı Konular, Son Yorumlar ve Kaydedilen Konularım */}
      <ProfileContentTabs
        threads={formattedThreads}
        comments={formattedComments}
        bookmarkedThreads={formattedBookmarks}
        isOwnProfile={isOwnProfile}
        isLoggedIn={!!currentUser}
        canModerateThreads={
          !!currentUser &&
          (currentUser.id === profileUser.id ||
            currentUser.role === 'ADMIN' ||
            currentUser.role === 'MODERATOR')
        }
      />
    </div>
  );
}
