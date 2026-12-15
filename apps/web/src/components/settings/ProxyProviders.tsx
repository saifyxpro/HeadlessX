'use client';

import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  LinkSquare01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PROXY_PROVIDERS, type ProxyProvider, type ProxyProviderPromo } from './proxyProviders';

const COLLAPSED_STORAGE_KEY = 'headlessx-proxy-providers-collapsed';
const SPONSORED_LINK_REL = 'noopener noreferrer sponsored';

function shuffleProviders(providers: ProxyProvider[]): ProxyProvider[] {
  const shuffled = [...providers];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

async function copyToClipboard(value: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {}
  }

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

function ProviderLogo({ provider, size }: { provider: ProxyProvider; size: 'sm' | 'md' }) {
  const dimension = size === 'md' ? 40 : 24;
  return (
    <Image
      src={provider.logo}
      alt=""
      width={dimension}
      height={dimension}
      className={cn(
        'shrink-0 border border-slate-200 object-contain',
        size === 'md' ? 'h-10 w-10 rounded-xl p-1' : 'h-6 w-6 rounded-md p-0.5',
        provider.logoClassName,
      )}
    />
  );
}

function PromoCodeChip({
  promo,
  providerName,
}: {
  promo: ProxyProviderPromo;
  providerName: string;
}) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!(await copyToClipboard(promo.code))) {
      return;
    }
    setCopied(true);
    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
    }
    resetTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={() => {
        void handleCopy();
      }}
      aria-label={`Copy ${providerName} promo code ${promo.code}: ${promo.label}`}
      className={cn(
        'group/promo flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30',
        copied
          ? 'border-emerald-200 bg-emerald-50/60'
          : 'border-dashed border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-white',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[13px] font-semibold tracking-wide text-slate-900">
          {promo.code}
        </div>
        <div className="text-xs leading-5 text-slate-500">{promo.label}</div>
      </div>
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1 text-xs font-semibold',
          copied ? 'text-emerald-600' : 'text-slate-400 group-hover/promo:text-slate-700',
        )}
      >
        <HugeiconsIcon icon={copied ? CheckmarkCircle02Icon : Copy01Icon} size={14} />
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </span>
    </button>
  );
}

function ProviderCard({ provider }: { provider: ProxyProvider }) {
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300">
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-0.5 opacity-70', provider.accentClassName)}
      />
      <div className="flex items-center gap-3">
        <ProviderLogo provider={provider} size="md" />
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900">{provider.name}</h3>
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Sponsor
          </div>
        </div>
      </div>

      <p className="mt-3 text-sm leading-6 text-slate-600">{provider.pitch}</p>

      <div className="mt-3 space-y-2">
        {provider.promoCodes.length > 0 ? (
          provider.promoCodes.map((promo) => (
            <PromoCodeChip key={promo.code} promo={promo} providerName={provider.name} />
          ))
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            No promo code needed. Sign up directly.
          </div>
        )}
      </div>

      <div className="mt-auto pt-4">
        <a
          href={provider.url}
          target="_blank"
          rel={SPONSORED_LINK_REL}
          aria-label={`Get proxies from ${provider.name} (opens in a new tab)`}
          className={cn(
            buttonVariants({ variant: 'outline' }),
            'h-10 w-full rounded-xl font-semibold',
          )}
        >
          Get proxies
          <HugeiconsIcon icon={LinkSquare01Icon} size={14} className="ml-1.5" />
        </a>
      </div>
    </article>
  );
}

export function ProxyProviders() {
  const [providers, setProviders] = useState<ProxyProvider[]>(PROXY_PROVIDERS);
  const [collapsed, setCollapsed] = useState(false);
  const contentId = useId();

  useEffect(() => {
    setProviders(shuffleProviders(PROXY_PROVIDERS));
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1');
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  return (
    <section
      aria-labelledby={`${contentId}-title`}
      className="@container rounded-[1.75rem] border border-slate-200 bg-white p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2
            id={`${contentId}-title`}
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Need a proxy? Recommended providers
          </h2>
          <p className="text-sm leading-6 text-slate-500">
            Residential, mobile, and ISP proxies from HeadlessX sponsors.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-controls={contentId}
          aria-label={
            collapsed ? 'Show recommended proxy providers' : 'Hide recommended proxy providers'
          }
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'shrink-0 rounded-xl')}
        >
          {collapsed ? 'Show' : 'Hide'}
          <HugeiconsIcon
            icon={collapsed ? ArrowDown01Icon : ArrowUp01Icon}
            size={14}
            className="ml-1"
          />
        </button>
      </div>

      <div id={contentId} className="mt-5">
        {collapsed ? (
          <ul className="flex flex-wrap gap-2">
            {providers.map((provider) => (
              <li key={provider.id}>
                <a
                  href={provider.url}
                  target="_blank"
                  rel={SPONSORED_LINK_REL}
                  aria-label={`${provider.name} (opens in a new tab)`}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
                >
                  <ProviderLogo provider={provider} size="sm" />
                  {provider.name}
                  <HugeiconsIcon icon={LinkSquare01Icon} size={12} className="text-slate-400" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
            {providers.map((provider) => (
              <li key={provider.id} className="h-full">
                <ProviderCard provider={provider} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
