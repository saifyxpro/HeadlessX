import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { readEnvFile, upsertEnvValues } from '../utils/lifecycle';
import {
  generateUrlSafePassword,
  hashDashboardPassword,
  isDashboardPasswordHash,
  verifyDashboardPassword,
} from '../utils/password';
import {
  buildInternalRedisUrl,
  buildSecurityWarnings,
  ensureDashboardPassword,
  ensureDockerSecrets,
  writeDashboardPassword,
} from '../utils/security';

const TEST_VECTOR_SALT = Buffer.from(
  Array.from({ length: 16 }, (_, index) => index + 1)
);
const TEST_VECTOR_HASH =
  'scrypt:16384:8:1:AQIDBAUGBwgJCgsMDQ4PEA:GRG7KT87gY3epRYtpKWgrsQx_aKTzU_0gxfVBWXFgWQ';

describe('dashboard password hashing', () => {
  test('matches the shared contract test vector', () => {
    expect(
      hashDashboardPassword('correct horse battery staple', TEST_VECTOR_SALT)
    ).toBe(TEST_VECTOR_HASH);
  });

  test('verifies the test vector and rejects wrong passwords', () => {
    expect(
      verifyDashboardPassword('correct horse battery staple', TEST_VECTOR_HASH)
    ).toBe(true);
    expect(
      verifyDashboardPassword('correct horse battery stapl', TEST_VECTOR_HASH)
    ).toBe(false);
  });

  test('uses a random salt and never emits dollar signs', () => {
    const first = hashDashboardPassword('another long password');
    const second = hashDashboardPassword('another long password');
    expect(first).not.toBe(second);
    expect(first).not.toContain('$');
    expect(isDashboardPasswordHash(first)).toBe(true);
    expect(verifyDashboardPassword('another long password', first)).toBe(true);
  });

  test('rejects malformed hashes', () => {
    expect(verifyDashboardPassword('x', 'scrypt:16384:8:1:abc')).toBe(false);
    expect(verifyDashboardPassword('x', '$scrypt$whatever')).toBe(false);
    expect(verifyDashboardPassword('x', 'scrypt:99999999:8:1:AQID:GRG7')).toBe(
      false
    );
  });

  test('generates URL-safe passwords', () => {
    const value = generateUrlSafePassword(40);
    expect(value).toHaveLength(40);
    expect(value).toMatch(/^[A-Za-z0-9]+$/);
    expect(encodeURIComponent(value)).toBe(value);
  });
});

describe('env generation', () => {
  let dir: string;
  let envPath: string;
  const originalEnv = process.env.HEADLESSX_DASHBOARD_PASSWORD;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'headlessx-cli-'));
    envPath = path.join(dir, '.env');
    delete process.env.HEADLESSX_DASHBOARD_PASSWORD;
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    if (originalEnv === undefined) {
      delete process.env.HEADLESSX_DASHBOARD_PASSWORD;
    } else {
      process.env.HEADLESSX_DASHBOARD_PASSWORD = originalEnv;
    }
  });

  test('writes the hash and session secret but never the plain password', async () => {
    upsertEnvValues(envPath, { WEB_PORT: '3000' });
    const result = await ensureDashboardPassword(envPath, {
      password: 'my dashboard password',
      interactive: false,
    });

    const env = readEnvFile(envPath);
    expect(result).toEqual({ status: 'updated', source: 'provided' });
    expect(
      verifyDashboardPassword(
        'my dashboard password',
        env.DASHBOARD_PASSWORD_HASH
      )
    ).toBe(true);
    expect(env.DASHBOARD_SESSION_SECRET).toMatch(/^[0-9a-f]{64}$/);
    expect(fs.readFileSync(envPath, 'utf-8')).not.toContain(
      'my dashboard password'
    );
  });

  test('generates and returns a password when non-interactive without input', async () => {
    const result = await ensureDashboardPassword(envPath, {
      interactive: false,
    });

    expect(result.source).toBe('generated');
    expect(result.generatedPassword).toMatch(/^[A-Za-z0-9]{24}$/);
    const env = readEnvFile(envPath);
    expect(
      verifyDashboardPassword(
        result.generatedPassword as string,
        env.DASHBOARD_PASSWORD_HASH
      )
    ).toBe(true);
    expect(fs.readFileSync(envPath, 'utf-8')).not.toContain(
      result.generatedPassword as string
    );
  });

  test('preserves an existing hash and session secret', async () => {
    upsertEnvValues(envPath, {
      DASHBOARD_PASSWORD_HASH: TEST_VECTOR_HASH,
      DASHBOARD_SESSION_SECRET: 'a'.repeat(64),
    });

    const result = await ensureDashboardPassword(envPath, {
      interactive: false,
    });
    expect(result).toEqual({ status: 'kept' });

    const sameProvided = await ensureDashboardPassword(envPath, {
      password: 'correct horse battery staple',
      interactive: false,
    });
    expect(sameProvided).toEqual({ status: 'kept' });

    const env = readEnvFile(envPath);
    expect(env.DASHBOARD_PASSWORD_HASH).toBe(TEST_VECTOR_HASH);
    expect(env.DASHBOARD_SESSION_SECRET).toBe('a'.repeat(64));
  });

  test('replaces the hash and rotates the session secret when a new password is provided', async () => {
    upsertEnvValues(envPath, {
      DASHBOARD_PASSWORD_HASH: TEST_VECTOR_HASH,
      DASHBOARD_SESSION_SECRET: 'a'.repeat(64),
    });

    writeDashboardPassword(envPath, 'a brand new password');

    const env = readEnvFile(envPath);
    expect(env.DASHBOARD_PASSWORD_HASH).not.toBe(TEST_VECTOR_HASH);
    expect(
      verifyDashboardPassword(
        'a brand new password',
        env.DASHBOARD_PASSWORD_HASH
      )
    ).toBe(true);
    expect(env.DASHBOARD_SESSION_SECRET).not.toBe('a'.repeat(64));
  });

  test('rejects short passwords', async () => {
    await expect(
      ensureDashboardPassword(envPath, {
        password: 'short',
        interactive: false,
      })
    ).rejects.toThrow(/at least 12/);
  });

  test('generates redis, vnc, and postgres secrets for fresh installs', () => {
    upsertEnvValues(envPath, {
      POSTGRES_PASSWORD: '',
      REDIS_URL: 'redis://redis:6379',
      HEADLESSX_VNC_PASSWORD: 'change-me',
    });

    ensureDockerSecrets(envPath, {
      envFileExisted: false,
      pgdataVolumeExists: false,
    });

    const env = readEnvFile(envPath);
    expect(env.REDIS_PASSWORD).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(env.REDIS_URL).toBe(`redis://:${env.REDIS_PASSWORD}@redis:6379`);
    expect(env.HEADLESSX_VNC_PASSWORD).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(env.POSTGRES_PASSWORD).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(env.DASHBOARD_SESSION_SECRET).toMatch(/^[0-9a-f]{64}$/);
  });

  test('does not rotate postgres for existing installs and keeps existing secrets', () => {
    upsertEnvValues(envPath, {
      POSTGRES_PASSWORD: 'postgres',
      REDIS_URL: 'redis://redis:6379',
      HEADLESSX_VNC_PASSWORD: 'an-existing-strong-vnc-pass',
    });

    ensureDockerSecrets(envPath, {
      envFileExisted: true,
      pgdataVolumeExists: true,
    });
    const first = readEnvFile(envPath);
    expect(first.POSTGRES_PASSWORD).toBe('postgres');
    expect(first.HEADLESSX_VNC_PASSWORD).toBe('an-existing-strong-vnc-pass');
    expect(first.REDIS_PASSWORD).toMatch(/^[A-Za-z0-9]{32}$/);

    ensureDockerSecrets(envPath, {
      envFileExisted: true,
      pgdataVolumeExists: true,
    });
    const second = readEnvFile(envPath);
    expect(second.REDIS_PASSWORD).toBe(first.REDIS_PASSWORD);
    expect(second.REDIS_URL).toBe(first.REDIS_URL);
  });

  test('keeps the legacy postgres default when data exists but the value is missing', () => {
    upsertEnvValues(envPath, { POSTGRES_USER: 'postgres' });
    ensureDockerSecrets(envPath, {
      envFileExisted: true,
      pgdataVolumeExists: true,
    });
    expect(readEnvFile(envPath).POSTGRES_PASSWORD).toBe('postgres');

    const unknownPath = path.join(dir, 'unknown.env');
    upsertEnvValues(unknownPath, { POSTGRES_USER: 'postgres' });
    ensureDockerSecrets(unknownPath, { envFileExisted: true });
    expect(readEnvFile(unknownPath).POSTGRES_PASSWORD).toBe('postgres');
  });
});

