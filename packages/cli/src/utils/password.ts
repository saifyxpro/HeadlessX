import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';

export const DASHBOARD_PASSWORD_MIN_LENGTH = 12;

const SCRYPT_PREFIX = 'scrypt';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 32;
const SCRYPT_SALT_BYTES = 16;
const MAX_SCRYPT_N = 1 << 20;
const MAX_SCRYPT_R = 32;
const MAX_SCRYPT_P = 16;

const URL_SAFE_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function scryptMaxMem(n: number, r: number, p: number): number {
  return 128 * n * r * p + 32 * 1024 * 1024;
}

export function hashDashboardPassword(
  password: string,
  salt: Buffer = randomBytes(SCRYPT_SALT_BYTES)
): string {
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: scryptMaxMem(SCRYPT_N, SCRYPT_R, SCRYPT_P),
  });

  return [
    SCRYPT_PREFIX,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join(':');
}

function parsePositiveInt(value: string, max: number): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return parsed > 0 && parsed <= max ? parsed : null;
}

export function isDashboardPasswordHash(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  const parts = value.trim().split(':');
  return (
    parts.length === 6 &&
    parts[0] === SCRYPT_PREFIX &&
    parsePositiveInt(parts[1], MAX_SCRYPT_N) !== null &&
    parsePositiveInt(parts[2], MAX_SCRYPT_R) !== null &&
    parsePositiveInt(parts[3], MAX_SCRYPT_P) !== null &&
    /^[A-Za-z0-9_-]+$/.test(parts[4]) &&
    /^[A-Za-z0-9_-]+$/.test(parts[5])
  );
}

export function verifyDashboardPassword(
  password: string,
  storedHash: string
): boolean {
  if (!isDashboardPasswordHash(storedHash)) {
    return false;
  }

  const [, nValue, rValue, pValue, saltValue, hashValue] = storedHash
    .trim()
    .split(':');
  const n = Number(nValue);
  const r = Number(rValue);
  const p = Number(pValue);
  if ((n & (n - 1)) !== 0 || n < 2) {
    return false;
  }

  const salt = Buffer.from(saltValue, 'base64url');
  const expected = Buffer.from(hashValue, 'base64url');
  if (salt.length === 0 || expected.length === 0) {
    return false;
  }

  let actual: Buffer;
  try {
    actual = scryptSync(password, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: scryptMaxMem(n, r, p),
    });
  } catch {
    return false;
  }

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validateDashboardPassword(
  password: string | undefined
): string | undefined {
  if (!password || password.length < DASHBOARD_PASSWORD_MIN_LENGTH) {
    return `Use at least ${DASHBOARD_PASSWORD_MIN_LENGTH} characters.`;
  }
  if (!password.trim()) {
    return 'The password cannot be only whitespace.';
  }
  return undefined;
}

export function generateUrlSafePassword(length = 32): string {
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += URL_SAFE_ALPHABET[randomInt(URL_SAFE_ALPHABET.length)];
  }
  return value;
}
