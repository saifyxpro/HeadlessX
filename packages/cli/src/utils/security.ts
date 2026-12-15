import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  generateSecret,
  readEnvFile,
  runCommand,
  upsertEnvValues,
  type EnvMap,
} from './lifecycle';
import {
  DASHBOARD_PASSWORD_MIN_LENGTH,
  generateUrlSafePassword,
  hashDashboardPassword,
  isDashboardPasswordHash,
  validateDashboardPassword,
  verifyDashboardPassword,
} from './password';
import { promptPassword, showInfo } from './ui';
import type { SetupMode } from './workspace';

export const LEGACY_POSTGRES_PASSWORD = 'postgres';
export const VNC_PASSWORD_PLACEHOLDER = 'change-me';
export const MIN_SERVICE_PASSWORD_LENGTH = 12;
export const INTERNAL_REDIS_HOST = 'redis';

const SERVICE_PASSWORD_LENGTH = 32;
const GENERATED_DASHBOARD_PASSWORD_LENGTH = 24;

export interface DockerSecretOptions {
  envFileExisted: boolean;
  pgdataVolumeExists?: boolean;
}

export interface DockerSecretResult {
  values: EnvMap;
  notices: string[];
}

export interface DashboardPasswordResult {
  status: 'kept' | 'updated';
  source?: 'provided' | 'prompt' | 'generated';
  generatedPassword?: string;
}

function isEnabled(value: string | undefined, fallback: boolean): boolean {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(normalized);
}

export function isWeakVncPassword(value: string | undefined): boolean {
  const normalized = value?.trim() ?? '';
  return (
    !normalized ||
    normalized === VNC_PASSWORD_PLACEHOLDER ||
    normalized.length < MIN_SERVICE_PASSWORD_LENGTH
  );
}

export function generateSessionSecret(): string {
  return generateSecret(32);
}

export function buildInternalRedisUrl(
  password: string,
  currentUrl?: string
): string {
  const fallback = `redis://:${encodeURIComponent(password)}@${INTERNAL_REDIS_HOST}:6379`;
  const normalized = currentUrl?.trim();
  if (!normalized) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return fallback;
  }

  if (parsed.hostname !== INTERNAL_REDIS_HOST) {
    return normalized;
  }

  parsed.username = '';
  parsed.password = encodeURIComponent(password);
  return parsed.toString().replace(/\/$/, '');
}

export function resolveDockerSecretValues(
  current: EnvMap,
  options: DockerSecretOptions
): DockerSecretResult {
  const notices: string[] = [];
  const values: EnvMap = {};

  const redisPassword =
    current.REDIS_PASSWORD?.trim() ||
    generateUrlSafePassword(SERVICE_PASSWORD_LENGTH);
  if (!current.REDIS_PASSWORD?.trim()) {
    notices.push('Generated REDIS_PASSWORD (Redis now requires auth).');
  }
  values.REDIS_PASSWORD = redisPassword;
  values.REDIS_URL = buildInternalRedisUrl(redisPassword, current.REDIS_URL);

  const vncPassword = current.HEADLESSX_VNC_PASSWORD?.trim();
  if (isWeakVncPassword(vncPassword)) {
    values.HEADLESSX_VNC_PASSWORD = generateUrlSafePassword(
      SERVICE_PASSWORD_LENGTH
    );
    notices.push(
      vncPassword
        ? `Replaced weak HEADLESSX_VNC_PASSWORD (placeholder or shorter than ${MIN_SERVICE_PASSWORD_LENGTH} characters) with a generated value.`
        : 'Generated HEADLESSX_VNC_PASSWORD.'
    );
  } else {
    values.HEADLESSX_VNC_PASSWORD = vncPassword as string;
  }

  const postgresPassword = current.POSTGRES_PASSWORD?.trim();
  if (postgresPassword) {
    values.POSTGRES_PASSWORD = postgresPassword;
  } else {
    const legacyInstall =
      options.pgdataVolumeExists === true ||
      (options.pgdataVolumeExists === undefined && options.envFileExisted);
    if (legacyInstall) {
      values.POSTGRES_PASSWORD = LEGACY_POSTGRES_PASSWORD;
      notices.push(
        'Kept the legacy PostgreSQL password "postgres" because existing database data was detected. Run "headlessx doctor" for rotation steps.'
      );
    } else {
      values.POSTGRES_PASSWORD = generateUrlSafePassword(
        SERVICE_PASSWORD_LENGTH
      );
      notices.push('Generated POSTGRES_PASSWORD for the new database.');
    }
  }

  values.DASHBOARD_SESSION_SECRET =
    current.DASHBOARD_SESSION_SECRET?.trim() || generateSessionSecret();

  return { values, notices };
}

