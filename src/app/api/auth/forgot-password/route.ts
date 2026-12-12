import { NextResponse } from 'next/server';
import { randomInt, createHash, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma, enablePostgresRls } from '@/lib/prisma';
import { invalidateUserCache, VERIFIED_PWD_PREFIX } from '@/lib/auth';
import { getSiteSettings } from '@/lib/siteSettings';
import { isEmailConfigured, sendPasswordResetEmail } from '@/lib/email';
import {
  getClientIp,
  validatePasswordStrength,
  verifyRequestOrigin,
} from '@/lib/security';
import {
  checkDistributedRateLimit,
  checkDistributedLoginLock,
  recordDistributedFailedLogin,
  clearDistributedLoginAttempts,
} from '@/lib/distributedRateLimit';

function hashResetCode(code: string): string {
  return createHash('sha256').update(code.trim()).digest('hex');
}

function isMatchingResetHash(storedHex: string, incomingHex: string): boolean {
  try {
    const a = Buffer.from(storedHex, 'hex');
    const b = Buffer.from(incomingHex, 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

const globalForPasswordReset = globalThis as unknown as {
  passwordResetSchemaReady?: boolean;
};

async function ensurePasswordResetTable() {
  if (globalForPasswordReset.passwordResetSchemaReady) return;

  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS "PasswordReset" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "code" TEXT NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "expiresAt" TEXT NOT NULL,
      "createdAt" TEXT NOT NULL
    )
  `;

  await prisma.$executeRaw`
    ALTER TABLE "PasswordReset" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0
  `.catch(() => {});

  await enablePostgresRls('PasswordReset');
  globalForPasswordReset.passwordResetSchemaReady = true;
}

// 1. Adım: Kullanıcı adı + E-posta doğrulaması ve 6 haneli sıfırlama kodunun gerçek e-postaya gönderimi
export async function POST(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const ip = getClientIp(request);
    const rate = await checkDistributedRateLimit(
      `forgot_post:${ip}`,
      5,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Çok fazla sıfırlama talebi gönderdiniz. Lütfen ${rate.retryAfterSeconds} saniye sonra tekrar deneyin.`,
        },
        { status: 429 }
      );
    }

    if (!isEmailConfigured()) {
      return NextResponse.json(
        {
          error:
            'Güvenlik politikası gereği şifre sıfırlama kodları yalnızca doğrulanmış e-posta adresine gönderilir. E-posta sunucusu (SMTP_USER & SMTP_PASS) henüz yapılandırılmamıştır.',
        },
        { status: 503 }
      );
    }

    await ensurePasswordResetTable();

    const body = await request.json();
    const { username, email } = body;

    if (!username || !email) {
      return NextResponse.json(
        { error: 'Lütfen kullanıcı adınızı ve kayıtlı e-posta adresinizi girin.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        username: String(username).trim().toLowerCase(),
        email: String(email).trim().toLowerCase(),
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Bu kullanıcı adı ve e-posta adresiyle eşleşen bir hesap bulunamadı.' },
        { status: 404 }
      );
    }

    if (user.role === 'BANNED') {
      return NextResponse.json(
        { error: 'Askıya alınmış hesaplar için şifre sıfırlama işlemi yapılamaz.' },
        { status: 403 }
      );
    }

    // Kriptografik olarak güvenli 6 haneli doğrulama kodu üret ve SHA-256 ile özetleyerek kaydet
    const rawCode = String(randomInt(100000, 1000000));
    const hashedCode = hashResetCode(rawCode);
    const id = `rst_${Date.now()}_${randomInt(1000, 9999)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString(); // 15 dakika geçerli

    await prisma.$executeRaw`
      DELETE FROM "PasswordReset" WHERE "userId" = ${user.id}
    `;

    const nowIso = now.toISOString();
    await prisma.$executeRaw`
      INSERT INTO "PasswordReset" ("id", "userId", "email", "code", "attempts", "expiresAt", "createdAt")
      VALUES (${id}, ${user.id}, ${user.email}, ${hashedCode}, 0, ${expiresAt}, ${nowIso})
    `;

    const settings = await getSiteSettings();
    const siteName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      displayName: user.displayName,
      username: user.username,
      code: rawCode,
      siteName,
    });

    if (!mailResult.sent) {
      await prisma.$executeRaw`
        DELETE FROM "PasswordReset" WHERE "id" = ${id}
      `;
      return NextResponse.json(
        {
          error:
            'Doğrulama e-postası gönderilirken bir hata oluştu. Lütfen daha sonra tekrar deneyin.',
        },
        { status: 500 }
      );
    }

    // Güvenlik: Kod asla API yanıtında dönmez, yalnızca kullanıcının e-posta kutusuna gider!
    return NextResponse.json({
      success: true,
      deliveryMethod: 'email',
      message: '6 haneli doğrulama kodu kayıtlı e-posta adresinize gönderildi.',
    });
  } catch (error) {
    console.error('Forgot password POST error:', error);
    return NextResponse.json(
      { error: 'İşlem sırasında bir hata oluştu.' },
      { status: 500 }
    );
  }
}

// 2. Adım: Sıfırlama kodunu doğrula ve yeni şifreyi kaydet
export async function PATCH(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const ip = getClientIp(request);
    const ipRate = await checkDistributedRateLimit(
      `forgot_patch:${ip}`,
      10,
      15 * 60 * 1000
    );
    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          error: `Çok fazla deneme yapıldı. Lütfen ${ipRate.retryAfterSeconds} saniye bekleyin.`,
        },
        { status: 429 }
      );
    }

    await ensurePasswordResetTable();

    const body = await request.json();
    const { email, code, newPassword } = body;

    if (!email || !code || !newPassword) {
      return NextResponse.json(
        { error: 'E-posta, doğrulama kodu ve yeni şifre alanları zorunludur.' },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const attemptKey = `reset_verify:${cleanEmail}`;

    // 6 haneli kodun kaba kuvvetle (Brute-Force) tahmin edilmesini engelle (5 hatalı denemede kod imha edilir)
    const rateCheck = await checkDistributedLoginLock(attemptKey);
    if (!rateCheck.allowed) {
      await prisma.$executeRaw`
        DELETE FROM "PasswordReset" WHERE "email" = ${cleanEmail}
      `;
      return NextResponse.json(
        {
          error:
            'Çok fazla hatalı kod denemesi yapıldı. Güvenliğiniz için mevcut kod iptal edildi, lütfen yeni kod talep edin.',
        },
        { status: 429 }
      );
    }

    const pwCheck = validatePasswordStrength(String(newPassword));
    if (!pwCheck.valid) {
      return NextResponse.json(
        { error: pwCheck.error },
        { status: 400 }
      );
    }

    const cleanCode = String(code).trim();
    const hashedIncoming = hashResetCode(cleanCode);

    const rows = await prisma.$queryRaw<
      {
        id: string;
        userId: string;
        code: string;
        attempts?: number | bigint;
        expiresAt: string;
      }[]
    >`
      SELECT "id", "userId", "code", "attempts", "expiresAt" FROM "PasswordReset"
      WHERE "email" = ${cleanEmail}
      ORDER BY "createdAt" DESC
      LIMIT 1
    `;

    const resetRecord = rows[0];
    if (!resetRecord) {
      const fail = await recordDistributedFailedLogin(attemptKey);
      return NextResponse.json(
        {
          error: fail.locked
            ? '5 hatalı deneme nedeniyle sıfırlama işlemi geçici olarak kilitlendi.'
            : `Geçersiz veya süresi dolmuş doğrulama kodu. (Kalan deneme hakkı: ${fail.remainingAttempts})`,
        },
        { status: 400 }
      );
    }

    if (new Date(resetRecord.expiresAt).getTime() < Date.now()) {
      await prisma.$executeRaw`
        DELETE FROM "PasswordReset" WHERE "id" = ${resetRecord.id}
      `;
      return NextResponse.json(
        { error: 'Doğrulama kodunun süresi dolmuş. Lütfen yeni kod talep edin.' },
        { status: 400 }
      );
    }

    const currentDbAttempts = Number(resetRecord.attempts || 0);
    if (currentDbAttempts >= 5) {
      await prisma.$executeRaw`
        DELETE FROM "PasswordReset" WHERE "email" = ${cleanEmail}
      `;
      return NextResponse.json(
        {
          error:
            '5 hatalı deneme nedeniyle sıfırlama kodunuz güvenlik amacıyla iptal edildi. Lütfen yeni kod talep edin.',
        },
        { status: 429 }
      );
    }

    if (!isMatchingResetHash(resetRecord.code, hashedIncoming)) {
      const nextDbAttempts = currentDbAttempts + 1;
      const fail = await recordDistributedFailedLogin(attemptKey);
      const shouldDestroy = nextDbAttempts >= 5 || fail.locked;

      if (shouldDestroy) {
        await prisma.$executeRaw`
          DELETE FROM "PasswordReset" WHERE "email" = ${cleanEmail}
        `;
      } else {
        await prisma.$executeRaw`
          UPDATE "PasswordReset" SET "attempts" = ${nextDbAttempts} WHERE "id" = ${resetRecord.id}
        `;
      }

      const remaining = Math.min(Math.max(0, 5 - nextDbAttempts), fail.remainingAttempts);
      return NextResponse.json(
        {
          error: shouldDestroy
            ? '5 hatalı deneme nedeniyle sıfırlama kodunuz güvenlik amacıyla iptal edildi.'
            : `Geçersiz doğrulama kodu. (Kalan deneme hakkı: ${remaining})`,
        },
        { status: 400 }
      );
    }

    await clearDistributedLoginAttempts(attemptKey);

    const hashedPassword = await bcrypt.hash(String(newPassword), 10);

    await prisma.user.update({
      where: { id: resetRecord.userId },
      data: { password: `${VERIFIED_PWD_PREFIX}${hashedPassword}` },
    });
    invalidateUserCache(resetRecord.userId);

    await prisma.$executeRaw`
      DELETE FROM "PasswordReset" WHERE "userId" = ${resetRecord.userId}
    `;

    return NextResponse.json({
      success: true,
      message: 'Şifreniz başarıyla sıfırlandı.',
    });
  } catch (error) {
    console.error('Forgot password PATCH error:', error);
    return NextResponse.json(
      { error: 'Şifre güncellenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
