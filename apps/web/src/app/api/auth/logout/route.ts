import { type NextRequest, NextResponse } from 'next/server';
import {
  getSessionCookieOptions,
  isSameOriginRequest,
  isSecureRequest,
  SESSION_COOKIE_NAME,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'DASHBOARD_ORIGIN_MISMATCH',
          message: 'Cross-origin sign-out is not allowed',
        },
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const response = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    ...getSessionCookieOptions(isSecureRequest(request.headers, request.url)),
    maxAge: 0,
  });
  return response;
}