export function ensureDockerSecrets(
  envPath: string,
  options: DockerSecretOptions
): string[] {
  const current = readEnvFile(envPath);
  const { values, notices } = resolveDockerSecretValues(current, options);
  upsertEnvValues(envPath, values);
  return notices;
}

export function detectPgdataVolume(
  composeDir: string,
  env: EnvMap
): boolean | undefined {
  const project = (
    env.COMPOSE_PROJECT_NAME?.trim() ||
    process.env.COMPOSE_PROJECT_NAME?.trim() ||
    path.basename(composeDir)
  )
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const result = runCommand('docker', [
    'volume',
    'inspect',
    `${project}_pgdata`,
  ]);
  if (result.success) {
    return true;
  }
  if (/no such volume/i.test(result.stderr)) {
    return false;
  }
  return undefined;
}

export function hasDashboardPasswordHash(envPath: string): boolean {
  return isDashboardPasswordHash(readEnvFile(envPath).DASHBOARD_PASSWORD_HASH);
}

export function writeDashboardPassword(
  envPath: string,
  password: string
): void {
  const error = validateDashboardPassword(password);
  if (error) {
    throw new Error(`Dashboard password rejected: ${error}`);
  }

  upsertEnvValues(envPath, {
    DASHBOARD_PASSWORD_HASH: hashDashboardPassword(password),
    DASHBOARD_SESSION_SECRET: generateSessionSecret(),
  });
}

export async function promptNewDashboardPassword(
  message = 'Create a dashboard password'
): Promise<string> {
  for (;;) {
    const password = await promptPassword({
      message: `${message} (min ${DASHBOARD_PASSWORD_MIN_LENGTH} characters)`,
      validate: (value) => validateDashboardPassword(value),
      cancelMessage: 'Setup cancelled.',
    });
    const confirmation = await promptPassword({
      message: 'Confirm the dashboard password',
      cancelMessage: 'Setup cancelled.',
    });

    if (password === confirmation) {
      return password;
    }

    await showInfo('Passwords do not match. Try again.');
  }
}

export async function ensureDashboardPassword(
  envPath: string,
  options: { password?: string; interactive: boolean }
): Promise<DashboardPasswordResult> {
  const current = readEnvFile(envPath);
  const existingHash = current.DASHBOARD_PASSWORD_HASH?.trim();
  const hasHash = isDashboardPasswordHash(existingHash);
  const provided = options.password;

  if (provided !== undefined && provided !== '') {
    if (hasHash && verifyDashboardPassword(provided, existingHash as string)) {
      if (!current.DASHBOARD_SESSION_SECRET?.trim()) {
        upsertEnvValues(envPath, {
          DASHBOARD_SESSION_SECRET: generateSessionSecret(),
        });
      }
      return { status: 'kept' };
    }
    writeDashboardPassword(envPath, provided);
    return { status: 'updated', source: 'provided' };
  }

  if (hasHash) {
    if (!current.DASHBOARD_SESSION_SECRET?.trim()) {
      upsertEnvValues(envPath, {
        DASHBOARD_SESSION_SECRET: generateSessionSecret(),
      });
    }
    return { status: 'kept' };
  }

  if (options.interactive) {
    const password = await promptNewDashboardPassword();
    writeDashboardPassword(envPath, password);
    return { status: 'updated', source: 'prompt' };
  }

  const generatedPassword = generateUrlSafePassword(
    GENERATED_DASHBOARD_PASSWORD_LENGTH
  );
  writeDashboardPassword(envPath, generatedPassword);
  return { status: 'updated', source: 'generated', generatedPassword };
}

export function formatGeneratedPasswordNotice(
  password: string,
  envPath: string
): string[] {
  return [
    'Generated dashboard password (shown only once, save it now):',
    '',
    `  ${password}`,
    '',
    `Only its hash is stored in ${envPath}.`,
    'Change it any time with: headlessx dashboard set-password',
  ];
}

