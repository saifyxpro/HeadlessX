import type { LookupAddress } from 'node:dns';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const dnsRecords: Record<string, LookupAddress[]> = {
    'public.example': [{ address: '93.184.215.14', family: 4 }],
    'private.example': [{ address: '10.0.0.7', family: 4 }],
    'mixed.example': [
        { address: '93.184.215.14', family: 4 },
        { address: '127.0.0.1', family: 4 },
    ],
    'metadata.example': [{ address: '169.254.169.254', family: 4 }],
    'v6private.example': [{ address: 'fd00::1', family: 6 }],
};

vi.mock('node:dns/promises', () => {
    const lookup = vi.fn(async (hostname: string) => {
        const records = dnsRecords[hostname];
        if (!records) {
            const error = new Error(`getaddrinfo ENOTFOUND ${hostname}`) as NodeJS.ErrnoException;
            error.code = 'ENOTFOUND';
            throw error;
        }
        return records;
    });
    return { lookup, default: { lookup } };
});

const {
    UnsafeUrlError,
    assertSafeUrl,
    assertSafeUrlSync,
    assertYoutubeUrl,
    createSafeLookup,
    isAllowedYoutubeUrl,
    isBlockedAddress,
    isBrowserRequestAllowed,
    isPrivateNetworkAllowed,
    resolveRecaptchaImageUrl,
    safeHttpUrl,
} = await import('../utils/urlGuard');

async function expectUnsafe(url: string, code: string) {
    await expect(assertSafeUrl(url)).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl(url)).rejects.toMatchObject({ code });
}

beforeEach(() => {
    delete process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK;
});

afterEach(() => {
    delete process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK;
});

describe('isBlockedAddress', () => {
    it.each([
        '0.0.0.0',
        '10.1.2.3',
        '100.64.0.1',
        '127.0.0.1',
        '169.254.169.254',
        '172.16.0.1',
        '172.31.255.255',
        '192.0.0.8',
        '192.168.1.1',
        '198.18.0.1',
        '224.0.0.1',
        '240.0.0.1',
        '255.255.255.255',
        '::',
        '::1',
        'fc00::1',
        'fd12:3456::1',
        'fe80::1',
        'ff02::1',
        '::ffff:127.0.0.1',
        '::ffff:7f00:1',
        '::ffff:a9fe:a9fe',
        '::127.0.0.1',
        '64:ff9b::a00:1',
        '2002:c0a8:101::1',
        '[::1]',
    ])('blocks %s', (ip) => {
        expect(isBlockedAddress(ip)).toBe(true);
    });

    it.each(['93.184.215.14', '8.8.8.8', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])(
        'allows %s',
        (ip) => {
            expect(isBlockedAddress(ip)).toBe(false);
        }
    );
});

describe('assertSafeUrl', () => {
    it.each(['file:///etc/passwd', 'ftp://example.com/file', 'javascript:alert(1)', 'data:text/html,hi', 'gopher://x'])(
        'rejects non-http scheme %s',
        async (url) => {
            await expectUnsafe(url, 'UNSAFE_URL_SCHEME');
        }
    );

    it.each([
        'http://127.0.0.1',
        'http://localhost:8080/',
        'http://foo.localhost/',
        'http://LOCALHOST./',
        'http://169.254.169.254/latest/meta-data',
        'http://[::1]/',
        'http://[::ffff:127.0.0.1]/',
        'http://2130706433/',
        'http://0x7f.1/',
        'http://0177.0.0.1/',
        'http://0/',
        'http://10.0.0.5',
        'http://192.168.1.1',
        'https://[fe80::1]/',
    ])('rejects internal target %s', async (url) => {
        await expectUnsafe(url, 'UNSAFE_URL_HOST');
    });

    it('allows a public IP literal', async () => {
        await expect(assertSafeUrl('http://93.184.215.14/')).resolves.toBeInstanceOf(URL);
    });

    it('allows a hostname resolving to a public address', async () => {
        const url = await assertSafeUrl('https://public.example/path');
        expect(url.hostname).toBe('public.example');
    });

    it.each(['http://private.example/', 'http://mixed.example/', 'http://metadata.example/', 'http://v6private.example/'])(
        'rejects hostname resolving to a private address: %s',
        async (url) => {
            await expectUnsafe(url, 'UNSAFE_URL_HOST');
        }
    );

    it('rejects unresolvable hosts', async () => {
        await expectUnsafe('http://does-not-exist.example/', 'URL_HOST_UNRESOLVABLE');
    });

    it('rejects invalid URLs', async () => {
        await expectUnsafe('not a url', 'INVALID_URL');
    });

    it('allows private targets with the opt-in but still blocks file://', async () => {
        process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';
        expect(isPrivateNetworkAllowed()).toBe(true);
        await expect(assertSafeUrl('http://127.0.0.1:8090/health')).resolves.toBeInstanceOf(URL);
        await expect(assertSafeUrl('http://private.example/')).resolves.toBeInstanceOf(URL);
        await expect(assertSafeUrl('http://localhost/')).resolves.toBeInstanceOf(URL);
        await expectUnsafe('file:///etc/passwd', 'UNSAFE_URL_SCHEME');
    });

    it('accepts "1" as opt-in value and ignores other values', () => {
        process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = '1';
        expect(isPrivateNetworkAllowed()).toBe(true);
        process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'yes';
        expect(isPrivateNetworkAllowed()).toBe(false);
    });

    it('sync check rejects literals without DNS', () => {
        expect(() => assertSafeUrlSync('http://127.0.0.1/')).toThrow(UnsafeUrlError);
        expect(() => assertSafeUrlSync('https://private.example/')).not.toThrow();
    });
});

