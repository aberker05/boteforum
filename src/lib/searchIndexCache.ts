import { prisma } from './prisma';
import { normalizeSearchText } from './utils';
import { hasEmbeddedVideoInMarkdown } from './videoUtils';

const BASE64_MEDIA_REGEX =
  /data:(?:image|video)\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=\s]+/gi;

export function stripMarkdownForSearch(raw: string): string {
  if (!raw) return '';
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

export function stripMarkdownForExcerpt(raw: string): string {
  if (!raw) return '';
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

export function sanitizeCardPreviewContent(raw: string, maxLen = 460): string {
  if (!raw) return '';
  const hasImg = /!\[[^\]]*\]\([^)]+\)/.test(raw);
  const hasVid = hasEmbeddedVideoInMarkdown(raw);
  const hasCode = raw.includes('```');

  const cleaned = raw
    .replace(/!\[([^\]]*)\]\(data:image\/[^)\s]+\)/gi, '[$1 Görsel]')
    .replace(/\[([^\]]*)\]\(data:video\/[^)\s]+\)/gi, '[$1 Video]')
    .slice(0, maxLen);

  let badgesPrefix = '';
  if (hasImg && !cleaned.includes('![') && !cleaned.includes('Görsel]')) {
    badgesPrefix += '![Görsel](https://gorsel) ';
  }
  if (hasVid && !hasEmbeddedVideoInMarkdown(cleaned)) {
    badgesPrefix += '[🎬 Video: Klip](data:video/mp4;base64,AA==) ';
  }
  if (hasCode && !cleaned.includes('```')) {
    badgesPrefix += '```kod``` ';
  }
  return `${badgesPrefix}${cleaned}`.trim();
}

export function buildContextualExcerpt(
  cleanText: string,
  normTerms: string[],
  maxLen = 145
): string {
  if (!cleanText) return '';
  if (normTerms.length === 0 || cleanText.length <= maxLen) {
    return cleanText.slice(0, maxLen);
  }

  const normClean = normalizeSearchText(cleanText);
  let bestIdx = -1;
  for (const term of normTerms) {
    const found = normClean.indexOf(term);
    if (found !== -1 && (bestIdx === -1 || found < bestIdx)) {
      bestIdx = found;
    }
  }

  if (bestIdx <= 32) {
    return cleanText.slice(0, maxLen);
  }

  const start = Math.max(0, bestIdx - 36);
  const slice = cleanText.slice(start, start + maxLen).trim();
  return `${start > 0 ? '...' : ''}${slice}`;
}

export interface IndexedThreadItem {
  id: string;
  title: string;
  slug: string;
  previewContent: string;
  cleanBody: string;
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
  author: {
    username: string;
    displayName: string;
    avatarColor: string;
    role: string;
    reputation: number;
  };
  category: {
    name: string;
    slug: string;
    color: string;
    icon: string;
  };
  lastReply: {
    createdAt: Date;
    author: {
      username: string;
      displayName: string;
      avatarColor: string;
    };
  } | null;
  normTitle: string;
  normTags: string;
  normCategory: string;
  normCategorySlug: string;
  normAuthorUsername: string;
  normAuthorDisplay: string;
  normBody: string;
}

export interface IndexedCommentItem {
  id: string;
  threadId: string;
  isAccepted: boolean;
  authorUsername: string;
  cleanContent: string;
  normContent: string;
  normAuthorUsername: string;
}

export interface IndexedUserItem {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  reputation: number;
  role: string;
  normUsername: string;
  normDisplayName: string;
}

export interface SearchCorpus {
  threads: IndexedThreadItem[];
  commentsByThread: Map<string, IndexedCommentItem[]>;
  users: IndexedUserItem[];
  allTags: Array<{ tag: string; count: number; normTag: string }>;
  builtAt: number;
}

const SEARCH_CORPUS_TTL_MS = 180_000;
export const SEARCH_CORPUS_THREAD_LIMIT = 2500;

const globalForSearchCorpus = globalThis as unknown as {
  searchCorpusCache?: { data: SearchCorpus; expiresAt: number };
  searchCorpusInFlight?: Promise<SearchCorpus>;
};

export function invalidateSearchCorpus() {
  globalForSearchCorpus.searchCorpusCache = undefined;
  globalForSearchCorpus.searchCorpusInFlight = undefined;
}

