import * as fs from 'node:fs';
import { writeText } from '../utils/output';
import { runInteractiveCommand } from '../utils/lifecycle';
import { validateDashboardPassword } from '../utils/password';
import {
  promptNewDashboardPassword,
  writeDashboardPassword,
} from '../utils/security';
import { canUseModernPrompts, showNote } from '../utils/ui';
import { readLastStart, readMode } from '../utils/workspace';
import {
  getDashboardEnvPath,
  getDockerComposeDir,
  readDockerServices,
} from './lifecycle';

interface SetPasswordOptions {
  password?: string;
  restart?: boolean;
}

function isProcessRunning(pid?: number): boolean {
  if (!pid) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function handleDashboardSetPasswordCommand(
  options: SetPasswordOptions = {}
): Promise<void> {
  const mode = readMode();
  if (!mode) {
    throw new Error(
      'HeadlessX is not initialized yet. Run "headlessx init" first.'
    );
  }

  const envPath = getDashboardEnvPath(mode);
  if (!fs.existsSync(envPath)) {
    throw new Error(`${envPath} is missing. Run "headlessx init" first.`);
  }

  let password =
    options.password ?? process.env.HEADLESSX_DASHBOARD_PASSWORD ?? '';
  if (!password) {
    if (!canUseModernPrompts()) {
      throw new Error(
        'Provide the new password with --password or HEADLESSX_DASHBOARD_PASSWORD when running non-interactively.'
      );
    }
    password = await promptNewDashboardPassword('New dashboard password');
  }

  const validationError = validateDashboardPassword(password);
  if (validationError) {
    throw new Error(`Dashboard password rejected: ${validationError}`);
  }

  writeDashboardPassword(envPath, password);

  const lines = [
    `Updated DASHBOARD_PASSWORD_HASH in ${envPath}.`,
    'Rotated DASHBOARD_SESSION_SECRET, so every dashboard session is signed out.',
  ];

  if (mode === 'developer') {
    lines.push(
      isProcessRunning(readLastStart()?.pid)
        ? 'Run "headlessx restart" so the dashboard picks up the new password.'
        : 'The new password applies the next time you run "headlessx start".'
    );
  } else {
    const composeDir = getDockerComposeDir();
    const webRunning = readDockerServices(composeDir, [
      '--profile',
      'all',
      'ps',
      '--services',
      '--status',
      'running',
    ]).includes('web');

    if (webRunning && options.restart !== false) {
      runInteractiveCommand(
        'docker',
        ['compose', '--profile', 'all', 'up', '-d', '--no-deps', 'web'],
        composeDir
      );
      lines.push('Recreated the web container with the new password.');
    } else if (webRunning) {
      lines.push(
        `Apply it with: docker compose --profile all up -d --no-deps web (in ${composeDir})`
      );
    } else {
      lines.push(
        'The new password applies the next time you run "headlessx start".'
      );
    }
  }

  if (canUseModernPrompts()) {
    await showNote('Dashboard Password', lines);
    return;
  }

  writeText(lines.join('\n'));
}
