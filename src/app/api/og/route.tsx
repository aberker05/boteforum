import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/siteSettings';
import { getTechNewsBySlug } from '@/lib/techNews';
import { stripMarkdownForExcerpt } from '@/lib/searchIndexCache';
import { checkRateLimit, getClientIp } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let cachedFonts:
  | Array<{
      name: string;
      data: ArrayBuffer;
      weight: 400 | 600;
      style: 'normal';
    }>
  | null = null;

function loadLocalOgFonts() {
  if (cachedFonts) return cachedFonts;
  try {
    const fontsDir = join(process.cwd(), 'public', 'fonts');
    const sansReg = readFileSync(join(fontsDir, 'og-sans-400.woff'));
    const sansBold = readFileSync(join(fontsDir, 'og-sans-600.woff'));
    const monoReg = readFileSync(join(fontsDir, 'og-mono-400.woff'));

    const toArrayBuffer = (buf: Buffer): ArrayBuffer =>
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;

    cachedFonts = [
      {
        name: 'OgSans',
        data: toArrayBuffer(sansReg),
        weight: 400,
        style: 'normal',
      },
      {
        name: 'OgSans',
        data: toArrayBuffer(sansBold),
        weight: 600,
        style: 'normal',
      },
      {
        name: 'OgMono',
        data: toArrayBuffer(monoReg),
        weight: 400,
        style: 'normal',
      },
    ];
    return cachedFonts;
  } catch {
    return [];
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`og:${ip}`, 80, 60_000);
  if (!rate.allowed) {
    return new Response('Too Many Requests', { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'site';
  const slug = (searchParams.get('slug') || '').trim().slice(0, 200);

  const settings = await getSiteSettings();
  const brandPrimary = settings.siteNamePrimary || 'BÖTE';
  const brandAccent = settings.siteNameAccent || 'Forum';
  const brandTagline =
    settings.siteTagline || 'Geliştirici & Teknoloji Forumu';

  let badgeLabel = 'TOPLULUK PLATFORMU';
  let badgeColor = '#10B981';
  let statusPill = '';
  let statusColor = '#10B981';
  let headline = `${brandPrimary}${brandAccent} — ${brandTagline}`;
  let subtitle = truncateText(settings.footerDescription, 175);
  let authorLine = 'SYS:ONLINE • AÇIK TEKNİK TARTIŞMA AĞI';
  let metricOne = 'YAZILIM & BÖTE';
  let metricTwo = 'TEKNOLOJİ RADARI';

  if (type === 'thread' && slug) {
    const thread = await prisma.thread
      .findUnique({
        where: { slug },
        select: {
          title: true,
          content: true,
          views: true,
          isSolved: true,
          isPinned: true,
          author: {
            select: {
              username: true,
              displayName: true,
            },
          },
          category: {
            select: {
              name: true,
              color: true,
            },
          },
          _count: {
            select: { comments: true },
          },
        },
      })
      .catch(() => null);

    if (thread) {
      badgeLabel = thread.category.name.toUpperCase();
      badgeColor = thread.category.color || '#10B981';
      if (thread.isSolved) {
        statusPill = '✓ ÇÖZÜLDÜ';
        statusColor = '#10B981';
      } else if (thread.isPinned) {
        statusPill = 'SABİTLENDİ';
        statusColor = '#F59E0B';
      }
      headline = truncateText(thread.title, 108);
      subtitle = truncateText(stripMarkdownForExcerpt(thread.content), 165);
      authorLine = `${thread.author.displayName} (@${thread.author.username})`;
      metricOne = `${thread._count.comments} YANIT`;
      metricTwo = `${thread.views} GÖRÜNTÜLENME`;
    }
  } else if (type === 'news' && slug) {
    const news = await getTechNewsBySlug(slug).catch(() => null);
    if (news) {
      badgeLabel = `RADAR // ${news.category.toUpperCase()}`;
      badgeColor = news.badgeColor || '#10B981';
      if (Number(news.isFeatured) === 1) {
        statusPill = 'MANŞET DOSYASI';
        statusColor = '#F59E0B';
      }
      headline = truncateText(news.title, 108);
      subtitle = truncateText(news.summary, 165);
      authorLine = news.source || 'Teknoloji Radarı';
      metricOne = news.readTime.toUpperCase();
      metricTwo = `${news.views} OKUNMA`;
    }
  }

  const fonts = loadLocalOgFonts();

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0D0F12',
          padding: '44px',
          fontFamily: fonts.length > 0 ? 'OgSans' : 'sans-serif',
          color: '#E6EDF3',
        }}
      >
        {/* Ana Çerçeve Kartı */}
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: '#15181E',
            border: '2px solid #232730',
            borderRadius: '14px',
            padding: '46px 52px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Üst Renkli Durum Şeridi */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '6px',
              backgroundColor: badgeColor,
              display: 'flex',
            }}
          />

          {/* Üst Satır: Marka & Kategori Rozeti */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '8px 16px',
                  backgroundColor: '#0D0F12',
                  border: '1px solid #232730',
                  borderRadius: '8px',
                  fontFamily: fonts.length > 0 ? 'OgMono' : 'monospace',
                  fontSize: '18px',
                  color: badgeColor,
                }}
              >
                {badgeLabel}
              </div>

              {statusPill ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 14px',
                    backgroundColor: '#0D0F12',
                    border: `1px solid ${statusColor}`,
                    borderRadius: '8px',
                    fontFamily: fonts.length > 0 ? 'OgMono' : 'monospace',
                    fontSize: '17px',
                    color: statusColor,
                  }}
                >
                  {statusPill}
                </div>
              ) : null}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  backgroundColor: '#10B981',
                  color: '#0D0F12',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: fonts.length > 0 ? 'OgMono' : 'monospace',
                  fontSize: '18px',
                  fontWeight: 600,
                }}
              >
                &gt;_
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  fontSize: '26px',
                  fontWeight: 600,
                }}
              >
                <span style={{ color: '#E6EDF3' }}>{brandPrimary}</span>
                <span style={{ color: '#10B981' }}>{brandAccent}</span>
              </div>
            </div>
          </div>

          {/* Orta Bölüm: Başlık ve Kısa Özet */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              marginTop: '14px',
              marginBottom: '14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: headline.length > 72 ? '42px' : '50px',
                fontWeight: 600,
                lineHeight: 1.2,
                color: '#F0F6FC',
                letterSpacing: '-0.02em',
              }}
            >
              {headline}
            </div>

            {subtitle ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: '23px',
                  lineHeight: 1.45,
                  color: '#8B949E',
                }}
              >
                {subtitle}
              </div>
            ) : null}
          </div>

          {/* Alt Satır: Yazar & Telemetri Metrikleri */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '22px',
              borderTop: '1px solid #232730',
              fontFamily: fonts.length > 0 ? 'OgMono' : 'monospace',
              fontSize: '18px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#E6EDF3',
              }}
            >
              <div
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '999px',
                  backgroundColor: '#10B981',
                  display: 'flex',
                }}
              />
              <span>{authorLine}</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                color: '#8B949E',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  backgroundColor: '#0D0F12',
                  border: '1px solid #232730',
                  color: '#10B981',
                }}
              >
                {metricOne}
              </div>
              <div
                style={{
                  display: 'flex',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  backgroundColor: '#0D0F12',
                  border: '1px solid #232730',
                  color: '#F59E0B',
                }}
              >
                {metricTwo}
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      ...(fonts.length > 0 ? { fonts } : {}),
      headers: {
        'Cache-Control':
          'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      },
    }
  );
}
