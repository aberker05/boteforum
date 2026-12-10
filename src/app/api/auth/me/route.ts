import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import {
  getCurrentUser,
  verifyToken,
  signToken,
  getPasswordVersion,
  COOKIE_NAME,
} from '@/lib/auth';
import { verifyRequestOrigin } from '@/lib/security';

export async function GET() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(COOKIE_NAME)?.value;
  const user = await getCurrentUser();

  const response = NextResponse.json({ user });

  if (!user && rawToken) {
    // Yasaklanmış, silinmiş veya şifresi başka cihazda değiştirilmiş geçersiz oturum çerezini temizle
    response.cookies.set(COOKIE_NAME, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      sameSite: 'lax',
      maxAge: 0,
    });
    return response;
  }

  if (user && rawToken) {
    const payload = await verifyToken(rawToken);
    if (
      payload &&
      (payload.role !== user.role || payload.username !== user.username)
    ) {
      const dbAccount = await prisma.user.findUnique({
        where: { id: user.id },
        select: { password: true },
      });
      const refreshedToken = await signToken({
        userId: user.id,
        username: user.username,
        role: user.role,
        pwdVer: dbAccount ? getPasswordVersion(dbAccount.password) : payload.pwdVer,
      });
      response.cookies.set(COOKIE_NAME, refreshedToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  }

  return response;
}

// Kullanıcının aktif oturum tercihini (Kalıcı 30 Gün vs Sekme Kapanınca Sonlanan Oturum) günceller
export async function PATCH(request: Request) {
  if (!verifyRequestOrigin(request)) {
    return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Oturum bulunamadı.' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const rememberMe = Boolean(body?.rememberMe);

  const dbAccount = await prisma.user.findUnique({
    where: { id: user.id },
    select: { password: true },
  });

  const token = await signToken({
    userId: user.id,
    username: user.username,
    role: user.role,
    pwdVer: dbAccount ? getPasswordVersion(dbAccount.password) : undefined,
  });

  const response = NextResponse.json({
    success: true,
    rememberMe,
  });

  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    sameSite: 'lax',
    ...(rememberMe ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });

  return response;
}
