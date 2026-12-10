import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Clock,
  Eye,
  Newspaper,
  MessageSquare,
  Sparkles,
  Flame,
  Play,
} from 'lucide-react';
import {
  getTechNewsBySlug,
  getAllTechNews,
  getTechNewsComments,
  incrementTechNewsViews,
} from '@/lib/techNews';
import { getCurrentUser } from '@/lib/auth';
import {
  getClientIpFromHeaders,
  isPrefetchRequest,
  shouldCountView,
} from '@/lib/security';
import { getSiteSettings, getSiteBaseUrl } from '@/lib/siteSettings';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { TechNewsComments } from '@/components/TechNewsComments';
import { TechNewsDetailActions } from '@/components/TechNewsDetailActions';
import TechNewsCover from '@/components/TechNewsCover';
import { VideoPlayerCard } from '@/components/VideoEmbed';
import { formatRelativeTime } from '@/lib/utils';

interface NewsDetailProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: NewsDetailProps): Promise<Metadata> {
  const { slug } = await params;
  const [item, settings] = await Promise.all([
    getTechNewsBySlug(slug),
    getSiteSettings(),
  ]);
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  if (!item) {
    return { title: `Haber Bulunamadı — ${fullName}` };
  }
  const siteUrl = getSiteBaseUrl();
  const canonicalPath = `/haberler/${item.slug}`;
  const ogImageUrl = `/api/og?type=news&slug=${encodeURIComponent(item.slug)}`;

  return {
    title: `${item.title} — ${fullName} Teknoloji Gündemi`,
    description: item.summary,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'article',
      url: `${siteUrl}${canonicalPath}`,
      siteName: fullName,
      title: item.title,
      description: item.summary,
      section: item.category,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: item.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: item.title,
      description: item.summary,
      images: [ogImageUrl],
    },
  };
}

