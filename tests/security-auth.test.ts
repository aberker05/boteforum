import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyRequestOrigin,
  validatePasswordStrength,
  validateMarkdownContent,
  checkRateLimit,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
  checkActionCooldown,
  isPrefetchRequest,
  shouldCountView,
  getClientIpFromHeaders,
} from '@/lib/security';
import {
  OAUTH_UNSET_PREFIX,
  VERIFIED_PWD_PREFIX,
  parseStoredPassword,
  isReservedUsername,
  sanitizeNextPath,
  getPasswordVersion,
} from '@/lib/authHelpers';

describe('Güvenlik & CSRF Koruması (security.ts)', () => {
  it('cross-site ve uyumsuz Origin isteklerini reddeder, aynı alan adını kabul eder', () => {
    const crossSiteReq = new Request('https://boteforum.vercel.app/api/threads', {
      method: 'POST',
      headers: {
        host: 'boteforum.vercel.app',
        'sec-fetch-site': 'cross-site',
        origin: 'https://boteforum.vercel.app',
      },
    });
    assert.equal(verifyRequestOrigin(crossSiteReq), false);

    const evilOriginReq = new Request('https://boteforum.vercel.app/api/threads', {
      method: 'POST',
      headers: {
        host: 'boteforum.vercel.app',
        origin: 'https://evil.example.com',
      },
    });
    assert.equal(verifyRequestOrigin(evilOriginReq), false);

    const nullOriginReq = new Request('https://boteforum.vercel.app/api/threads', {
      method: 'POST',
      headers: {
        host: 'boteforum.vercel.app',
        origin: 'null',
      },
    });
    assert.equal(verifyRequestOrigin(nullOriginReq), false);

    const validOriginReq = new Request('https://boteforum.vercel.app/api/threads', {
      method: 'POST',
      headers: {
        host: 'boteforum.vercel.app',
        origin: 'https://boteforum.vercel.app',
        'sec-fetch-site': 'same-origin',
      },
    });
    assert.equal(verifyRequestOrigin(validOriginReq), true);
  });

  it('parola gücü politikasını (en az 8 karakter, harf + rakam, Türkçe uyumu) doğrular', () => {
    assert.equal(validatePasswordStrength('abc123').valid, false);
    assert.equal(validatePasswordStrength('sadeceharf').valid, false);
    assert.equal(validatePasswordStrength('123456789').valid, false);
    assert.equal(validatePasswordStrength('a'.repeat(129) + '1').valid, false);
    assert.equal(validatePasswordStrength('Şifre2026').valid, true);
    assert.equal(validatePasswordStrength('BoteForum99').valid, true);
  });

  it('Markdown içeriğinde tehlikeli data URI (SVG/HTML) ve aşırı görsel sayısını engeller', () => {
    const svgAttack = validateMarkdownContent(
      'Merhaba ![x](data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=)',
      5000,
      4,
      'Konu'
    );
    assert.equal(svgAttack.valid, false);

    const htmlAttack = validateMarkdownContent(
      '[tikla](data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=)',
      5000,
      4,
      'Konu'
    );
    assert.equal(htmlAttack.valid, false);

    const safePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const okContent = validateMarkdownContent(
      `Ekran görüntüsü:\n![ok](${safePng})`,
      5000,
      2,
      'Yorum'
    );
    assert.equal(okContent.valid, true);

    const tooManyImages = validateMarkdownContent(
      `![1](${safePng}) ![2](${safePng}) ![3](${safePng})`,
      5000,
      2,
      'Yorum'
    );
    assert.equal(tooManyImages.valid, false);
  });

  it('5 hatalı girişte hesabı kilitler ve temizlenince kilidi açar', () => {
    const key = `test_login_lock_${Date.now()}`;
    clearLoginAttempts(key);
    assert.equal(checkLoginRateLimit(key).allowed, true);

    for (let i = 1; i <= 4; i++) {
      const res = recordFailedLogin(key);
      assert.equal(res.locked, false);
      assert.equal(res.remainingAttempts, 5 - i);
    }

    const fifth = recordFailedLogin(key);
    assert.equal(fifth.locked, true);
    assert.equal(checkLoginRateLimit(key).allowed, false);

    clearLoginAttempts(key);
    assert.equal(checkLoginRateLimit(key).allowed, true);
  });

  it('genel hız sınırı, aksiyon bekleme süresi, prefetch ve tekil görüntülenmeyi yönetir', () => {
    const rlKey = `test_rl_${Date.now()}`;
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(rlKey, 2, 60_000).allowed, false);

    const uid = `test_cd_${Date.now()}`;
    assert.equal(checkActionCooldown(uid, 'post', 5000).allowed, true);
    assert.equal(checkActionCooldown(uid, 'post', 5000).allowed, false);

    const prefetchHeaders = new Headers({ 'next-router-prefetch': '1' });
    assert.equal(isPrefetchRequest(prefetchHeaders), true);
    assert.equal(isPrefetchRequest(new Headers()), false);

    const viewKey = `test_view_${Date.now()}`;
    assert.equal(shouldCountView(viewKey, 60_000), true);
    assert.equal(shouldCountView(viewKey, 60_000), false);

    const proxyHeaders = new Headers({
      'x-forwarded-for': '1.2.3.4, 198.51.100.42',
    });
    assert.equal(getClientIpFromHeaders(proxyHeaders), '198.51.100.42');

    const vercelHeaders = new Headers({
      'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1',
      'x-forwarded-for': '1.2.3.4',
    });
    assert.equal(getClientIpFromHeaders(vercelHeaders), '203.0.113.9');
  });
});

