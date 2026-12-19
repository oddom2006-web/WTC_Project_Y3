import { NextRequest, NextResponse } from 'next/server';

const HOME: Record<string, string> = {
  admin: '/admin', driver: '/driver', employee: '/employee', customer: '/customer',
};
const AREAS = Object.values(HOME);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const area = AREAS.find(a => pathname === a || pathname.startsWith(a + '/'));
  if (!area) return NextResponse.next();

  const role = request.cookies.get('dom_role')?.value ?? '';

  const to = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = '';
    return NextResponse.redirect(url);
  };

  if (!HOME[role])       return to('/auth');      // not signed in (or a cookie we do not recognise)
  if (HOME[role] !== area) return to(HOME[role]); // somebody else's area → send them home
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/customer/:path*', '/driver/:path*', '/employee/:path*'],
};
