import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectImageTypeFromBytes,
  getSupabaseStorageConfig,
  isTrustedSupabaseStorageUrl,
} from '@/lib/storage';
import { parseVideoSource, isSafeVideoUrl } from '@/lib/videoUtils';

describe('Medya Magic-Byte ve Supabase Storage Güvenliği (storage.ts)', () => {
  it('gerçek PNG, JPEG, GIF ve WEBP dosya başlıklarını doğru tanır', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    assert.deepEqual(detectImageTypeFromBytes(png), { mime: 'image/png', ext: 'png' });

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(detectImageTypeFromBytes(jpg), { mime: 'image/jpeg', ext: 'jpg' });

    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(detectImageTypeFromBytes(gif), { mime: 'image/gif', ext: 'gif' });

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    assert.deepEqual(detectImageTypeFromBytes(webp), { mime: 'image/webp', ext: 'webp' });
  });

  it('SVG, HTML ve bozuk/kısa ikili verileri reddeder', () => {
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    assert.equal(detectImageTypeFromBytes(svgBytes), null);

    const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><script>alert(1)</script>');
    assert.equal(detectImageTypeFromBytes(htmlBytes), null);

    assert.equal(detectImageTypeFromBytes(new Uint8Array([0x89, 0x50])), null);
  });

  it('Supabase Storage yapılandırmasını ve güvenli public URL kilidini doğrular', () => {
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevSecret = process.env.SUPABASE_SECRET_KEY;
    const prevBucket = process.env.SUPABASE_STORAGE_BUCKET;

    try {
      process.env.SUPABASE_URL = 'https://demo12345.supabase.co';
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_key_123';
      process.env.SUPABASE_STORAGE_BUCKET = 'forum-media';

      const cfg = getSupabaseStorageConfig();
      assert.ok(cfg);
      assert.equal(cfg.url, 'https://demo12345.supabase.co');
      assert.equal(cfg.serviceRoleKey, 'sb_secret_test_key_123');
      assert.equal(cfg.bucket, 'forum-media');

      assert.equal(
        isTrustedSupabaseStorageUrl(
          'https://demo12345.supabase.co/storage/v1/object/public/forum-media/avatar/u1/img.webp'
        ),
        true
      );
      assert.equal(
        isTrustedSupabaseStorageUrl(
          'https://demo12345.supabase.co/storage/v1/object/public/other-bucket/img.webp'
        ),
        false
      );
      assert.equal(
        isTrustedSupabaseStorageUrl('https://tracker.evil.com/pixel.png'),
        false
      );
    } finally {
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
      if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = prevSecret;
      if (prevBucket === undefined) delete process.env.SUPABASE_STORAGE_BUCKET;
      else process.env.SUPABASE_STORAGE_BUCKET = prevBucket;
    }
  });
});

describe('Video URL Doğrulama ve Ayrıştırma (videoUtils.ts)', () => {
  it('YouTube ve Vimeo adreslerini güvenli embed URL formatına çevirir', () => {
    const yt = parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.ok(yt);
    assert.equal(yt.provider, 'youtube');
    assert.match(yt.embedUrl, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);

    assert.equal(isSafeVideoUrl('https://youtu.be/dQw4w9WgXcQ'), true);
    assert.equal(isSafeVideoUrl('https://vimeo.com/123456789'), true);
  });

  it('javascript: ve güvensiz protokolleri engeller', () => {
    assert.equal(isSafeVideoUrl('javascript:alert(1)'), false);
    assert.equal(isSafeVideoUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(parseVideoSource('javascript:alert(1)'), null);
  });
});