describe('safeHttpUrl schema', () => {
    it('accepts http and https', () => {
        expect(safeHttpUrl.safeParse('https://example.com').success).toBe(true);
        expect(safeHttpUrl.safeParse('http://example.com').success).toBe(true);
    });

    it('rejects other schemes', () => {
        expect(safeHttpUrl.safeParse('file:///etc/passwd').success).toBe(false);
        expect(safeHttpUrl.safeParse('ftp://example.com').success).toBe(false);
        expect(safeHttpUrl.safeParse('javascript:alert(1)').success).toBe(false);
    });
});

describe('createSafeLookup', () => {
    const runLookup = (hostname: string, options: object) =>
        new Promise<{ error: NodeJS.ErrnoException | null; address: unknown; family?: number }>((resolve) => {
            const lookup = createSafeLookup();
            lookup(hostname, options, (error, address, family) => resolve({ error, address, family }));
        });

    it('rejects hosts resolving to private addresses', async () => {
        const result = await runLookup('private.example', {});
        expect(result.error).toBeInstanceOf(UnsafeUrlError);
    });

    it('rejects when any resolved address is private', async () => {
        const result = await runLookup('mixed.example', { all: true });
        expect(result.error).toBeInstanceOf(UnsafeUrlError);
    });

    it('returns a single address for public hosts', async () => {
        const result = await runLookup('public.example', {});
        expect(result.error).toBeNull();
        expect(result.address).toBe('93.184.215.14');
        expect(result.family).toBe(4);
    });

    it('returns all addresses when requested', async () => {
        const result = await runLookup('public.example', { all: true });
        expect(result.error).toBeNull();
        expect(result.address).toEqual([{ address: '93.184.215.14', family: 4 }]);
    });

    it('passes private addresses through when opt-in is enabled', async () => {
        process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';
        const result = await runLookup('private.example', {});
        expect(result.error).toBeNull();
        expect(result.address).toBe('10.0.0.7');
    });
});

describe('isBrowserRequestAllowed', () => {
    it('allows data/blob/about and public hosts', async () => {
        expect(await isBrowserRequestAllowed('data:image/png;base64,AAAA')).toBe(true);
        expect(await isBrowserRequestAllowed('about:blank')).toBe(true);
        expect(await isBrowserRequestAllowed('https://public.example/app.js')).toBe(true);
    });

    it('blocks file, internal literals and privately resolving hosts', async () => {
        expect(await isBrowserRequestAllowed('file:///etc/passwd')).toBe(false);
        expect(await isBrowserRequestAllowed('http://127.0.0.1:38473/api/health')).toBe(false);
        expect(await isBrowserRequestAllowed('http://localhost/')).toBe(false);
        expect(await isBrowserRequestAllowed('http://metadata.example/')).toBe(false);
    });
});

describe('YouTube allowlist', () => {
    it.each([
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://youtube.com/shorts/abc',
        'https://m.youtube.com/watch?v=abc',
        'https://music.youtube.com/watch?v=abc',
        'https://youtu.be/dQw4w9WgXcQ',
        'https://www.youtube-nocookie.com/embed/abc',
        'http://youtube-nocookie.com/embed/abc',
    ])('accepts %s', (url) => {
        expect(isAllowedYoutubeUrl(url)).toBe(true);
        expect(() => assertYoutubeUrl(url)).not.toThrow();
    });

    it.each([
        'http://yt-engine:8090/health',
        'http://127.0.0.1/watch?v=abc',
        'https://youtube.com.evil.example/watch',
        'https://evilyoutube.com/watch',
        'https://gaming.youtube.com/watch',
        'file:///etc/passwd',
        'https://user:pass@youtube.com/watch',
        'https://youtube.com:8443/watch',
        'not a url',
    ])('rejects %s', (url) => {
        expect(isAllowedYoutubeUrl(url)).toBe(false);
        expect(() => assertYoutubeUrl(url)).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_YOUTUBE_URL' }));
    });
});

describe('resolveRecaptchaImageUrl', () => {
    const frameUrl = 'https://www.google.com/recaptcha/api2/bframe?k=abc';

    it('allows Google reCAPTCHA image hosts', () => {
        expect(resolveRecaptchaImageUrl('/recaptcha/api2/payload?p=1', frameUrl)).toBe(
            'https://www.google.com/recaptcha/api2/payload?p=1'
        );
        expect(resolveRecaptchaImageUrl('https://www.gstatic.com/recaptcha/img.png')).not.toBeNull();
        expect(resolveRecaptchaImageUrl('https://www.recaptcha.net/recaptcha/api2/payload')).not.toBeNull();
    });

    it('rejects other hosts and schemes', () => {
        expect(resolveRecaptchaImageUrl('http://www.google.com/payload')).toBeNull();
        expect(resolveRecaptchaImageUrl('http://169.254.169.254/latest/meta-data')).toBeNull();
        expect(resolveRecaptchaImageUrl('https://google.com.evil.example/x')).toBeNull();
        expect(resolveRecaptchaImageUrl('file:///etc/passwd')).toBeNull();
    });
});
