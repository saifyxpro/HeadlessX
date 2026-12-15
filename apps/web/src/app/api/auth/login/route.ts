import { type NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  getDashboardAuthState,
  getSessionCookieOptions,
  isSameOriginRequest,
  isSecureRequest,
  SESSION_COOKIE_NAME,
  verifyDashboardPassword,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const RATE_LIMIT_MAX_TRACKED = 10_000;
const MAX_PASSWORD_LENGTH = 1024;

type AttemptBucket = { count: number; resetAt: number };

const globalForLoginLimiter = globalThis as typeof globalThis & {
  __headlessxLoginAttempts?: Map<string, AttemptBucket>;
};

const loginAttempts: Map<string, AttemptBucket> =
  globalForLoginLimiter.__headlessxLoginAttempts ?? new Map();
globalForLoginLimiter.__headlessxLoginAttempts = loginAttempts;

function errorResponse(status: number, code: string, message: string, headers?: HeadersInit) {
  return NextResponse.json(
    { success: false, error: { code, message } },
    { status, headers: { 'Cache-Control': 'no-store', ...headers } },
  );
}

function getClientKey(request: NextRequest): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const hops = forwardedFor
      .split(',')
      .map((hop) => hop.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1];
    }
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function pruneAttempts(now: number) {
  for (const [key, bucket] of loginAttempts) {
    if (bucket.resetAt <= now) {
      loginAttempts.delete(key);
    }
  }
}

function consumeAttempt(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  if (loginAttempts.size >= RATE_LIMIT_MAX_TRACKED) {
    pruneAttempts(now);
  }

  const bucket = loginAttempts.get(key);
  if (!bucket || bucket.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (bucket.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return errorResponse(403, 'DASHBOARD_ORIGIN_MISMATCH', 'Cross-origin sign-in is not allowed');
  }

  const authState = getDashboardAuthState();
  if (authState !== 'ready') {
    return errorResponse(
      503,
      'DASHBOARD_PASSWORD_NOT_CONFIGURED',
      authState === 'secret-missing'
        ? 'Dashboard session secret is not configured. Set DASHBOARD_SESSION_SECRET.'
        : 'Dashboard password is not set. Run `headlessx dashboard set-password` or `headlessx init`.',
    );
  }

  const clientKey = getClientKey(request);
  const attempt = consumeAttempt(clientKey);
  if (!attempt.allowed) {
    return errorResponse(
      429,
      'DASHBOARD_LOGIN_RATE_LIMITED',
      'Too many sign-in attempts. Try again later.',
      { 'Retry-After': String(attempt.retryAfterSeconds) },
    );
  }

  let password: unknown;
  try {
    const body = await request.json();
    password = body?.password;
  } catch {
    password = undefined;
  }

  if (
    typeof password !== 'string' ||
    password.length === 0 ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return errorResponse(400, 'DASHBOARD_PASSWORD_REQUIRED', 'Enter the dashboard password');
  }

  if (!(await verifyDashboardPassword(password))) {
    return errorResponse(401, 'DASHBOARD_INVALID_PASSWORD', 'Incorrect password');
  }

  const token = createSessionToken();
  if (!token) {
    return errorResponse(
      503,
      'DASHBOARD_PASSWORD_NOT_CONFIGURED',
      'Dashboard sign-in is not configured',
    );
  }

  loginAttempts.delete(clientKey);

  const response = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    token,
    getSessionCookieOptions(isSecureRequest(request.headers, request.url)),
  );
  return response;
}
