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

    if ((isAdminPage || isAdminApi) && payload.role !== 'ADMIN') {
      if (isAdminApi) {
        return NextResponse.json(
          { error: 'Yönetici yetkisi gereklidir.' },
          { status: 403 }
        );
      }
      return NextResponse.redirect(new URL('/', request.url));
    }

    return NextResponse.next();
  } catch {
    if (isAdminApi) {
      return NextResponse.json({ error: 'Geçersiz oturum.' }, { status: 401 });
    }
    const loginUrl = new URL('/giris', request.url);
    loginUrl.searchParams.set('sonraki', targetAfterLogin);
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/yeni-konu/:path*'],
};

