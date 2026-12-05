import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { getAllTechNews } from '@/lib/techNews';
import { hasEmbeddedVideoInMarkdown } from '@/lib/videoUtils';
import { TechNewsClient } from '@/components/TechNewsClient';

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
