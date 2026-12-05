import React from 'react';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth';
import { getAllTechNews } from '@/lib/techNews';
import { getSiteSettings, getSiteBaseUrl } from '@/lib/siteSettings';
import { hasEmbeddedVideoInMarkdown } from '@/lib/videoUtils';
import { TechNewsClient } from '@/components/TechNewsClient';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  const siteUrl = getSiteBaseUrl();
  const title = `Teknoloji Gündemi & Radar — ${fullName}`;
  const description =
    'Yapay zeka, yazılım mühendisliği, siber güvenlik, donanım ve eğitim teknolojilerindeki en güncel gelişmeler.';

  return {
    title,
    description,
    alternates: {
      canonical: '/haberler',
    },
    openGraph: {
      type: 'website',
      url: `${siteUrl}/haberler`,
      siteName: fullName,
      title,
      description,
      images: [{ url: '/api/og', width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/api/og'],
    },
  };
}

export default async function TechNewsPage() {
  const [user, news] = await Promise.all([
    getCurrentUser(),
    getAllTechNews(),
  ]);

  const canModerate =
    Boolean(user) && (user!.role === 'ADMIN' || user!.role === 'MODERATOR');

  // Normal ziyaretçilerde liste sayfasının RSC yükünü küçültmek için uzun makale gövdesini göndermeyip video bayrağını koru
  const optimizedNews = canModerate
    ? news
    : news.map((n) => ({
        ...n,
        content: hasEmbeddedVideoInMarkdown(n.content)
          ? '[🎬 Video: Klip](data:video/mp4;base64,AA==)'
          : '',
      }));

  return <TechNewsClient initialNews={optimizedNews} currentUser={user} />;
}
