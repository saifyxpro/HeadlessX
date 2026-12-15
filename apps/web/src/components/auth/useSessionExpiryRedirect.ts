'use client';

import { useEffect } from 'react';

const AUTH_REQUIRED_HEADER = 'x-headlessx-auth';

export function useSessionExpiryRedirect() {
  useEffect(() => {
    const originalFetch = window.fetch;
    let redirecting = false;

    const fetchWithSessionCheck: typeof window.fetch = async (...args) => {
      const response = await originalFetch(...args);

      if (
        !redirecting &&
        response.status === 401 &&
        response.headers.get(AUTH_REQUIRED_HEADER) === 'required' &&
        window.location.pathname !== '/login'
      ) {
        redirecting = true;
        const next = `${window.location.pathname}${window.location.search}`;
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      }

      return response;
    };

    window.fetch = fetchWithSessionCheck;

    return () => {
      window.fetch = originalFetch;
    };
  }, []);
}
