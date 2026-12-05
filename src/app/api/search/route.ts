import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getAllTechNews } from '@/lib/techNews';
import { getHomeSidebarData } from '@/lib/homeCache';
import {
  getSearchCorpus,
  parseSearchQuery,
  buildContextualExcerpt,
  stripMarkdownForSearch,
  sanitizeCardPreviewContent,
  SEARCH_CORPUS_THREAD_LIMIT,
  type IndexedCommentItem,
} from '@/lib/searchIndexCache';
import { matchesSearch, normalizeSearchText } from '@/lib/utils';
import { hasEmbeddedVideoInMarkdown } from '@/lib/videoUtils';
import { checkRateLimit, getClientIp } from '@/lib/security';

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`search:${ip}`, 90, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error:
            'Çok fazla arama isteği gönderildi. Lütfen birkaç saniye bekleyin.',
        },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().slice(0, 120);
    const mode = searchParams.get('mode') || 'suggest';

    const [corpus, sidebarData, techNews] = await Promise.all([
      getSearchCorpus(),
      getHomeSidebarData(),
      getAllTechNews(),
    ]);

    // 1. Sorgu yoksa üst menü anlık (0ms) otomatik tamamlama indeksini döndür
    if (!q) {
      const initialThreads = corpus.threads.slice(0, 120).map((t) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        excerpt: t.excerpt,
        tags: t.tags,
        isSolved: t.isSolved,
        hasVideo: t.hasVideo,
        hasCode: t.hasCode,
        hasImage: t.hasImage,
        views: t.views,
        commentCount: t.commentCount,
        author: {
          username: t.author.username,
          displayName: t.author.displayName,
          avatarColor: t.author.avatarColor,
        },
        category: {
          name: t.category.name,
          slug: t.category.slug,
          color: t.category.color,
        },
      }));

      const initialUsers = corpus.users.slice(0, 60).map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarColor: u.avatarColor,
        reputation: u.reputation,
        role: u.role,
      }));

      const initialNews = techNews.map((n) => ({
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

      return NextResponse.json(
        {
          threads: initialThreads,
          categories: sidebarData.categories,
          tags: corpus.allTags.slice(0, 40).map(({ tag, count }) => ({
            tag,
            count,
          })),
          users: initialUsers,
          news: initialNews,
        },
        {
          headers: {
            'Cache-Control': 'private, max-age=15, stale-while-revalidate=45',
          },
        }
      );
    }

    // 2. Çok kelimeli Türkçe-normalize ve operatör destekli (@yazar, #etiket, kategori:, cozuldu:evet) arama
    const parsed = parseSearchQuery(q);
    const normFull = normalizeSearchText(q);
    const isFeedMode = mode === 'feed';
    const currentUser = isFeedMode ? await getCurrentUser() : null;

    const scoredThreads: Array<{
      rank: number;
      thread: (typeof corpus.threads)[number];
      matchedComment: IndexedCommentItem | null;
      snippet: string;
    }> = [];

    for (const t of corpus.threads) {
      if (parsed.onlySolved && !t.isSolved) continue;
      if (parsed.onlyVideo && !t.hasVideo) continue;
      if (parsed.onlyCode && !t.hasCode) continue;
      if (
        parsed.categoryFilter &&
        !t.normCategory.includes(parsed.categoryFilter) &&
        !t.normCategorySlug.includes(parsed.categoryFilter)
      ) {
        continue;
      }
      if (parsed.tagFilter && !t.normTags.includes(parsed.tagFilter)) {
        continue;
      }

      const threadComments = corpus.commentsByThread.get(t.id) || [];

      if (parsed.authorFilter) {
        const authorMatchesThread =
          t.normAuthorUsername.includes(parsed.authorFilter) ||
          t.normAuthorDisplay.includes(parsed.authorFilter);
        const authorMatchesComment = threadComments.some((c) =>
          c.normAuthorUsername.includes(parsed.authorFilter)
        );
        if (!authorMatchesThread && !authorMatchesComment) continue;
      }

      // Çok kelimeli sorguda tüm kelimelerin konu + yorum havuzunda karşılığı olmalı
      if (parsed.terms.length > 0) {
        let bestComment: IndexedCommentItem | null = null;
        let allTermsCovered = true;

        for (const term of parsed.terms) {
          const inThread =
            t.normTitle.includes(term) ||
            t.normTags.includes(term) ||
            t.normCategory.includes(term) ||
            t.normAuthorUsername.includes(term) ||
            t.normAuthorDisplay.includes(term) ||
            t.normBody.includes(term);

          if (inThread) continue;

          const commentWithTerm = threadComments.find((c) =>
            c.normContent.includes(term)
          );
          if (commentWithTerm) {
            if (!bestComment || (!bestComment.isAccepted && commentWithTerm.isAccepted)) {
              bestComment = commentWithTerm;
            }
          } else {
            allTermsCovered = false;
            break;
          }
        }

        if (!allTermsCovered) continue;

        // Eğer konu gövdesinde geçse bile kabul edilmiş çözümde de tam eşleşme varsa yakala
        if (!bestComment) {
          const commentFullHit = threadComments.find((c) =>
            parsed.terms.every((term) => c.normContent.includes(term))
          );
          if (commentFullHit) {
            bestComment = commentFullHit;
          }
        }

        let rank = 0;
        const allInTitle = parsed.terms.every((term) => t.normTitle.includes(term));
        const anyInTitle = parsed.terms.some((term) => t.normTitle.includes(term));
        const anyInTags = parsed.terms.some((term) => t.normTags.includes(term));
        const anyInMeta = parsed.terms.some(
          (term) =>
            t.normCategory.includes(term) ||
            t.normAuthorUsername.includes(term) ||
            t.normAuthorDisplay.includes(term)
        );
        const anyInBody = parsed.terms.some((term) => t.normBody.includes(term));

        if (allInTitle) rank += 130;
        else if (anyInTitle) rank += 75;
        if (anyInTags) rank += 60;
        if (anyInMeta) rank += 35;
        if (anyInBody) rank += 25;
        if (bestComment) rank += bestComment.isAccepted ? 45 : 22;
        if (t.isSolved) rank += 6;
        if (t.isPinned) rank += 4;

        const useCommentExcerpt = !anyInBody && Boolean(bestComment);
        const snippet =
          useCommentExcerpt && bestComment
            ? `💬 @${bestComment.authorUsername}${bestComment.isAccepted ? ' (Çözüm)' : ''}: ${buildContextualExcerpt(
                bestComment.cleanContent,
                parsed.terms,
                125
              )}`
            : buildContextualExcerpt(t.cleanBody, parsed.terms, 145);

        scoredThreads.push({
          rank,
          thread: t,
          matchedComment: useCommentExcerpt ? bestComment : null,
          snippet,
        });
      } else {
        // Yalnızca operatör girildiyse (@kullanici, #etiket, cozuldu:evet vb.)
        const authorComment = parsed.authorFilter
          ? threadComments.find((c) =>
              c.normAuthorUsername.includes(parsed.authorFilter)
            ) || null
          : null;
        scoredThreads.push({
          rank: t.isPinned ? 50 : 25,
          thread: t,
          matchedComment:
            parsed.authorFilter &&
            !t.normAuthorUsername.includes(parsed.authorFilter)
              ? authorComment
              : null,
          snippet:
            authorComment && !t.normAuthorUsername.includes(parsed.authorFilter)
              ? `💬 @${authorComment.authorUsername}: ${authorComment.cleanContent.slice(0, 125)}`
              : t.excerpt,
        });
      }
    }

    scoredThreads.sort(
      (a, b) =>
        b.rank - a.rank ||
        b.thread.score - a.thread.score ||
        b.thread.views - a.thread.views
    );

    // 3. Arşiv 2500 konuyu aştıysa ve az eşleşme varsa daha eski kayıtlarda doğrudan SQL yedeği çalıştır
    const resultLimit = isFeedMode ? 60 : 8;
    const extraArchiveThreads: Array<{
      id: string;
      title: string;
      slug: string;
      previewContent: string;
      excerpt: string;
      tags: string;
      views: number;
      isPinned: boolean;
      isLocked: boolean;
      isSolved: boolean;
      hasVideo: boolean;
      hasCode: boolean;
      hasImage: boolean;
      createdAt: Date;
      updatedAt: Date;
      score: number;
      voteUserIds: string[];
      bookmarkedUserIds: string[];
      commentCount: number;
      author: (typeof corpus.threads)[number]['author'];
      category: (typeof corpus.threads)[number]['category'];
      lastReply: (typeof corpus.threads)[number]['lastReply'];
    }> = [];

    if (
      sidebarData.totalThreads > SEARCH_CORPUS_THREAD_LIMIT &&
      scoredThreads.length < resultLimit &&
      parsed.terms.length > 0
    ) {
      const primaryRawTerm = q
        .split(/\s+/)
        .filter((w) => !w.startsWith('@') && !w.startsWith('#') && !w.includes(':'))[0];

      if (primaryRawTerm && primaryRawTerm.length >= 2) {
        const olderRows = await prisma.thread.findMany({
          skip: SEARCH_CORPUS_THREAD_LIMIT,
          take: 25,
          where: {
            OR: [
              { title: { contains: primaryRawTerm } },
              { tags: { contains: primaryRawTerm.toLowerCase() } },
              { content: { contains: primaryRawTerm } },
            ],
          },
          orderBy: { updatedAt: 'desc' },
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
            votes: { select: { userId: true, value: true } },
            bookmarks: { select: { userId: true } },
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
            _count: { select: { comments: true } },
          },
        });

        const existingIds = new Set(scoredThreads.map((s) => s.thread.id));
        for (const row of olderRows) {
          if (existingIds.has(row.id)) continue;
          const upvoters = row.votes
            .filter((v) => v.value === 1)
            .map((v) => v.userId);
          const latestComment = row.comments[0];
          const cleanBody = stripMarkdownForSearch(row.content);
          extraArchiveThreads.push({
            id: row.id,
            title: row.title,
            slug: row.slug,
            previewContent: sanitizeCardPreviewContent(row.content, 460),
            excerpt: buildContextualExcerpt(cleanBody, parsed.terms, 145),
            tags: row.tags,
            views: row.views,
            isPinned: row.isPinned,
            isLocked: row.isLocked,
            isSolved: row.isSolved,
            hasVideo: hasEmbeddedVideoInMarkdown(row.content),
            hasCode: row.content.includes('```'),
            hasImage: /!\[[^\]]*\]\([^)]+\)/.test(row.content),
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            score: upvoters.length,
            voteUserIds: upvoters,
            bookmarkedUserIds: row.bookmarks.map((b) => b.userId),
            commentCount: row._count.comments,
            author: row.author,
            category: row.category,
            lastReply: latestComment
              ? {
                  createdAt: latestComment.createdAt,
                  author: latestComment.author,
                }
              : null,
          });
        }
      }
    }

    if (isFeedMode) {
      const feedThreads = [
        ...scoredThreads.slice(0, resultLimit).map(({ thread: t, snippet }) => ({
          id: t.id,
          title: t.title,
          slug: t.slug,
          content: snippet ? `${t.previewContent.match(/^(?:!\[Görsel\]\([^)]+\)\s*|\[🎬[^\]]+\]\([^)]+\)\s*|```kod```\s*)+/)?.[0] || ''}${snippet}` : t.previewContent,
          views: t.views,
          isPinned: t.isPinned,
          isLocked: t.isLocked,
          isSolved: t.isSolved,
          tags: t.tags,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          score: t.score,
          userVote:
            currentUser && t.voteUserIds.includes(currentUser.id) ? 1 : 0,
          isBookmarked:
            Boolean(currentUser) &&
            t.bookmarkedUserIds.includes(currentUser!.id),
          commentCount: t.commentCount,
          author: t.author,
          category: t.category,
          lastReply: t.lastReply,
        })),
        ...extraArchiveThreads.map((t) => ({
          id: t.id,
          title: t.title,
          slug: t.slug,
          content: t.excerpt || t.previewContent,
          views: t.views,
          isPinned: t.isPinned,
          isLocked: t.isLocked,
          isSolved: t.isSolved,
          tags: t.tags,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          score: t.score,
          userVote:
            currentUser && t.voteUserIds.includes(currentUser.id) ? 1 : 0,
          isBookmarked:
            Boolean(currentUser) &&
            t.bookmarkedUserIds.includes(currentUser!.id),
          commentCount: t.commentCount,
          author: t.author,
          category: t.category,
          lastReply: t.lastReply,
        })),
      ].slice(0, resultLimit);

      return NextResponse.json({ threads: feedThreads });
    }

    const matchedThreads = [
      ...scoredThreads.slice(0, 8).map(({ thread: t, matchedComment, snippet }) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        excerpt: snippet,
        matchedAnchor: matchedComment ? `#yorum-${matchedComment.id}` : undefined,
        tags: t.tags,
        isSolved: t.isSolved,
        hasVideo: t.hasVideo,
        hasCode: t.hasCode,
        hasImage: t.hasImage,
        views: t.views,
        commentCount: t.commentCount,
        author: {
          username: t.author.username,
          displayName: t.author.displayName,
          avatarColor: t.author.avatarColor,
        },
        category: {
          name: t.category.name,
          slug: t.category.slug,
          color: t.category.color,
        },
      })),
      ...extraArchiveThreads.slice(0, 4).map((t) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        excerpt: t.excerpt,
        tags: t.tags,
        isSolved: t.isSolved,
        hasVideo: t.hasVideo,
        hasCode: t.hasCode,
        hasImage: t.hasImage,
        views: t.views,
        commentCount: t.commentCount,
        author: {
          username: t.author.username,
          displayName: t.author.displayName,
          avatarColor: t.author.avatarColor,
        },
        category: {
          name: t.category.name,
          slug: t.category.slug,
          color: t.category.color,
        },
      })),
    ].slice(0, 8);

    const searchTarget = normFull.replace(/^[@#]/, '');

    const matchedCategories = sidebarData.categories
      .filter(
        (c) =>
          matchesSearch(c.name, searchTarget) ||
          matchesSearch(c.description, searchTarget)
      )
      .slice(0, 4);

    const matchedTags = corpus.allTags
      .filter((t) => t.normTag.includes(searchTarget) || matchesSearch(t.tag, searchTarget))
      .slice(0, 6)
      .map(({ tag, count }) => ({ tag, count }));

    const matchedUsers = corpus.users
      .filter(
        (u) =>
          u.normUsername.includes(searchTarget) ||
          u.normDisplayName.includes(searchTarget) ||
          matchesSearch(u.displayName, searchTarget) ||
          matchesSearch(u.username, searchTarget)
      )
      .slice(0, 6)
      .map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarColor: u.avatarColor,
        reputation: u.reputation,
        role: u.role,
      }));

    const matchedNews = techNews
      .filter(
        (n) =>
          matchesSearch(n.title, searchTarget) ||
          matchesSearch(n.summary, searchTarget) ||
          matchesSearch(n.category, searchTarget) ||
          matchesSearch(stripMarkdownForSearch(n.content), searchTarget)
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

    return NextResponse.json(
      {
        threads: matchedThreads,
        categories: matchedCategories,
        tags: matchedTags,
        users: matchedUsers,
        news: matchedNews,
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=10, stale-while-revalidate=30',
        },
      }
    );
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json(
      { error: 'Arama sırasında bir hata oluştu.' },
      { status: 500 }
    );
  }
}
