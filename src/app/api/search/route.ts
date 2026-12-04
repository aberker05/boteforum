import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAllTechNews } from '@/lib/techNews';
import { getCachedHomeThreads, getHomeSidebarData } from '@/lib/homeCache';
import { matchesSearch, normalizeSearchText } from '@/lib/utils';
import { hasEmbeddedVideoInMarkdown } from '@/lib/videoUtils';
import { checkRateLimit, getClientIp } from '@/lib/security';

const BASE64_MEDIA_REGEX =
  /data:(?:image|video)\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=]+/gi;

function stripMarkdownForSearch(raw: string): string {
  return raw
    .replace(BASE64_MEDIA_REGEX, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1 [Görsel]')
    .replace(/\[🎬\s*Video:([^\]]*)\]\([^)]+\)/g, '$1 [Video]')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```[a-zA-Z0-9_-]*\n?/g, ' ')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMarkdownForExcerpt(raw: string): string {
  return raw
    .replace(BASE64_MEDIA_REGEX, '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '[Görsel]')
    .replace(/\[🎬\s*Video:[^\]]*\]\([^)]+\)/g, '[Video]')
    .replace(/```[\s\S]*?```/g, '[Kod]')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_`~-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildContextualExcerpt(raw: string, normQuery: string, maxLen = 140): string {
  const clean = stripMarkdownForSearch(raw);
  if (!clean) return '';
  if (!normQuery || clean.length <= maxLen) {
    return clean.slice(0, maxLen);
  }

  const firstTerm = normQuery.split(/\s+/).filter(Boolean)[0];
  if (!firstTerm) return clean.slice(0, maxLen);

  const normClean = normalizeSearchText(clean);
  const idx = normClean.indexOf(firstTerm);
  if (idx <= 30) {
    return clean.slice(0, maxLen);
  }

  const start = Math.max(0, idx - 36);
  const slice = clean.slice(start, start + maxLen).trim();
  return `${start > 0 ? '...' : ''}${slice}`;
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`search:${ip}`, 60, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla arama isteği gönderildi. Lütfen birkaç saniye bekleyin.' },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().slice(0, 120);

    // 1. Sorgu yoksa anlık (0ms) istemci önbelleği için hafif başlangıç indeksini döndür
    if (!q) {
      const [cachedThreads, sidebarData, users, techNews] = await Promise.all([
        getCachedHomeThreads(),
        getHomeSidebarData(),
        prisma.user.findMany({
          where: { role: { not: 'BANNED' } },
          orderBy: { reputation: 'desc' },
          take: 40,
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarColor: true,
            reputation: true,
            role: true,
          },
        }),
        getAllTechNews(),
      ]);

      const categories = sidebarData.categories;
      const threads = cachedThreads.slice(0, 120);

      const tagCounts: Record<string, number> = {};
      threads.forEach((t) => {
        if (!t.tags) return;
        t.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
          .forEach((tag) => {
            tagCounts[tag] = (tagCounts[tag] || 0) + 1;
          });
      });

      const allTags = Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([tag, count]) => ({ tag, count }));

      const formattedThreads = threads.map((t) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        excerpt: stripMarkdownForExcerpt(t.content).slice(0, 140),
        tags: t.tags,
        isSolved: t.isSolved,
        hasVideo: hasEmbeddedVideoInMarkdown(t.content),
        hasCode:
          t.content.includes('```') || t.content.includes('[Kod Bloğu]'),
        hasImage:
          t.content.includes('![') || t.content.includes('[Görsel]'),
        views: t.views,
        commentCount: t.commentCount,
        author: t.author,
        category: t.category,
      }));

      const formattedNews = techNews.map((n) => ({
        id: n.id,
        title: n.title,
        slug: n.slug,
        category: n.category,
        badgeColor: n.badgeColor,
        readTime: n.readTime,
        hasVideo:
          Boolean(n.videoUrl && n.videoUrl !== 'none') ||
          hasEmbeddedVideoInMarkdown(n.content),
      }));

      return NextResponse.json({
        threads: formattedThreads,
        categories,
        tags: allTags,
        users,
        news: formattedNews,
      });
    }

    // 2. Sorgu varsa tüm konuların tam metni, yorum/çözüm yanıtları, tüm üyeler ve haber içeriklerinde derin arama yap
    const normQ = normalizeSearchText(q);

    const [allThreads, recentComments, sidebarData, allUsers, techNews] =
      await Promise.all([
        prisma.thread.findMany({
          take: 500,
          orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
          select: {
            id: true,
            title: true,
            slug: true,
            content: true,
            tags: true,
            isSolved: true,
            views: true,
            author: {
              select: {
                username: true,
                displayName: true,
                avatarColor: true,
              },
            },
            category: {
              select: {
                name: true,
                slug: true,
                color: true,
              },
            },
            _count: {
              select: { comments: true },
            },
          },
        }),
        prisma.comment.findMany({
          take: 600,
          orderBy: [{ isAccepted: 'desc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            content: true,
            isAccepted: true,
            threadId: true,
            author: {
              select: {
                username: true,
              },
            },
          },
        }),
        getHomeSidebarData(),
        prisma.user.findMany({
          where: { role: { not: 'BANNED' } },
          orderBy: { reputation: 'desc' },
          take: 300,
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarColor: true,
            reputation: true,
            role: true,
          },
        }),
        getAllTechNews(),
      ]);

    const tagCounts: Record<string, number> = {};
    for (const t of allThreads) {
      if (!t.tags) continue;
      for (const rawTag of t.tags.split(',')) {
        const tag = rawTag.trim();
        if (tag) {
          tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        }
      }
    }

    const matchedCommentByThread = new Map<
      string,
      { id: string; username: string; isAccepted: boolean; snippet: string }
    >();

    for (const c of recentComments) {
      if (matchedCommentByThread.has(c.threadId)) continue;
      const cleanComment = stripMarkdownForSearch(c.content);
      if (matchesSearch(cleanComment, normQ)) {
        matchedCommentByThread.set(c.threadId, {
          id: c.id,
          username: c.author.username,
          isAccepted: c.isAccepted,
          snippet: buildContextualExcerpt(c.content, normQ, 120),
        });
      }
    }

    const scoredThreads: Array<{
      rank: number;
      item: {
        id: string;
        title: string;
        slug: string;
        excerpt: string;
        matchedAnchor?: string;
        tags: string;
        isSolved: boolean;
        hasVideo: boolean;
        hasCode: boolean;
        hasImage: boolean;
        views: number;
        commentCount: number;
        author: {
          username: string;
          displayName: string;
          avatarColor: string;
        };
        category: {
          name: string;
          slug: string;
          color: string;
        };
      };
    }> = [];

    for (const t of allThreads) {
      let rank = 0;
      const inTitle = matchesSearch(t.title, normQ);
      const inTags = matchesSearch(t.tags, normQ);
      const inMeta =
        matchesSearch(t.category.name, normQ) ||
        matchesSearch(t.author.displayName, normQ) ||
        matchesSearch(t.author.username, normQ);
      const cleanBody = stripMarkdownForSearch(t.content);
      const inBody = matchesSearch(cleanBody, normQ);
      const commentHit = matchedCommentByThread.get(t.id);

      if (inTitle) rank += 100;
      if (inTags) rank += 60;
      if (inMeta) rank += 35;
      if (inBody) rank += 25;
      if (commentHit) rank += commentHit.isAccepted ? 40 : 20;

      if (rank === 0) continue;
      if (t.isSolved) rank += 5;

      const useCommentSnippet = !inBody && Boolean(commentHit);
      const excerpt = useCommentSnippet && commentHit
        ? `💬 @${commentHit.username}: ${commentHit.snippet}`
        : buildContextualExcerpt(t.content, normQ, 140);

      scoredThreads.push({
        rank,
        item: {
          id: t.id,
          title: t.title,
          slug: t.slug,
          excerpt,
          matchedAnchor:
            useCommentSnippet && commentHit ? `#yorum-${commentHit.id}` : undefined,
          tags: t.tags,
          isSolved: t.isSolved,
          hasVideo: hasEmbeddedVideoInMarkdown(t.content),
          hasCode: t.content.includes('```'),
          hasImage: t.content.includes('!['),
          views: t.views,
          commentCount: t._count.comments,
          author: t.author,
          category: t.category,
        },
      });
    }

    scoredThreads.sort((a, b) => b.rank - a.rank || b.item.views - a.item.views);
    const matchedThreads = scoredThreads.slice(0, 8).map((s) => s.item);

    const matchedCategories = sidebarData.categories
      .filter(
        (c) =>
          matchesSearch(c.name, normQ) || matchesSearch(c.description, normQ)
      )
      .slice(0, 4);

    const matchedTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }))
      .filter((t) => matchesSearch(t.tag, normQ))
      .slice(0, 6);

    const matchedUsers = allUsers
      .filter(
        (u) =>
          matchesSearch(u.displayName, normQ) ||
          matchesSearch(u.username, normQ)
      )
      .slice(0, 5);

    const matchedNews = techNews
      .filter(
        (n) =>
          matchesSearch(n.title, normQ) ||
          matchesSearch(n.summary, normQ) ||
          matchesSearch(n.category, normQ) ||
          matchesSearch(stripMarkdownForSearch(n.content), normQ)
      )
      .slice(0, 4)
      .map((n) => ({
        id: n.id,
        title: n.title,
        slug: n.slug,
        category: n.category,
        badgeColor: n.badgeColor,
        readTime: n.readTime,
        hasVideo:
          Boolean(n.videoUrl && n.videoUrl !== 'none') ||
          hasEmbeddedVideoInMarkdown(n.content),
      }));

    return NextResponse.json({
      threads: matchedThreads,
      categories: matchedCategories,
      tags: matchedTags,
      users: matchedUsers,
      news: matchedNews,
    });
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json(
      { error: 'Arama sırasında bir hata oluştu.' },
      { status: 500 }
    );
  }
}

