import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  compareVersions,
  evaluateBunVersion,
  getBunInstallCommand,
  hasLegacyPnpmNodeModules,
  parseBunVersion,
  removeLegacyPnpmNodeModules,
  resolveLegacyPnpmCleanupTargets,
} from '../utils/bun';

describe('parseBunVersion', () => {
  test('parses plain bun --version output', () => {
    expect(parseBunVersion('1.4.5\n')).toEqual({
      major: 1,
      minor: 4,
      patch: 5,
    });
  });

  test('parses canary and prefixed versions', () => {
    expect(parseBunVersion('bun v1.3.0-canary.12+abc123')).toEqual({
      major: 1,
      minor: 3,
      patch: 0,
    });
  });

  test('returns null for unparseable output', () => {
    expect(parseBunVersion('')).toBeNull();
    expect(parseBunVersion('command not found')).toBeNull();
  });
});

describe('compareVersions', () => {
  test('orders by major, minor, then patch', () => {
    const v = (major: number, minor: number, patch: number) => ({
      major,
      minor,
      patch,
    });
    expect(compareVersions(v(1, 3, 0), v(1, 3, 0))).toBe(0);
    expect(compareVersions(v(1, 2, 99), v(1, 3, 0))).toBeLessThan(0);
    expect(compareVersions(v(2, 0, 0), v(1, 9, 9))).toBeGreaterThan(0);
    expect(compareVersions(v(1, 4, 4), v(1, 4, 5))).toBeLessThan(0);
  });
});

describe('evaluateBunVersion', () => {
  test('passes for the recommended version', () => {
    expect(evaluateBunVersion({ success: true, stdout: '1.4.5\n' })).toEqual({
      name: 'bun',
      ok: true,
      detail: '1.4.5',
    });
  });

  test('passes with an upgrade hint between minimum and recommended', () => {
    const check = evaluateBunVersion({ success: true, stdout: '1.3.0' });
    expect(check.ok).toBe(true);
    expect(check.detail).toContain('recommended 1.4.5');
  });

  test('fails for versions older than 1.3.0', () => {
    const check = evaluateBunVersion({ success: true, stdout: '1.2.21' });
    expect(check.ok).toBe(false);
    expect(check.detail).toContain('1.2.21 is too old');
    expect(check.detail).toContain('bun upgrade');
  });

  test('fails with the official install command when bun is missing', () => {
    const linux = evaluateBunVersion({ success: false, stdout: '' }, 'linux');
    expect(linux.ok).toBe(false);
    expect(linux.detail).toContain('curl -fsSL https://bun.sh/install | bash');

    const windows = evaluateBunVersion({ success: false, stdout: '' }, 'win32');
    expect(windows.detail).toContain(
      'powershell -c "irm bun.sh/install.ps1 | iex"'
    );
  });

  test('fails when the version cannot be parsed', () => {
    const check = evaluateBunVersion({ success: true, stdout: 'unknown' });
    expect(check.ok).toBe(false);
    expect(check.detail).toContain('could not parse version');
  });
});

describe('getBunInstallCommand', () => {
  test('uses the shell installer outside Windows', () => {
    expect(getBunInstallCommand('darwin')).toBe(
      'curl -fsSL https://bun.sh/install | bash'
    );
  });
});

describe('legacy pnpm node_modules cleanup', () => {
  let repo: string;

  const mkdir = (...segments: string[]) =>
    fs.mkdirSync(path.join(repo, ...segments), { recursive: true });

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'headlessx-cli-bun-'));
  });

  afterEach(() => {
    fs.rmSync(repo, { recursive: true, force: true });
  });

  test('does nothing when node_modules was not created by pnpm', () => {
    mkdir('node_modules', 'some-package');
    mkdir('apps', 'api', 'node_modules');

    expect(hasLegacyPnpmNodeModules(repo)).toBe(false);
    expect(resolveLegacyPnpmCleanupTargets(repo)).toEqual([]);
    expect(removeLegacyPnpmNodeModules(repo)).toEqual([]);
    expect(fs.existsSync(path.join(repo, 'node_modules'))).toBe(true);
  });

  test('does nothing for a fresh repo without node_modules', () => {
    expect(resolveLegacyPnpmCleanupTargets(repo)).toEqual([]);
  });

  test('targets root and workspace node_modules for a pnpm layout', () => {
    mkdir('node_modules', '.pnpm');
    mkdir('apps', 'api', 'node_modules');
    mkdir('apps', 'web', 'node_modules');
    mkdir('apps', 'yt-engine');
    mkdir('packages', 'cli', 'node_modules');
    mkdir('docs', 'node_modules');

    expect(hasLegacyPnpmNodeModules(repo)).toBe(true);
    expect(resolveLegacyPnpmCleanupTargets(repo).sort()).toEqual(
      [
        path.join(repo, 'node_modules'),
        path.join(repo, 'apps', 'api', 'node_modules'),
        path.join(repo, 'apps', 'web', 'node_modules'),
        path.join(repo, 'packages', 'cli', 'node_modules'),
      ].sort()
    );
  });

  test('removes only the targeted directories', () => {
    mkdir('node_modules', '.pnpm');
    mkdir('apps', 'api', 'node_modules');
    mkdir('apps', 'api', 'src');
    mkdir('docs', 'node_modules');

    removeLegacyPnpmNodeModules(repo);

    expect(fs.existsSync(path.join(repo, 'node_modules'))).toBe(false);
    expect(fs.existsSync(path.join(repo, 'apps', 'api', 'node_modules'))).toBe(
      false
    );
    expect(fs.existsSync(path.join(repo, 'apps', 'api', 'src'))).toBe(true);
    expect(fs.existsSync(path.join(repo, 'docs', 'node_modules'))).toBe(true);
  });
});
