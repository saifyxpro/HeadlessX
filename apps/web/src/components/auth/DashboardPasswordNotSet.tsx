import { CommandLineIcon, SquareLock02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Image from 'next/image';

const COMMANDS = ['headlessx dashboard set-password', 'headlessx init'];

export function DashboardPasswordNotSet({
  reason,
}: {
  reason: 'password-missing' | 'secret-missing';
}) {
  const secretMissing = reason === 'secret-missing';

  return (
    <div className="rounded-[1.75rem] border border-slate-200 bg-white p-7 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.18)] sm:p-8">
      <div className="flex flex-col items-center text-center">
        <div className="relative flex h-14 w-14 items-center justify-center rounded-[1.1rem] border border-slate-200 bg-white">
          <Image
            src="/logo.svg"
            alt="HeadlessX"
            width={56}
            height={56}
            className="rounded-[1rem]"
            priority
          />
          <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
            <HugeiconsIcon icon={SquareLock02Icon} size={14} />
          </span>
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-950">
          {secretMissing ? 'Dashboard session secret not set' : 'Dashboard password not set'}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {secretMissing
            ? 'The dashboard is locked because no session signing secret is configured. Set DASHBOARD_SESSION_SECRET (64 hex characters) or DASHBOARD_INTERNAL_API_KEY, then restart the dashboard.'
            : 'The dashboard stays locked until a valid DASHBOARD_PASSWORD_HASH is configured. Set a password from the machine running HeadlessX, then restart the dashboard.'}
        </p>
      </div>

      {!secretMissing ? (
        <div className="mt-6 space-y-2">
          {COMMANDS.map((command) => (
            <div
              key={command}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            >
              <HugeiconsIcon icon={CommandLineIcon} size={16} className="shrink-0 text-slate-400" />
              <code className="min-w-0 flex-1 truncate font-mono text-[13px] font-semibold text-slate-800">
                {command}
              </code>
            </div>
          ))}
          <p className="pt-2 text-xs leading-5 text-slate-500">
            The CLI stores only a scrypt hash in{' '}
            <code className="font-mono">DASHBOARD_PASSWORD_HASH</code>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
