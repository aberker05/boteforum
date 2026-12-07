import type { MetadataRoute } from 'next';
import { DEFAULT_SITE_SETTINGS, getSiteSettings } from '@/lib/siteSettings';

export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let settings = DEFAULT_SITE_SETTINGS;
  try {
    settings = await getSiteSettings();
  } catch {
    settings = DEFAULT_SITE_SETTINGS;
  }

  const fullName =
    `${settings.siteNamePrimary}${settings.siteNameAccent}`.trim() ||
    'BÖTEForum';
  const tagline =
    settings.siteTagline || 'Teknoloji, Yazılım ve BÖTE Topluluk Forumu';

  return {
    name: `${fullName} — ${tagline}`,
    short_name: fullName,
    description: settings.footerDescription,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0D0F12',
    theme_color: '#0D0F12',
    lang: 'tr',
    categories: ['education', 'technology', 'developer tools', 'social'],
    icons: [
      {
        src: '/icon',
        sizes: '32x32',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/api/pwa-icon?size=192',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/api/pwa-icon?size=512',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/api/pwa-icon?size=512&maskable=1',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
