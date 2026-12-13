import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, normalizeSearchText, matchesSearch } from '@/lib/utils';
import { checkContentModeration } from '@/lib/moderation';
import { getUserLevelInfo, getUserBadges } from '@/lib/badges';

describe('Türkçe Arama Normalizasyonu ve Slug (utils.ts)', () => {
  it('Türkçe karakterleri doğru normalize eder ve esnek arama eşleştirir', () => {
    assert.equal(normalizeSearchText('Yazılım Çözümleri İŞĞÜÖÇ'), 'yazilim cozumleri isguoc');
    assert.equal(matchesSearch('Next.js 15 Öğretim Tasarımı', 'nextjs ogretim'), true);
    assert.equal(matchesSearch('UI/UX Tasarım İlkeleri', 'ui ux ilkeleri'), true);
    assert.equal(matchesSearch('PostgreSQL İndeksleme', 'mongodb'), false);
  });

  it('Türkçe başlıklardan temiz SEO dostu slug üretir', () => {
    assert.equal(
      slugify('BÖTE Öğrencileri İçin TypeScript & Next.js Rehberi!'),
      'bote-ogrencileri-icin-typescript-nextjs-rehberi'
    );
  });
});

describe('İçerik Moderasyonu (moderation.ts)', () => {
  it('XSS/script ve hakaret ifadelerini engeller, normal teknik metni ve güvenli base64 görseli geçirir', () => {
    assert.equal(checkContentModeration('<script>alert(1)</script>').isClean, false);
    assert.equal(checkContentModeration('javascript:void(0)').isClean, false);
    assert.equal(checkContentModeration('Bu çözüm çok aptal olmuş').isClean, false);

    assert.equal(
      checkContentModeration('Next.js 15 App Router ve Prisma ile performans artışı sağladık.').isClean,
      true
    );

    const safeImgText =
      'Ekran görüntüsü: ![img](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=)';
    assert.equal(checkContentModeration(safeImgText).isClean, true);
  });
});

describe('İtibar Seviyeleri ve Rozet Sistemi (badges.ts)', () => {
  it('itibar puanına göre doğru seviye ve ilerleme yüzdesi hesaplar', () => {
    const lv1 = getUserLevelInfo(0);
    assert.equal(lv1.level, 1);
    assert.equal(lv1.progressPercent, 4);
    assert.equal(lv1.remainingPoints, 50);

    const lv2 = getUserLevelInfo(100);
    assert.equal(lv2.level, 2);
    assert.ok(lv2.progressPercent >= 0 && lv2.progressPercent <= 100);

    const lv5 = getUserLevelInfo(950);
    assert.equal(lv5.level, 5);
    assert.equal(lv5.remainingPoints, 0);
    assert.equal(lv5.progressPercent, 100);

    const negativeGuard = getUserLevelInfo(-50);
    assert.equal(negativeGuard.level, 1);
  });

  it('yönetici ve çözüm üreten üyelere uygun rozetleri üretir', () => {
    const badges = getUserBadges({
      reputation: 650,
      threadCount: 12,
      commentCount: 30,
      acceptedSolutionsCount: 5,
      role: 'ADMIN',
    });
    assert.ok(Array.isArray(badges));
    assert.ok(badges.length > 0);
  });
});
