import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '@/lib/siteSettings';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/og', '/api/pwa-icon'],
      disallow: ['/admin', '/api/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