describe('buildInternalRedisUrl', () => {
  test('adds the password to the bundled redis URL', () => {
    expect(buildInternalRedisUrl('abc123', 'redis://redis:6379')).toBe(
      'redis://:abc123@redis:6379'
    );
    expect(buildInternalRedisUrl('new', 'redis://:old@redis:6379/2')).toBe(
      'redis://:new@redis:6379/2'
    );
    expect(buildInternalRedisUrl('p@ss/word')).toBe(
      'redis://:p%40ss%2Fword@redis:6379'
    );
  });

  test('leaves external redis URLs untouched', () => {
    expect(
      buildInternalRedisUrl(
        'abc',
        'rediss://user:secret@cache.example.com:6380'
      )
    ).toBe('rediss://user:secret@cache.example.com:6380');
  });
});

describe('buildSecurityWarnings', () => {
  let dir: string;
  let envPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'headlessx-cli-'));
    envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('flags insecure docker defaults with fix commands', () => {
    const warnings = buildSecurityWarnings(
      'self-host',
      {
        POSTGRES_PASSWORD: 'postgres',
        HEADLESSX_VNC_PASSWORD: 'change-me',
      },
      envPath
    );
    const joined = warnings.join('\n');
    expect(joined).toContain('headlessx dashboard set-password');
    expect(joined).toContain(
      `docker exec headlessx-postgres psql -U postgres -c "ALTER USER postgres PASSWORD '<new>'"`
    );
    expect(joined).toContain('REDIS_PASSWORD is missing');
    expect(joined).toContain('HEADLESSX_VNC_PASSWORD');
  });

  test('is quiet for a hardened production env', () => {
    const warnings = buildSecurityWarnings(
      'production',
      {
        DASHBOARD_PASSWORD_HASH: TEST_VECTOR_HASH,
        DASHBOARD_SESSION_SECRET: 'b'.repeat(64),
        POSTGRES_PASSWORD: 'x'.repeat(32),
        REDIS_PASSWORD: 'y'.repeat(32),
        REDIS_URL: `redis://:${'y'.repeat(32)}@redis:6379`,
        HEADLESSX_VNC_PASSWORD: 'z'.repeat(32),
        API_BIND_HOST: '127.0.0.1',
        WEB_BIND_HOST: '127.0.0.1',
      },
      envPath
    );
    expect(warnings).toEqual([]);
  });

  test('only checks dashboard auth in developer mode', () => {
    const warnings = buildSecurityWarnings('developer', {}, envPath);
    expect(warnings).toHaveLength(2);
  });
});
