'use client';

import {
  Alert02Icon,
  Loading03Icon,
  LockPasswordIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Image from 'next/image';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type LoginResponse = {
  success?: boolean;
  error?: { code?: string; message?: string } | string;
};

function readErrorMessage(payload: LoginResponse | null, status: number): string {
  if (payload && typeof payload.error === 'object' && payload.error?.message) {
    return payload.error.message;
  }
  if (payload && typeof payload.error === 'string') {
    return payload.error;
  }
  if (status === 429) {
    return 'Too many sign-in attempts. Try again later.';
  }
  return 'Sign in failed. Try again.';
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!password) {
      setError('Enter the dashboard password.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        credentials: 'same-origin',
      });
      const payload = (await response.json().catch(() => null)) as LoginResponse | null;

      if (!response.ok || !payload?.success) {
        setError(readErrorMessage(payload, response.status));
        setSubmitting(false);
        return;
      }

      window.location.replace(nextPath);
    } catch {
      setError('Could not reach the dashboard server. Check your connection and try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-[1.75rem] border border-slate-200 bg-white p-7 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.18)] sm:p-8">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[1.1rem] border border-slate-200 bg-white">
          <Image
            src="/logo.svg"
            alt="HeadlessX"
            width={56}
            height={56}
            className="rounded-[1rem]"
            priority
          />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-950">
          Sign in to Headless<span className="text-blue-600">X</span>
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Enter the dashboard password set during installation.
        </p>
      </div>

      <form className="mt-7 space-y-4" onSubmit={handleSubmit} noValidate>
        <div className="space-y-2">
          <label htmlFor="dashboard-password" className="text-sm font-semibold text-slate-900">
            Password
          </label>
          <div
            className={cn(
              'ui-field flex h-12 items-center gap-2 rounded-2xl border bg-slate-50 pl-4 pr-1.5 focus-within:border-primary focus-within:bg-white',
              error ? 'border-red-200' : 'border-slate-200',
            )}
          >
            <HugeiconsIcon icon={LockPasswordIcon} size={18} className="shrink-0 text-slate-400" />
            <input
              id="dashboard-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              // biome-ignore lint/a11y/noAutofocus: the login page has a single field and nothing else to interact with first
              autoFocus
              required
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'dashboard-password-error' : undefined}
              disabled={submitting}
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
              placeholder="Dashboard password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
            >
              <HugeiconsIcon icon={showPassword ? ViewOffSlashIcon : ViewIcon} size={18} />
            </button>
          </div>
        </div>

        <div aria-live="polite">
          {error ? (
            <div
              id="dashboard-password-error"
              className="flex items-start gap-2 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
            >
              <HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded-2xl text-sm font-semibold"
        >
          {submitting ? (
            <>
              <HugeiconsIcon icon={Loading03Icon} className="mr-2 animate-spin" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>
    </div>
  );
}
