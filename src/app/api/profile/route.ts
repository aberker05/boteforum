import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import {
  getCurrentUser,
  invalidateUserCache,
  signToken,
  getPasswordVersion,
  isReservedUsername,
  parseStoredPassword,
  COOKIE_NAME,
  VERIFIED_PWD_PREFIX,
} from '@/lib/auth';
import { invalidateHomeCache } from '@/lib/homeCache';
import { invalidateTechNewsCache } from '@/lib/techNews';
import { ensureNotificationTable } from '@/lib/notifications';
import { checkContentModeration } from '@/lib/moderation';
import { isTrustedSupabaseStorageUrl } from '@/lib/storage';
import {
  checkActionCooldown,
  getClientIp,
  validateContentLength,
  validatePasswordStrength,
  verifyRequestOrigin,
} from '@/lib/security';
import {
  checkDistributedRateLimit,
  checkDistributedLoginLock,
  recordDistributedFailedLogin,
  clearDistributedLoginAttempts,
} from '@/lib/distributedRateLimit';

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
  if (isTrustedSupabaseStorageUrl(trimmed)) return true;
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
      return NextResponse.json(
        { error: 'Geçersiz istek kaynağı.' },
        { status: 403 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 401 });
    }

    const body = await request.json();
    const {
      username,
      displayName,
      bio,
      avatarColor,
      email,
      currentPassword,
      newPassword,
    } = body;

    if (displayName !== undefined) {
      const nameLen = validateContentLength(
        String(displayName),
        40,
        'Görünen ad'
      );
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
      return NextResponse.json(
        { error: 'Kullanıcı bulunamadı.' },
        { status: 404 }
      );
    }

    // Kullanıcı adı (@username) güncelleme isteği varsa doğrula
    let cleanUsername = fullUser.username;
    let usernameChanged = false;
    if (
      typeof username === 'string' &&
      username.trim().toLowerCase() !== fullUser.username
    ) {
      const candidate = username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '');
      if (candidate !== username.trim().toLowerCase()) {
        return NextResponse.json(
          {
            error:
              'Kullanıcı adı yalnızca küçük İngilizce harf, rakam ve alt çizgi (_) içerebilir.',
          },
          { status: 400 }
        );
      }
      if (candidate.length < 3 || candidate.length > 24) {
        return NextResponse.json(
          { error: 'Kullanıcı adı 3 ile 24 karakter arasında olmalıdır.' },
          { status: 400 }
        );
      }
      if (fullUser.role !== 'ADMIN' && isReservedUsername(candidate)) {
        return NextResponse.json(
          { error: 'Bu kullanıcı adı sistem tarafından ayrılmıştır.' },
          { status: 400 }
        );
      }
      const modUser = checkContentModeration(candidate);
      if (!modUser.isClean) {
        return NextResponse.json(
          { error: 'Kullanıcı adı uygunsuz ifadeler içeremez.' },
          { status: 400 }
        );
      }
      const cd = checkActionCooldown(user.id, 'username_change', 30_000);
      if (!cd.allowed) {
        return NextResponse.json(
          {
            error: `Kullanıcı adını tekrar değiştirmeden önce lütfen ${cd.waitSeconds} saniye bekleyin.`,
          },
          { status: 429 }
        );
      }
      const existingUsername = await prisma.user.findUnique({
        where: { username: candidate },
        select: { id: true },
      });
      if (existingUsername && existingUsername.id !== user.id) {
        return NextResponse.json(
          { error: 'Bu kullanıcı adı başka bir üye tarafından kullanılıyor.' },
          { status: 409 }
        );
      }
      cleanUsername = candidate;
      usernameChanged = true;
    }

    // E-posta güncelleme isteği varsa format ve benzersizlik kontrolü yap
    let cleanEmail = fullUser.email;
    let emailChanged = false;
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
      emailChanged = true;
    }

    // Şifre güncelleme / ilk yerel şifre belirleme (Google OAuth hesapları dahil)
    const parsedPw = parseStoredPassword(fullUser.password);
    const isOAuthUnset = parsedPw.isOAuthUnset;
    let hashedNewPassword: string | undefined;
    if (newPassword) {
      const ip = getClientIp(request);
      const ipRate = await checkDistributedRateLimit(
        `profile_pw_ip:${ip}`,
        15,
        10 * 60 * 1000
      );
      if (!ipRate.allowed) {
        return NextResponse.json(
          {
            error: `Çok fazla şifre doğrulama denemesi yapıldı. Lütfen ${ipRate.retryAfterSeconds} saniye bekleyin.`,
          },
          { status: 429 }
        );
      }

      if (!isOAuthUnset) {
        if (!currentPassword) {
          return NextResponse.json(
            { error: 'Şifre değiştirmek için mevcut şifrenizi girmelisiniz.' },
            { status: 400 }
          );
        }

        const pwAttemptKey = `profile_pw:${user.id}`;
        const pwRateCheck = await checkDistributedLoginLock(pwAttemptKey);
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
          parsedPw.bcryptHash
        );
        if (!validPassword) {
          const fail = await recordDistributedFailedLogin(pwAttemptKey);
          return NextResponse.json(
            {
              error: fail.locked
                ? '5 hatalı deneme sonucu şifre değiştirme işlemi 15 dakika kilitlendi.'
                : `Mevcut şifreniz hatalı. (Kalan deneme hakkı: ${fail.remainingAttempts})`,
            },
            { status: 400 }
          );
        }

        await clearDistributedLoginAttempts(pwAttemptKey);
      }

      const pwCheck = validatePasswordStrength(String(newPassword));
      if (!pwCheck.valid) {
        return NextResponse.json({ error: pwCheck.error }, { status: 400 });
      }

      const rawBcrypt = await bcrypt.hash(String(newPassword), 10);
      hashedNewPassword =
        parsedPw.isEmailVerified && !emailChanged
          ? `${VERIFIED_PWD_PREFIX}${rawBcrypt}`
          : rawBcrypt;
    } else if (emailChanged && parsedPw.isEmailVerified && !isOAuthUnset) {
      // Kullanıcı doğrulanmamış yeni bir e-posta adresine geçtiyse yeni adres doğrulanana kadar VERIFIED_PWD işaretini kaldır
      hashedNewPassword = parsedPw.bcryptHash;
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        username: cleanUsername,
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

    if (usernameChanged) {
      await ensureNotificationTable()
        .then(() =>
          prisma.$executeRaw`
            UPDATE "Notification"
            SET "actorUsername" = ${cleanUsername}
            WHERE "actorUsername" = ${fullUser.username}
          `
        )
        .catch(() => {});
    }

    invalidateUserCache(user.id);
    invalidateHomeCache();

    const response = NextResponse.json({ user: updated, usernameChanged });
    if (hashedNewPassword || usernameChanged) {
      const effectivePassword = hashedNewPassword || fullUser.password;
      const freshToken = await signToken({
        userId: updated.id,
        username: updated.username,
        role: updated.role,
        pwdVer: getPasswordVersion(effectivePassword),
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

export async function DELETE(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json(
        { error: 'Geçersiz istek kaynağı.' },
        { status: 403 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 401 });
    }

    const ip = getClientIp(request);
    const ipRate = await checkDistributedRateLimit(
      `profile_del_ip:${ip}`,
      10,
      10 * 60 * 1000
    );
    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          error: `Çok fazla deneme yapıldı. Lütfen ${ipRate.retryAfterSeconds} saniye bekleyin.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { confirmUsername, currentPassword } = body;

    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
    });
    if (!fullUser) {
      return NextResponse.json(
        { error: 'Kullanıcı bulunamadı.' },
        { status: 404 }
      );
    }

    if (
      !confirmUsername ||
      String(confirmUsername).trim().toLowerCase() !== fullUser.username
    ) {
      return NextResponse.json(
        {
          error: `Onay için kendi kullanıcı adınızı (${fullUser.username}) doğru yazmalısınız.`,
        },
        { status: 400 }
      );
    }

    if (fullUser.role === 'ADMIN') {
      const adminCount = await prisma.user.count({
        where: { role: 'ADMIN' },
      });
      if (adminCount <= 1) {
        return NextResponse.json(
          {
            error:
              'Sistemdeki tek yönetici hesabını silemezsiniz. Önce başka bir üyeye yönetici yetkisi devredin.',
          },
          { status: 400 }
        );
      }
    }

    const parsedDelPw = parseStoredPassword(fullUser.password);
    if (!parsedDelPw.isOAuthUnset) {
      if (!currentPassword) {
        return NextResponse.json(
          {
            error:
              'Hesabınızı kalıcı olarak silmek için mevcut şifrenizi girmelisiniz.',
          },
          { status: 400 }
        );
      }

      const delAttemptKey = `profile_del_pw:${user.id}`;
      const rateCheck = await checkDistributedLoginLock(delAttemptKey);
      if (!rateCheck.allowed) {
        const minutes = Math.ceil((rateCheck.retryAfterSeconds || 60) / 60);
        return NextResponse.json(
          {
            error: `Çok fazla hatalı şifre denemesi nedeniyle işlem ${minutes} dakika kilitlendi.`,
          },
          { status: 429 }
        );
      }

      const valid = await bcrypt.compare(
        String(currentPassword),
        parsedDelPw.bcryptHash
      );
      if (!valid) {
        const fail = await recordDistributedFailedLogin(delAttemptKey);
        return NextResponse.json(
          {
            error: fail.locked
              ? '5 hatalı deneme sonucu işlem 15 dakika kilitlendi.'
              : `Mevcut şifreniz hatalı. (Kalan deneme hakkı: ${fail.remainingAttempts})`,
          },
          { status: 400 }
        );
      }
      await clearDistributedLoginAttempts(delAttemptKey);
    }

    // İlişkili tüm yan tablo verilerini ve ana kullanıcı kaydını (Cascade) kalıcı olarak sil
    await Promise.all([
      prisma.$executeRaw`DELETE FROM "TechNewsComment" WHERE "authorId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "ThreadPollVote" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "Notification" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "PasswordReset" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "SupportTicket" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "ContentReport" WHERE "reporterId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "ThreadSubscription" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
      prisma.$executeRaw`DELETE FROM "UserMute" WHERE "userId" = ${user.id}`.catch(
        () => {}
      ),
    ]);

    await prisma.user.delete({ where: { id: user.id } });

    invalidateUserCache(user.id);
    invalidateHomeCache();
    invalidateTechNewsCache();

    const response = NextResponse.json({ success: true });
    response.cookies.set(COOKIE_NAME, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      sameSite: 'lax',
      maxAge: 0,
    });
    return response;
  } catch (error) {
    console.error('Delete own profile error:', error);
    return NextResponse.json(
      { error: 'Hesap silinirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
