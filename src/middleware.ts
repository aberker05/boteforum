import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { getJwtSecretKey } from '@/lib/jwtSecret';

const COOKIE_NAME = 'novaforum_session';
const JWT_SECRET = getJwtSecretKey();

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith('/admin');
  const isAdminApi = pathname.startsWith('/api/admin');
  const isNewThreadPage = pathname.startsWith('/yeni-konu');

  if (!isAdminPage && !isAdminApi && !isNewThreadPage) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const targetAfterLogin = `${pathname}${request.nextUrl.search}`;

  if (!token) {
    if (isAdminApi) {
      return NextResponse.json({ error: 'Yetkisiz erişim.' }, { status: 401 });
    }
    const loginUrl = new URL('/giris', request.url);
    loginUrl.searchParams.set('sonraki', targetAfterLogin);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);

    if (!payload?.userId) {
      throw new Error('Invalid session payload');
    }

    if (payload.role === 'BANNED') {
      if (isAdminApi) {
        return NextResponse.json(
          { error: 'Hesabınız askıya alınmıştır.' },
          { status: 403 }
        );
      }
      const bannedUrl = new URL('/giris', request.url);
      bannedUrl.searchParams.set('error', 'hesap_askiya_alindi');
      const res = NextResponse.redirect(bannedUrl);
      res.cookies.delete(COOKIE_NAME);
      return res;
    }

    // Not: /admin sayfası (ADMIN + MODERATOR) ve /api/admin/* uç noktaları (yalnızca ADMIN)
    // kendi sunucu katmanlarında getCurrentUser() ile anlık veritabanı rolünü ve pwdVer değerini doğrular.
    // Böylece oturumu açıkken MODERATOR/ADMIN yetkisi verilen üyeler çıkış yapmadan panele erişebilir.
    return NextResponse.next();
  } catch {
    if (isAdminApi) {
      return NextResponse.json({ error: 'Geçersiz oturum.' }, { status: 401 });
    }
    const loginUrl = new URL('/giris', request.url);
    loginUrl.searchParams.set('sonraki', targetAfterLogin);
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete(COOKIE_NAME);
    return res;
  }
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/yeni-konu/:path*'],
};
