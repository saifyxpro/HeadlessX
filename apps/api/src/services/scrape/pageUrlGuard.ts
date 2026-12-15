import type { Page, Request } from 'playwright-core';
import { assertSafeUrl, isBrowserRequestAllowed, UnsafeUrlError } from '../../utils/urlGuard';

type GotoOptions = Parameters<Page['goto']>[1];

export interface PageUrlGuard {
    assertPageSafe(): Promise<void>;
    goto(url: string, options?: GotoOptions): ReturnType<Page['goto']>;
}

function describeBlockedTarget(rawUrl: string) {
    try {
        const url = new URL(rawUrl);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.host : url.protocol;
    } catch {
        return 'invalid URL';
    }
}

function isMainFrameNavigation(page: Page, request: Request) {
    try {
        return request.isNavigationRequest() && request.frame() === page.mainFrame();
    } catch {
        return false;
    }
}

async function isAllowed(rawUrl: string) {
    try {
        return await isBrowserRequestAllowed(rawUrl);
    } catch {
        return false;
    }
}

export async function installPageUrlGuard(page: Page): Promise<PageUrlGuard> {
    let violation: UnsafeUrlError | null = null;
    const pendingChecks = new Set<Promise<void>>();

    const recordViolation = (rawUrl: string) => {
        violation ??= new UnsafeUrlError(
            'UNSAFE_URL_HOST',
            `Blocked browser navigation to a disallowed or internal target (${describeBlockedTarget(rawUrl)})`
        );
    };

    await page.route('**/*', async (route) => {
        const request = route.request();
        const url = request.url();

        if (!(await isAllowed(url))) {
            if (isMainFrameNavigation(page, request)) {
                recordViolation(url);
            }
            await route.abort('blockedbyclient').catch(() => undefined);
            return;
        }

        await route.fallback().catch(() => undefined);
    });

    page.on('request', (request) => {
        if (!request.redirectedFrom()) {
            return;
        }

        const url = request.url();
        const check = isAllowed(url).then((allowed) => {
            if (!allowed) {
                recordViolation(url);
            }
        });
        pendingChecks.add(check);
        void check.finally(() => pendingChecks.delete(check));
    });

    const assertPageSafe = async () => {
        if (pendingChecks.size > 0) {
            await Promise.all(Array.from(pendingChecks));
        }

        if (violation) {
            throw violation;
        }

        const currentUrl = page.url();
        if (currentUrl && currentUrl !== 'about:blank') {
            await assertSafeUrl(currentUrl);
        }
    };

    return {
        assertPageSafe,
        async goto(url, options) {
            await assertSafeUrl(url);

            let response: Awaited<ReturnType<Page['goto']>>;
            try {
                response = await page.goto(url, options);
            } catch (error) {
                if (violation) {
                    throw violation;
                }
                throw error;
            }

            await assertPageSafe();
            return response;
        },
    };
}
