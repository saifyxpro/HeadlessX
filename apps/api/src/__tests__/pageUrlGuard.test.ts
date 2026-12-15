import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Page } from 'playwright-core';

vi.mock('node:dns/promises', () => {
    const lookup = vi.fn(async (hostname: string) => {
        if (hostname === 'internal.example') {
            return [{ address: '10.0.0.9', family: 4 }];
        }
        return [{ address: '93.184.215.14', family: 4 }];
    });
    return { lookup, default: { lookup } };
});

const { installPageUrlGuard } = await import('../services/scrape/pageUrlGuard');
const { UnsafeUrlError } = await import('../utils/urlGuard');

type RouteHandler = (route: unknown) => Promise<void>;
type RequestListener = (request: unknown) => void;

function createFakePage() {
    const mainFrame = {};
    let routeHandler: RouteHandler | null = null;
    let requestListener: RequestListener | null = null;
    let currentUrl = 'about:blank';

    const page = {
        mainFrame: () => mainFrame,
        url: () => currentUrl,
        route: vi.fn(async (_pattern: string, handler: RouteHandler) => {
            routeHandler = handler;
        }),
        on: vi.fn((event: string, listener: RequestListener) => {
            if (event === 'request') {
                requestListener = listener;
            }
        }),
        goto: vi.fn(async (url: string) => {
            currentUrl = url;
            return null;
        }),
    };

    const fakeRequest = (url: string, options: { navigation?: boolean; redirectedFrom?: unknown } = {}) => ({
        url: () => url,
        isNavigationRequest: () => options.navigation ?? false,
        frame: () => mainFrame,
        redirectedFrom: () => options.redirectedFrom ?? null,
    });

    const runRoute = async (url: string, navigation = false) => {
        const route = {
            request: () => fakeRequest(url, { navigation }),
            abort: vi.fn(async () => undefined),
            fallback: vi.fn(async () => undefined),
        };
        await routeHandler?.(route);
        return route;
    };

    return {
        page: page as unknown as Page,
        raw: page,
        runRoute,
        emitRequest: (url: string, redirectedFrom?: unknown) => requestListener?.(fakeRequest(url, { redirectedFrom })),
        setUrl: (url: string) => {
            currentUrl = url;
        },
    };
}

beforeEach(() => {
    delete process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK;
});

describe('installPageUrlGuard', () => {
    it('continues public requests and aborts internal ones', async () => {
        const fake = createFakePage();
        await installPageUrlGuard(fake.page);

        const publicRoute = await fake.runRoute('https://public.example/app.js');
        expect(publicRoute.fallback).toHaveBeenCalledOnce();
        expect(publicRoute.abort).not.toHaveBeenCalled();

        for (const url of ['http://127.0.0.1/', 'http://internal.example/', 'file:///etc/passwd']) {
            const route = await fake.runRoute(url);
            expect(route.abort).toHaveBeenCalledWith('blockedbyclient');
            expect(route.fallback).not.toHaveBeenCalled();
        }
    });

    it('rejects unsafe goto targets before navigating', async () => {
        const fake = createFakePage();
        const guard = await installPageUrlGuard(fake.page);

        await expect(guard.goto('file:///etc/passwd')).rejects.toBeInstanceOf(UnsafeUrlError);
        await expect(guard.goto('http://169.254.169.254/')).rejects.toBeInstanceOf(UnsafeUrlError);
        expect(fake.raw.goto).not.toHaveBeenCalled();
    });

    it('fails when the final URL is unsafe', async () => {
        const fake = createFakePage();
        const guard = await installPageUrlGuard(fake.page);

        fake.raw.goto.mockImplementationOnce(async () => {
            fake.setUrl('http://internal.example/admin');
            return null;
        });

        await expect(guard.goto('https://public.example/')).rejects.toMatchObject({ code: 'UNSAFE_URL_HOST' });
    });

    it('fails when a redirect targeted an internal host', async () => {
        const fake = createFakePage();
        const guard = await installPageUrlGuard(fake.page);

        await guard.goto('https://public.example/');
        fake.emitRequest('http://10.0.0.1/secret', {});

        await expect(guard.assertPageSafe()).rejects.toBeInstanceOf(UnsafeUrlError);
    });

    it('surfaces a blocked main-frame navigation as UnsafeUrlError', async () => {
        const fake = createFakePage();
        const guard = await installPageUrlGuard(fake.page);

        fake.raw.goto.mockImplementationOnce(async () => {
            await fake.runRoute('http://internal.example/', true);
            throw new Error('NS_ERROR_FAILURE');
        });

        await expect(guard.goto('https://public.example/')).rejects.toBeInstanceOf(UnsafeUrlError);
    });

    it('allows internal hosts with the opt-in but keeps blocking file://', async () => {
        process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';
        const fake = createFakePage();
        const guard = await installPageUrlGuard(fake.page);

        const route = await fake.runRoute('http://127.0.0.1:8090/health');
        expect(route.fallback).toHaveBeenCalledOnce();
        await expect(guard.goto('http://127.0.0.1:8090/health')).resolves.toBeNull();
        await expect(guard.goto('file:///etc/passwd')).rejects.toMatchObject({ code: 'UNSAFE_URL_SCHEME' });
    });
});