export default async function TechNewsDetailPage({ params }: NewsDetailProps) {
  const { slug } = await params;
  const item = await getTechNewsBySlug(slug);

  if (!item) {
    notFound();
  }

  const [user, comments, allNews, reqHeaders] = await Promise.all([
    getCurrentUser(),
    getTechNewsComments(item.id),
    getAllTechNews(),
    headers(),
  ]);

  let displayedViews = Number(item.views);
  if (!isPrefetchRequest(reqHeaders)) {
    const viewerKey = user ? `u:${user.id}` : `ip:${getClientIpFromHeaders(reqHeaders)}`;
    if (shouldCountView(`news:${item.id}:${viewerKey}`)) {
      const newsIdForView = item.id;
      displayedViews += 1;
      after(async () => {
        await incrementTechNewsViews(newsIdForView);
      });
    }
  }
  const relatedNews = allNews.filter((n) => n.id !== item.id).slice(0, 3);
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: item.title,
    description: item.summary,
    image: item.imageUrl && item.imageUrl !== 'none' ? [item.imageUrl] : undefined,
    datePublished: item.createdAt,
    dateModified: item.createdAt,
    articleSection: item.category,
    author: {
      '@type': 'Organization',
      name: item.source || 'BÖTEForum Teknoloji Radarı',
    },
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/CommentAction',
      userInteractionCount: comments.length,
    },
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/haberler"
          className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Tüm Teknolojik Gelişmelere Dön
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <TechNewsDetailActions
            item={item}
            canEdit={
              Boolean(user && (user.role === 'ADMIN' || user.role === 'MODERATOR'))
            }
          />
        </div>
      </div>

      <article className="rounded-md overflow-hidden border border-[#232730] bg-[#15181E]">
        {/* Tam Genişlik Sinematik Kapak Görseli */}
        <div className="relative h-64 sm:h-80 md:h-96 w-full group overflow-hidden border-b border-[#232730]">
          <TechNewsCover
            title={item.title}
            category={item.category}
            badgeColor={item.badgeColor}
            imageUrl={item.imageUrl}
            slug={item.slug}
            className="w-full h-full"
            overlayVariant="detail"
          />

          <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2 font-mono">
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-sm text-xs font-semibold bg-[#0D0F12]/90 border border-[#232730]"
                style={{ color: item.badgeColor }}
              >
                {item.category}
              </span>
              {Number(item.isFeatured) === 1 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-bold bg-[#F59E0B] text-[#0D0F12]">
                  <Flame className="w-3 h-3 fill-[#0D0F12]" />
                  MANŞET
                </span>
              )}
              {item.videoUrl && item.videoUrl !== 'none' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-bold bg-[#0D0F12]/90 border border-[#10B981]/50 text-[#10B981]">
                  <Play className="w-2.5 h-2.5 fill-[#10B981]" />
                  VİDEO İNCELEME
                </span>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-medium bg-[#0D0F12]/90 text-[#E6EDF3] border border-[#232730]">
              <Clock className="w-3.5 h-3.5 text-[#10B981]" />
              {item.readTime}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-8 space-y-6">
          <div className="space-y-4 border-b border-[#232730] pb-5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#8B949E]">
              <span className="font-bold text-[#10B981] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                {item.source}
              </span>
              <span>•</span>
              <span>{formatRelativeTime(item.createdAt)}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                {displayedViews} okunma
              </span>
              <span>•</span>
              <a
                href="#tartisma"
                className="inline-flex items-center gap-1 hover:text-[#10B981] transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {comments.length} yorum
              </a>
            </div>

            <h1 className="text-xl sm:text-2xl md:text-[28px] font-bold text-[#E6EDF3] leading-snug tracking-tight">
              {item.title}
            </h1>

            <p className="text-sm sm:text-[15px] text-[#8B949E] font-medium leading-relaxed bg-[#0D0F12] p-4 rounded-md border border-[#232730]">
              {item.summary}
            </p>
          </div>

          {item.videoUrl && item.videoUrl !== 'none' && (
            <div className="pt-1">
              <VideoPlayerCard
                url={item.videoUrl}
                title={item.title}
                badgeText="GÜNDEM VİDEOSU"
              />
            </div>
          )}

          <div className="py-1 text-sm sm:text-base">
            <MarkdownRenderer content={item.content} />
          </div>
        </div>
      </article>

      {/* Kullanıcı Yorumları ve Tartışma Alanı */}
      <TechNewsComments
        newsId={item.id}
        comments={comments}
        currentUser={user}
      />

      {/* Diğer Güncel Gelişmeler (Görsel Kapaklı) */}
      {relatedNews.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E] flex items-center gap-1.5 px-0.5">
            <Newspaper className="w-3.5 h-3.5 text-[#10B981]" />
            DİĞER GÜNCEL GELİŞMELER
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {relatedNews.map((n) => (
              <Link
                key={n.id}
                href={`/haberler/${n.slug}`}
                className="group rounded-md overflow-hidden border border-[#232730] bg-[#15181E] hover:border-[#10B981]/55 transition-colors flex flex-col"
              >
                <div
                  className="h-[2px] w-full"
                  style={{ backgroundColor: n.badgeColor }}
                />
                <div className="relative h-36 w-full overflow-hidden border-b border-[#232730]">
                  <TechNewsCover
                    title={n.title}
                    category={n.category}
                    badgeColor={n.badgeColor}
                    imageUrl={n.imageUrl}
                    slug={n.slug}
                    className="w-full h-full"
                    overlayVariant="card"
                  />
                  <span
                    className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#0D0F12]/90 border border-[#232730]"
                    style={{ color: n.badgeColor }}
                  >
                    {n.category}
                  </span>
                </div>
                <div className="p-4 space-y-1.5">
                  <h4 className="text-sm font-bold text-[#E6EDF3] group-hover:text-[#10B981] transition-colors line-clamp-2 leading-snug">
                    {n.title}
                  </h4>
                  <p className="text-xs text-[#8B949E] line-clamp-2 leading-relaxed">
                    {n.summary}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
