import { getCachedHomeThreads } from '@/lib/homeCache';
import { getAllTechNews } from '@/lib/techNews';
import { getSiteSettings, getSiteBaseUrl } from '@/lib/siteSettings';
import { stripMarkdownForExcerpt } from '@/lib/searchIndexCache';
import { checkRateLimit, getClientIp } from '@/lib/security';

export const dynamic = 'force-dynamic';

function escapeXml(raw: string): string {
  return (raw || '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toSafePubDate(input: Date | string): string {
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toUTCString();
  }
  return parsed.toUTCString();
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`rss:${ip}`, 60, 60_000);
  if (!rate.allowed) {
    return new Response('Too Many Requests', { status: 429 });
  }

  const baseUrl = getSiteBaseUrl();
  const [settings, threads, news] = await Promise.all([
    getSiteSettings(),
    getCachedHomeThreads(),
    getAllTechNews(),
  ]);

  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  const tagline =
    settings.siteTagline || 'Teknoloji, Yazılım ve BÖTE Topluluk Forumu';

  interface FeedEntry {
    title: string;
    link: string;
    guid: string;
    description: string;
    category: string;
    author: string;
    publishedAt: Date;
  }

  const entries: FeedEntry[] = [
    ...threads.slice(0, 35).map((t) => ({
      title: t.isSolved ? `[Çözüldü] ${t.title}` : t.title,
      link: `${baseUrl}/konu/${t.slug}`,
      guid: `${baseUrl}/konu/${t.slug}`,
      description: stripMarkdownForExcerpt(t.content).slice(0, 280),
      category: t.category.name,
      author: `@${t.author.username} (${t.author.displayName})`,
      publishedAt: new Date(t.createdAt),
    })),
    ...news.slice(0, 15).map((n) => ({
      title: `[Gündem] ${n.title}`,
      link: `${baseUrl}/haberler/${n.slug}`,
      guid: `${baseUrl}/haberler/${n.slug}`,
      description: (n.summary || '').slice(0, 280),
      category: n.category,
      author: n.source || `${fullName} Teknoloji Radarı`,
      publishedAt: new Date(n.createdAt),
    })),
  ].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());

  const lastBuildDate =
    entries.length > 0
      ? toSafePubDate(entries[0].publishedAt)
      : new Date().toUTCString();

  const itemsXml = entries
    .slice(0, 40)
    .map(
      (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>
      <pubDate>${toSafePubDate(item.publishedAt)}</pubDate>
      <category>${escapeXml(item.category)}</category>
      <description>${escapeXml(item.description)}</description>
    </item>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(`${fullName} — ${tagline}`)}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml(settings.footerDescription)}</description>
    <language>tr-TR</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${escapeXml(`${baseUrl}/feed.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control':
        'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}
