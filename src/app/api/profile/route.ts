import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import {
  getCurrentUser,
  invalidateUserCache,
  signToken,
  getPasswordVersion,
  COOKIE_NAME,
} from '@/lib/auth';
import { invalidateHomeCache } from '@/lib/homeCache';
import { checkContentModeration } from '@/lib/moderation';
import {
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
  checkRateLimit,
  getClientIp,
  validateContentLength,
  validatePasswordStrength,
  verifyRequestOrigin,
} from '@/lib/security';
const SAFE_AVATAR_DATA_IMAGE_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i;
const TRUSTED_AVATAR_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'avatars.githubusercontent.com',
]);

function isSafeAvatarImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 150000) return false;
  if (SAFE_AVATAR_DATA_IMAGE_REGEX.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      TRUSTED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function isValidAvatarPayload(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 150000) return false;
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return true;
  if (trimmed.includes('|')) {
    const [color, ...rest] = trimmed.split('|');
    const imgUrl = rest.join('|').trim();
    return /^#[0-9a-fA-F]{6}$/.test(color) && isSafeAvatarImageUrl(imgUrl);
  }
  return isSafeAvatarImageUrl(trimmed);
}

export async function PATCH(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 401 });
    }

    const body = await request.json();
    const {
      displayName,
      bio,
      avatarColor,
      email,
      currentPassword,
      newPassword,
    } = body;

    if (displayName !== undefined) {
      const nameLen = validateContentLength(String(displayName), 40, 'Görünen ad');
      if (!nameLen.valid) {
        return NextResponse.json({ error: nameLen.error }, { status: 400 });
      }
      const modName = checkContentModeration(String(displayName));
      if (!modName.isClean) {
        return NextResponse.json({ error: modName.reason }, { status: 400 });
      }
    }

    if (bio !== undefined && String(bio).trim().length > 0) {
      const bioLen = validateContentLength(String(bio), 300, 'Biyografi');
      if (!bioLen.valid) {
        return NextResponse.json({ error: bioLen.error }, { status: 400 });
      }
      const modBio = checkContentModeration(String(bio));
      if (!modBio.isClean) {
        return NextResponse.json({ error: modBio.reason }, { status: 400 });
      }
    }

    if (avatarColor && !isValidAvatarPayload(String(avatarColor))) {
      return NextResponse.json(
        { error: 'Geçersiz profil fotoğrafı veya renk formatı.' },
        { status: 400 }
      );
    }

    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
    });

    if (!fullUser) {
      return NextResponse.json({ error: 'Kullanıcı bulunamadı.' }, { status: 404 });
    }

    // Şifre güncelleme isteği varsa doğrula (Brute-Force korumalı)
    let hashedNewPassword: string | undefined;
    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: 'Şifre değiştirmek için mevcut şifrenizi girmelisiniz.' },
          { status: 400 }
        );
      }

      const ip = getClientIp(request);
      const ipRate = checkRateLimit(`profile_pw_ip:${ip}`, 15, 10 * 60 * 1000);
      if (!ipRate.allowed) {
        return NextResponse.json(
          {
            error: `Çok fazla şifre doğrulama denemesi yapıldı. Lütfen ${ipRate.retryAfterSeconds} saniye bekleyin.`,
          },
          { status: 429 }
        );
      }

      const pwAttemptKey = `profile_pw:${user.id}`;
      const pwRateCheck = checkLoginRateLimit(pwAttemptKey);
      if (!pwRateCheck.allowed) {
        const minutes = Math.ceil((pwRateCheck.retryAfterSeconds || 60) / 60);
        return NextResponse.json(
          {
            error: `Çok fazla hatalı mevcut şifre denemesi nedeniyle şifre değiştirme işlemi ${minutes} dakika geçici olarak kilitlendi.`,
          },
          { status: 429 }
        );
      }

      const validPassword = await bcrypt.compare(
        String(currentPassword),
        fullUser.password
      );
      if (!validPassword) {
        const fail = recordFailedLogin(pwAttemptKey);
        return NextResponse.json(
          {
            error: fail.locked
              ? '5 hatalı deneme sonucu şifre değiştirme işlemi 15 dakika kilitlendi.'
              : `Mevcut şifreniz hatalı. (Kalan deneme hakkı: ${fail.remainingAttempts})`,
          },
          { status: 400 }
        );
      }

      clearLoginAttempts(pwAttemptKey);

      const pwCheck = validatePasswordStrength(String(newPassword));
      if (!pwCheck.valid) {
        return NextResponse.json(
          { error: pwCheck.error },
          { status: 400 }
        );
      }

      hashedNewPassword = await bcrypt.hash(String(newPassword), 10);
    }

    // E-posta güncelleme isteği varsa format ve benzersizlik kontrolü yap
    let cleanEmail = fullUser.email;
    if (email && email.trim().toLowerCase() !== fullUser.email) {
      cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return NextResponse.json(
          { error: 'Lütfen geçerli bir e-posta adresi girin.' },
          { status: 400 }
        );
      }
      const emailExists = await prisma.user.findUnique({
        where: { email: cleanEmail },
      });
      if (emailExists) {
        return NextResponse.json(
          { error: 'Bu e-posta adresi başka bir hesap tarafından kullanılıyor.' },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        displayName: displayName ? displayName.trim() : user.displayName,
        bio: bio !== undefined ? bio.trim() : user.bio,
        avatarColor: avatarColor || user.avatarColor,
        email: cleanEmail,
        ...(hashedNewPassword ? { password: hashedNewPassword } : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        bio: true,
        avatarColor: true,
        role: true,
        reputation: true,
      },
    });

    invalidateUserCache(user.id);
    invalidateHomeCache();

    const response = NextResponse.json({ user: updated });
    if (hashedNewPassword) {
      // Şifre değiştirildiğinde mevcut cihazın oturumunu yeni parola sürümüyle yenile; diğer cihazlardaki eski çerezler geçersiz olur
      const freshToken = await signToken({
        userId: updated.id,
        username: updated.username,
        role: updated.role,
        pwdVer: getPasswordVersion(hashedNewPassword),
      });
      response.cookies.set(COOKIE_NAME, freshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch (error) {
    console.error('Profile update error:', error);
    return NextResponse.json(
      { error: 'Profil güncellenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
