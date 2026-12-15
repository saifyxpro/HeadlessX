import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { DashboardPasswordNotSet } from '@/components/auth/DashboardPasswordNotSet';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeNextPath } from '@/lib/safeRedirect';
import { getDashboardAuthState, SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign in · HeadlessX',
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  const authState = getDashboardAuthState();

  if (authState === 'ready') {
    const cookieStore = await cookies();
    if (verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value)) {
      redirect(nextPath);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-[420px]">
        {authState === 'ready' ? (
          <LoginForm nextPath={nextPath} />
        ) : (
          <DashboardPasswordNotSet reason={authState} />
        )}
        <p className="mt-6 text-center text-xs font-medium text-slate-400">
          HeadlessX · Self-hosted scraping dashboard
        </p>
      </div>
    </div>
  );
}
