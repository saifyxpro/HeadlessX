import { type NextRequest, NextResponse } from 'next/server';
import {
  type DashboardAuthState,
  getDashboardAuthState,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '@/lib/session';

const AUTH_REQUIRED_HEADER = 'x-headlessx-auth';

function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/api/auth' ||
    pathname.startsWith('/api/auth/')
  );
}

function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function apiAuthError(state: DashboardAuthState | 'unauthenticated') {
  if (state === 'unauthenticated') {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'DASHBOARD_AUTH_REQUIRED', message: 'Sign in to the HeadlessX dashboard' },
      },
      { status: 401, headers: { [AUTH_REQUIRED_HEADER]: 'required', 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'DASHBOARD_PASSWORD_NOT_CONFIGURED',
        message:
          state === 'secret-missing'
            ? 'Dashboard session secret is not configured. Set DASHBOARD_SESSION_SECRET.'
            : 'Dashboard password is not set. Run `headlessx dashboard set-password` or `headlessx init`.',
      },
    },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  );
}

function redirectToLogin(request: NextRequest) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';

  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (next !== '/') {
    loginUrl.searchParams.set('next', next);
  }

  return NextResponse.redirect(loginUrl);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const authState = getDashboardAuthState();
  if (authState !== 'ready') {
    return isApiPath(pathname) ? apiAuthError(authState) : redirectToLogin(request);
  }

  if (verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value)) {
    return NextResponse.next();
  }

  return isApiPath(pathname) ? apiAuthError('unauthenticated') : redirectToLogin(request);
}

export const config = {
  matcher: [
    '/api/:path*',
    '/((?!api/|_next/|favicon\\.ico$|favicon\\.svg$|logo\\.svg$|icons/|[^/]+\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
