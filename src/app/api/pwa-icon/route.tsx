import { renderAppIconImage } from '@/lib/appIcon';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawSize = Number(searchParams.get('size') || '192');
  const size = rawSize === 512 ? 512 : 192;
  const maskable = searchParams.get('maskable') === '1';

  const img = renderAppIconImage(size, {
    rounded: !maskable,
    maskable,
  });

  img.headers.set(
    'Cache-Control',
    'public, max-age=604800, stale-while-revalidate=86400'
  );
  return img;
}
