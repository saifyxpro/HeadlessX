import { createHmac, scrypt, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE_NAME = 'hx_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const SESSION_VERSION = 1;
const SESSION_FALLBACK_CONTEXT = 'headlessx-dashboard-session-v1';
const SCRYPT_KEY_LENGTH = 32;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const HEX_SECRET_PATTERN = /^[0-9a-fA-F]{64}$/;

export type DashboardAuthState = 'ready' | 'password-missing' | 'secret-missing';

type ParsedPasswordHash = {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
};

type SessionPayload = {
  iat: number;
  exp: number;
  v: number;
};

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function getPasswordHash(): string | null {
  return readEnv('DASHBOARD_PASSWORD_HASH');
}

function decodeBase64Url(value: string): Buffer | null {
  if (!BASE64URL_PATTERN.test(value)) {
    return null;
  }
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length > 0 ? decoded : null;
}

function parseBoundedInt(value: string, min: number, max: number): number | null {
  if (!/^\d{1,9}$/.test(value)) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return parsed >= min && parsed <= max ? parsed : null;
}

function parsePasswordHash(encoded: string): ParsedPasswordHash | null {
  const parts = encoded.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return null;
  }

  const N = parseBoundedInt(parts[1], 2, 1 << 20);
  const r = parseBoundedInt(parts[2], 1, 32);
  const p = parseBoundedInt(parts[3], 1, 16);
  if (N === null || r === null || p === null || (N & (N - 1)) !== 0) {
    return null;
  }

  const salt = decodeBase64Url(parts[4]);
  const hash = decodeBase64Url(parts[5]);
  if (!salt || !hash || hash.length !== SCRYPT_KEY_LENGTH) {
    return null;
  }

  return { N, r, p, salt, hash };
}

function deriveScrypt(password: string, parsed: ParsedPasswordHash): Promise<Buffer> {
  const maxmem = 128 * parsed.N * parsed.r * parsed.p + 32 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      parsed.salt,
      SCRYPT_KEY_LENGTH,
      { N: parsed.N, r: parsed.r, p: parsed.p, maxmem },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

function getSessionSecret(): Buffer | null {
  const configured = readEnv('DASHBOARD_SESSION_SECRET');
  if (configured && HEX_SECRET_PATTERN.test(configured)) {
    return Buffer.from(configured, 'hex');
  }

  const internalApiKey = readEnv('DASHBOARD_INTERNAL_API_KEY');
  if (!internalApiKey) {
    return null;
  }

  return createHmac('sha256', internalApiKey).update(SESSION_FALLBACK_CONTEXT).digest();
}

function getSigningKey(): Buffer | null {
  const passwordHash = getPasswordHash();
  const sessionSecret = getSessionSecret();
  if (!passwordHash || !sessionSecret) {
    return null;
  }
  return createHmac('sha256', sessionSecret).update(passwordHash).digest();
}

function sign(value: string, key: Buffer): string {
  return createHmac('sha256', key).update(value).digest('base64url');
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

export function getDashboardAuthState(): DashboardAuthState {
  const passwordHash = getPasswordHash();
  if (!passwordHash || !parsePasswordHash(passwordHash)) {
    return 'password-missing';
  }
  return getSessionSecret() ? 'ready' : 'secret-missing';
}

export async function verifyDashboardPassword(password: string): Promise<boolean> {
  const encoded = getPasswordHash();
  if (!encoded || typeof password !== 'string' || password.length === 0) {
    return false;
  }

  const parsed = parsePasswordHash(encoded);
  if (!parsed) {
    return false;
  }

  try {
    const derived = await deriveScrypt(password, parsed);
    return safeEqual(derived, parsed.hash);
  } catch {
    return false;
  }
}

export function createSessionToken(): string | null {
  const key = getSigningKey();
  if (!key) {
    return null;
  }

  const iat = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { iat, exp: iat + SESSION_MAX_AGE_SECONDS, v: SESSION_VERSION };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encodedPayload}.${sign(encodedPayload, key)}`;
}

export function verifySessionToken(token: string | null | undefined): boolean {
  if (!token || token.length > 1024) {
    return false;
  }

  const key = getSigningKey();
  if (!key) {
    return false;
  }

  const parts = token.split('.');
  if (
    parts.length !== 2 ||
    !BASE64URL_PATTERN.test(parts[0]) ||
    !BASE64URL_PATTERN.test(parts[1])
  ) {
    return false;
  }

  const [encodedPayload, signature] = parts;
  const expected = Buffer.from(sign(encodedPayload, key));
  if (!safeEqual(Buffer.from(signature), expected)) {
    return false;
  }

  let payload: Partial<SessionPayload>;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  return (
    payload?.v === SESSION_VERSION &&
    typeof payload.iat === 'number' &&
    typeof payload.exp === 'number' &&
    payload.iat <= now + 60 &&
    payload.exp > now &&
    payload.exp - payload.iat <= SESSION_MAX_AGE_SECONDS
  );
}

type HeaderSource = { get(name: string): string | null };

export function isSecureRequest(headers: HeaderSource, url: string | URL): boolean {
  const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function getSessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    path: '/',
    secure,
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

function firstHeaderValue(value: string | null): string | null {
  const first = value?.split(',')[0]?.trim();
  return first ? first.toLowerCase() : null;
}

export function isSameOriginRequest(headers: HeaderSource): boolean {
  const fetchSite = headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const origin = headers.get('origin');
  if (!origin) {
    return true;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = [
    firstHeaderValue(headers.get('x-forwarded-host')),
    firstHeaderValue(headers.get('host')),
  ];
  return allowedHosts.some((host) => host !== null && host === originHost);
}
