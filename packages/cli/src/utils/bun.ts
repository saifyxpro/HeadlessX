import * as fs from 'node:fs';
import * as path from 'node:path';
import { runCommand, type CommandCheck } from './lifecycle';

export const MIN_BUN_VERSION = '1.3.0';
export const RECOMMENDED_BUN_VERSION = '1.4.5';

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
}

const WORKSPACE_PACKAGE_DIRS = ['apps', 'packages'];

export function parseBunVersion(output: string): SemverParts | null {
  const match = output.trim().match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

export function compareVersions(left: SemverParts, right: SemverParts): number {
  if (left.major !== right.major) {
    return left.major - right.major;
  }
  if (left.minor !== right.minor) {
    return left.minor - right.minor;
  }
  return left.patch - right.patch;
}

export function formatVersion(version: SemverParts): string {
  return `${version.major}.${version.minor}.${version.patch}`;
}

export function getBunInstallCommand(
  platform: NodeJS.Platform = process.platform
): string {
  return platform === 'win32'
    ? 'powershell -c "irm bun.sh/install.ps1 | iex"'
    : 'curl -fsSL https://bun.sh/install | bash';
}

export function evaluateBunVersion(
  result: { success: boolean; stdout: string },
  platform: NodeJS.Platform = process.platform
): CommandCheck {
  const requirement = `Bun >= ${MIN_BUN_VERSION} is required for developer mode (recommended ${RECOMMENDED_BUN_VERSION})`;
  const installHint = `Install: ${getBunInstallCommand(platform)}`;

  if (!result.success) {
    return {
      name: 'bun',
      ok: false,
      detail: `not installed. ${requirement}. ${installHint}`,
    };
  }

  const version = parseBunVersion(result.stdout);
  if (!version) {
    const raw = result.stdout.trim().split('\n')[0] || 'empty output';
    return {
      name: 'bun',
      ok: false,
      detail: `could not parse version from "${raw}". ${requirement}. ${installHint}`,
    };
  }

  const current = formatVersion(version);
  const minimum = parseBunVersion(MIN_BUN_VERSION) as SemverParts;
  if (compareVersions(version, minimum) < 0) {
    return {
      name: 'bun',
      ok: false,
      detail: `${current} is too old. ${requirement}. Upgrade: bun upgrade`,
    };
  }

  const recommended = parseBunVersion(RECOMMENDED_BUN_VERSION) as SemverParts;
  if (compareVersions(version, recommended) < 0) {
    return {
      name: 'bun',
      ok: true,
      detail: `${current} (recommended ${RECOMMENDED_BUN_VERSION}; run "bun upgrade")`,
    };
  }

  return {
    name: 'bun',
    ok: true,
    detail: current,
  };
}

export function checkBun(): CommandCheck {
  return evaluateBunVersion(runCommand('bun', ['--version']));
}

function isInsideDirectory(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return (
    relative.length > 0 &&
    !relative.startsWith('..') &&
    !path.isAbsolute(relative)
  );
}

export function hasLegacyPnpmNodeModules(repoPath: string): boolean {
  return fs.existsSync(path.join(repoPath, 'node_modules', '.pnpm'));
}

export function resolveLegacyPnpmCleanupTargets(repoPath: string): string[] {
  const repo = path.resolve(repoPath);
  if (!hasLegacyPnpmNodeModules(repo)) {
    return [];
  }

  const targets = [path.join(repo, 'node_modules')];

  for (const group of WORKSPACE_PACKAGE_DIRS) {
    const groupDir = path.join(repo, group);
    if (!fs.existsSync(groupDir)) {
      continue;
    }

    for (const entry of fs.readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }

      const nodeModulesDir = path.join(groupDir, entry.name, 'node_modules');
      if (fs.existsSync(nodeModulesDir)) {
        targets.push(nodeModulesDir);
      }
    }
  }

  return targets.filter((target) => isInsideDirectory(repo, target));
}

export function removeLegacyPnpmNodeModules(repoPath: string): string[] {
  const targets = resolveLegacyPnpmCleanupTargets(repoPath);
  for (const target of targets) {
    fs.rmSync(target, { recursive: true, force: true });
  }
  return targets;
}