describe('Kimlik & Google OAuth Pre-ATO Yardımcıları (authHelpers.ts)', () => {
  it('OAUTH_UNSET, VERIFIED_PWD ve doğrulanmamış yerel şifre durumlarını doğru ayrıştırır', () => {
    const sampleHash = '$2b$10$abcdefghijklmnopqrstuv1234567890ABCDEFGHIJKLMNOPQRSTUV';

    const unset = parseStoredPassword(`${OAUTH_UNSET_PREFIX}${sampleHash}`);
    assert.equal(unset.isOAuthUnset, true);
    assert.equal(unset.isEmailVerified, true);
    assert.equal(unset.bcryptHash, sampleHash);

    const verified = parseStoredPassword(`${VERIFIED_PWD_PREFIX}${sampleHash}`);
    assert.equal(verified.isOAuthUnset, false);
    assert.equal(verified.isEmailVerified, true);
    assert.equal(verified.bcryptHash, sampleHash);

    const unverified = parseStoredPassword(sampleHash);
    assert.equal(unverified.isOAuthUnset, false);
    assert.equal(unverified.isEmailVerified, false);
    assert.equal(unverified.bcryptHash, sampleHash);

    assert.equal(getPasswordVersion(sampleHash), sampleHash.slice(-10));
    assert.equal(
      getPasswordVersion(`${VERIFIED_PWD_PREFIX}${sampleHash}`),
      sampleHash.slice(-10)
    );
  });

  it('açık yönlendirme (Open Redirect) girişimlerini engeller', () => {
    assert.equal(sanitizeNextPath('//evil.com'), '/');
    assert.equal(sanitizeNextPath('/\\evil.com'), '/');
    assert.equal(sanitizeNextPath('https://evil.com'), '/');
    assert.equal(sanitizeNextPath('/api/admin/users'), '/');
    assert.equal(sanitizeNextPath('/giris?sonraki=/'), '/');
    assert.equal(sanitizeNextPath('/konu/nextjs-15-rehberi'), '/konu/nextjs-15-rehberi');
    assert.equal(sanitizeNextPath('/admin?sekme=raporlar'), '/admin?sekme=raporlar');
  });

  it('ayrılmış sistem ve rota kullanıcı adlarını engeller', () => {
    assert.equal(isReservedUsername('admin'), true);
    assert.equal(isReservedUsername('UYELER'), true);
    assert.equal(isReservedUsername('haberler'), true);
    assert.equal(isReservedUsername('api'), true);
    assert.equal(isReservedUsername('ahmet_bote'), false);
  });
});
