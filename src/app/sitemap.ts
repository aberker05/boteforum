import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { getAllTechNews } from '@/lib/techNews';
import { getSiteBaseUrl } from '@/lib/siteSettings';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteBaseUrl();

  const [threads, news, users] = await Promise.all([
    prisma.thread
      .findMany({
        select: { slug: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 1000,
      })
      .catch(() => []),
    getAllTechNews().catch(() => []),
    prisma.user
      .findMany({
        where: { role: { not: 'BANNED' } },
        select: { username: true, createdAt: true },
        orderBy: { reputation: 'desc' },
        take: 300,
      })
      .catch(() => []),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 1,
    },
    {
      url: `${baseUrl}/haberler`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/uyeler`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/kurallar`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/gizlilik`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/destek`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];

  const threadRoutes: MetadataRoute.Sitemap = threads.map((t) => ({
    url: `${baseUrl}/konu/${t.slug}`,
    lastModified: t.updatedAt,
    changeFrequency: 'daily',
    priority: 0.85,
  }));

  const newsRoutes: MetadataRoute.Sitemap = news.map((n) => ({
    url: `${baseUrl}/haberler/${n.slug}`,
    lastModified: new Date(n.createdAt),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const userRoutes: MetadataRoute.Sitemap = users.map((u) => ({
    url: `${baseUrl}/kullanici/${u.username}`,
    lastModified: u.createdAt,
    changeFrequency: 'weekly',
    priority: 0.65,
  }));

  return [...staticRoutes, ...threadRoutes, ...newsRoutes, ...userRoutes];
}