export async function getSearchCorpus(): Promise<SearchCorpus> {
  const now = Date.now();
  if (
    globalForSearchCorpus.searchCorpusCache &&
    globalForSearchCorpus.searchCorpusCache.expiresAt > now
  ) {
    return globalForSearchCorpus.searchCorpusCache.data;
  }

  if (globalForSearchCorpus.searchCorpusInFlight) {
    return globalForSearchCorpus.searchCorpusInFlight;
  }

  const promise = (async () => {
    const [rawThreads, rawComments, rawUsers] = await Promise.all([
      prisma.thread.findMany({
        take: SEARCH_CORPUS_THREAD_LIMIT,
        orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
        select: {
          id: true,
          title: true,
          slug: true,
          content: true,
          views: true,
          isPinned: true,
          isLocked: true,
          isSolved: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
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
          bookmarks: {
            select: {
              userId: true,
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
      }),
      prisma.comment.findMany({
        take: 4000,
        orderBy: [{ isAccepted: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          threadId: true,
          content: true,
          isAccepted: true,
          author: {
            select: {
              username: true,
            },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: { not: 'BANNED' } },
        orderBy: { reputation: 'desc' },
        take: 1000,
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarColor: true,
          reputation: true,
          role: true,
        },
      }),
    ]);

    const tagCounts: Record<string, number> = {};

    const threads: IndexedThreadItem[] = rawThreads.map((t) => {
      if (t.tags) {
        for (const part of t.tags.split(',')) {
          const cleanTag = part.trim();
          if (cleanTag) {
            tagCounts[cleanTag] = (tagCounts[cleanTag] || 0) + 1;
          }
        }
      }

      const upvoters = t.votes
        .filter((v) => v.value === 1)
        .map((v) => v.userId);
      const bookmarkers = t.bookmarks.map((b) => b.userId);
      const latestComment = t.comments[0];
      const cleanBody = stripMarkdownForSearch(t.content);
      const excerpt = stripMarkdownForExcerpt(t.content).slice(0, 145);

      return {
        id: t.id,
        title: t.title,
        slug: t.slug,
        previewContent: sanitizeCardPreviewContent(t.content, 460),
        cleanBody,
        excerpt,
        tags: t.tags,
        views: t.views,
        isPinned: t.isPinned,
        isLocked: t.isLocked,
        isSolved: t.isSolved,
        hasVideo: hasEmbeddedVideoInMarkdown(t.content),
        hasCode: t.content.includes('```'),
        hasImage: /!\[[^\]]*\]\([^)]+\)/.test(t.content),
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        score: upvoters.length,
        voteUserIds: upvoters,
        bookmarkedUserIds: bookmarkers,
        commentCount: t._count.comments,
        author: t.author,
        category: t.category,
        lastReply: latestComment
          ? {
              createdAt: latestComment.createdAt,
              author: latestComment.author,
            }
          : null,
        normTitle: normalizeSearchText(t.title),
        normTags: normalizeSearchText(t.tags),
        normCategory: normalizeSearchText(t.category.name),
        normCategorySlug: normalizeSearchText(t.category.slug),
        normAuthorUsername: normalizeSearchText(t.author.username),
        normAuthorDisplay: normalizeSearchText(t.author.displayName),
        normBody: normalizeSearchText(cleanBody),
      };
    });

    const commentsByThread = new Map<string, IndexedCommentItem[]>();
    for (const c of rawComments) {
      const cleanContent = stripMarkdownForSearch(c.content);
      if (!cleanContent) continue;
      const item: IndexedCommentItem = {
        id: c.id,
        threadId: c.threadId,
        isAccepted: c.isAccepted,
        authorUsername: c.author.username,
        cleanContent,
        normContent: normalizeSearchText(cleanContent),
        normAuthorUsername: normalizeSearchText(c.author.username),
      };
      const existing = commentsByThread.get(c.threadId);
      if (existing) {
        existing.push(item);
      } else {
        commentsByThread.set(c.threadId, [item]);
      }
    }

    const users: IndexedUserItem[] = rawUsers.map((u) => ({
      ...u,
      normUsername: normalizeSearchText(u.username),
      normDisplayName: normalizeSearchText(u.displayName),
    }));

    const allTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({
        tag,
        count,
        normTag: normalizeSearchText(tag),
      }));

    const corpus: SearchCorpus = {
      threads,
      commentsByThread,
      users,
      allTags,
      builtAt: Date.now(),
    };

    globalForSearchCorpus.searchCorpusCache = {
      data: corpus,
      expiresAt: Date.now() + SEARCH_CORPUS_TTL_MS,
    };

    return corpus;
  })().finally(() => {
    globalForSearchCorpus.searchCorpusInFlight = undefined;
  });

  globalForSearchCorpus.searchCorpusInFlight = promise;
  return promise;
}

export interface ParsedSearchQuery {
  terms: string[];
  authorFilter: string;
  tagFilter: string;
  categoryFilter: string;
  onlySolved: boolean;
  onlyVideo: boolean;
  onlyCode: boolean;
}

export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  let authorFilter = '';
  let tagFilter = '';
  let categoryFilter = '';
  let onlySolved = false;
  let onlyVideo = false;
  let onlyCode = false;
  const rawTerms: string[] = [];

  const tokens = rawQuery.trim().split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (token.startsWith('@') && token.length > 1) {
      authorFilter = normalizeSearchText(token.slice(1));
    } else if (token.startsWith('#') && token.length > 1) {
      tagFilter = normalizeSearchText(token.slice(1));
    } else if (lower.startsWith('kategori:') && token.length > 9) {
      categoryFilter = normalizeSearchText(token.slice(9));
    } else if (
      lower === 'cozuldu:evet' ||
      lower === 'çözüldü:evet' ||
      lower === 'cozum:evet' ||
      lower === 'çözüm:evet' ||
      lower === 'is:solved'
    ) {
      onlySolved = true;
    } else if (lower === 'video:evet' || lower === 'has:video') {
      onlyVideo = true;
    } else if (lower === 'kod:evet' || lower === 'has:code') {
      onlyCode = true;
    } else {
      const norm = normalizeSearchText(token);
      if (norm) rawTerms.push(norm);
    }
  }

  return {
    terms: rawTerms,
    authorFilter,
    tagFilter,
    categoryFilter,
    onlySolved,
    onlyVideo,
    onlyCode,
  };
}