export function buildSecurityWarnings(
  mode: SetupMode,
  env: EnvMap,
  envPath: string
): string[] {
  const warnings: string[] = [];
  const envFileExists = fs.existsSync(envPath);
  if (!envFileExists) {
    return [`${envPath} is missing. Run: headlessx init`];
  }

  if (!isDashboardPasswordHash(env.DASHBOARD_PASSWORD_HASH)) {
    warnings.push(
      'DASHBOARD_PASSWORD_HASH is missing or invalid, so nobody can sign in to the dashboard. Fix: headlessx dashboard set-password'
    );
  }

  if (!env.DASHBOARD_SESSION_SECRET?.trim()) {
    warnings.push(
      'DASHBOARD_SESSION_SECRET is missing. Fix: headlessx dashboard set-password'
    );
  }

  if (mode === 'developer') {
    return warnings;
  }

  const postgresPassword = env.POSTGRES_PASSWORD?.trim() ?? '';
  const postgresUser = env.POSTGRES_USER?.trim() || 'postgres';
  if (!postgresPassword) {
    warnings.push(
      'POSTGRES_PASSWORD is empty, so docker compose will refuse to start. Fix: headlessx init update (keeps "postgres" when a database volume already exists, otherwise generates one).'
    );
  } else if (postgresPassword === LEGACY_POSTGRES_PASSWORD) {
    warnings.push(
      `POSTGRES_PASSWORD is the default "postgres". Fix: docker exec headlessx-postgres psql -U ${postgresUser} -c "ALTER USER ${postgresUser} PASSWORD '<new>'" then set POSTGRES_PASSWORD=<new> in ${envPath} and run: headlessx restart`
    );
  }

  if (!env.REDIS_PASSWORD?.trim()) {
    warnings.push(
      'REDIS_PASSWORD is missing, so Redis will refuse to start. Fix: headlessx init update (or headlessx start) generates it.'
    );
  } else {
    try {
      const redisUrl = new URL(env.REDIS_URL?.trim() || '');
      if (redisUrl.hostname === INTERNAL_REDIS_HOST && !redisUrl.password) {
        warnings.push(
          'REDIS_URL points at the bundled Redis without a password. Fix: headlessx init update (or headlessx start) rewrites it.'
        );
      }
    } catch {
      // Missing REDIS_URL falls back to the compose default with REDIS_PASSWORD.
    }
  }

  if (
    isEnabled(env.HEADLESSX_ENABLE_VNC, true) &&
    !isEnabled(env.HEADLESSX_VNC_ALLOW_NO_PASSWORD, false) &&
    isWeakVncPassword(env.HEADLESSX_VNC_PASSWORD)
  ) {
    warnings.push(
      `HEADLESSX_VNC_PASSWORD is empty, "${VNC_PASSWORD_PLACEHOLDER}", or shorter than ${MIN_SERVICE_PASSWORD_LENGTH} characters while VNC is enabled; the API container will refuse to start VNC. Fix: headlessx init update (or headlessx start) generates one, or set HEADLESSX_ENABLE_VNC=0 in ${envPath}.`
    );
  }

  if (isEnabled(env.HEADLESSX_VNC_ALLOW_NO_PASSWORD, false)) {
    warnings.push(
      `HEADLESSX_VNC_ALLOW_NO_PASSWORD is enabled. Use it only for trusted local debugging. Fix: set HEADLESSX_VNC_ALLOW_NO_PASSWORD=0 in ${envPath}.`
    );
  }

  const bindHost = env.HEADLESSX_BIND_HOST?.trim();
  if (bindHost && bindHost !== '127.0.0.1' && bindHost !== 'localhost') {
    warnings.push(
      `HEADLESSX_BIND_HOST=${bindHost} publishes PostgreSQL, Redis, html-to-md, yt-engine, and noVNC beyond localhost. Fix: set HEADLESSX_BIND_HOST=127.0.0.1 in ${envPath}.`
    );
  }

  if (mode === 'production') {
    for (const key of ['API_BIND_HOST', 'WEB_BIND_HOST']) {
      if (env[key]?.trim() !== '127.0.0.1') {
        warnings.push(
          `${key} is not 127.0.0.1, so the container port bypasses Caddy. Fix: headlessx init update --mode production`
        );
      }
    }
  }

  return warnings;
}
