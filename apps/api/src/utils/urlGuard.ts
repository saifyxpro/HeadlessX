import type { LookupAddress, LookupOptions } from 'node:dns';
import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { z } from 'zod';

export type UnsafeUrlErrorCode =
    | 'INVALID_URL'
    | 'UNSAFE_URL_SCHEME'
    | 'UNSAFE_URL_HOST'
    | 'URL_HOST_UNRESOLVABLE'
    | 'UNSUPPORTED_YOUTUBE_URL';

export class UnsafeUrlError extends Error {
    readonly code: UnsafeUrlErrorCode;
    readonly statusCode = 400;

    constructor(code: UnsafeUrlErrorCode, message: string) {
        super(message);
        this.name = 'UnsafeUrlError';
        this.code = code;
    }
}

export function isUnsafeUrlError(error: unknown): error is UnsafeUrlError {
    return error instanceof UnsafeUrlError;
}

const UNSAFE_URL_ERROR_CODES = new Set<string>([
    'INVALID_URL',
    'UNSAFE_URL_SCHEME',
    'UNSAFE_URL_HOST',
    'URL_HOST_UNRESOLVABLE',
    'UNSUPPORTED_YOUTUBE_URL',
]);

export function isUnsafeUrlErrorCode(code: unknown): code is UnsafeUrlErrorCode {
    return typeof code === 'string' && UNSAFE_URL_ERROR_CODES.has(code);
}

const ALLOWED_NAVIGATION_PROTOCOLS = new Set(['http:', 'https:']);

const ipv4BlockList = new BlockList();
ipv4BlockList.addSubnet('0.0.0.0', 8, 'ipv4');
ipv4BlockList.addSubnet('10.0.0.0', 8, 'ipv4');
ipv4BlockList.addSubnet('100.64.0.0', 10, 'ipv4');
ipv4BlockList.addSubnet('127.0.0.0', 8, 'ipv4');
ipv4BlockList.addSubnet('169.254.0.0', 16, 'ipv4');
ipv4BlockList.addSubnet('172.16.0.0', 12, 'ipv4');
ipv4BlockList.addSubnet('192.0.0.0', 24, 'ipv4');
ipv4BlockList.addSubnet('192.168.0.0', 16, 'ipv4');
ipv4BlockList.addSubnet('198.18.0.0', 15, 'ipv4');
ipv4BlockList.addSubnet('224.0.0.0', 4, 'ipv4');
ipv4BlockList.addSubnet('240.0.0.0', 4, 'ipv4');
ipv4BlockList.addAddress('255.255.255.255', 'ipv4');

const ipv6BlockList = new BlockList();
ipv6BlockList.addAddress('::', 'ipv6');
ipv6BlockList.addAddress('::1', 'ipv6');
ipv6BlockList.addSubnet('fc00::', 7, 'ipv6');
ipv6BlockList.addSubnet('fe80::', 10, 'ipv6');
ipv6BlockList.addSubnet('ff00::', 8, 'ipv6');

export function isPrivateNetworkAllowed(): boolean {
    const value = process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK?.trim().toLowerCase();
    return value === 'true' || value === '1';
}

function stripBrackets(host: string) {
    return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}

function parseIpv6(address: string): number[] | null {
    let input = address;
    const zoneIndex = input.indexOf('%');
    if (zoneIndex !== -1) {
        input = input.slice(0, zoneIndex);
    }

    let tail: number[] = [];
    const lastColon = input.lastIndexOf(':');
    const lastSegment = input.slice(lastColon + 1);
    if (lastSegment.includes('.')) {
        if (isIP(lastSegment) !== 4) {
            return null;
        }
        const octets = lastSegment.split('.').map(Number);
        tail = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
        input = `${input.slice(0, lastColon + 1)}${tail.length ? '0:0' : ''}`;
    }

    const halves = input.split('::');
    if (halves.length > 2) {
        return null;
    }

    const parseGroups = (part: string) => (part === '' ? [] : part.split(':').map((group) => Number.parseInt(group, 16)));
    const head = parseGroups(halves[0]);
    const rest = halves.length === 2 ? parseGroups(halves[1]) : [];
    const missing = 8 - head.length - rest.length;
    if (missing < 0 || (halves.length === 1 && missing !== 0)) {
        return null;
    }

    const groups = [...head, ...new Array(halves.length === 2 ? missing : 0).fill(0), ...rest];
    if (tail.length) {
        groups[6] = tail[0];
        groups[7] = tail[1];
    }

    if (groups.length !== 8 || groups.some((group) => Number.isNaN(group) || group < 0 || group > 0xffff)) {
        return null;
    }

    return groups;
}

function groupsToIpv4(high: number, low: number) {
    return `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`;
}

function embeddedIpv4(groups: number[]): string | null {
    const firstFiveZero = groups.slice(0, 5).every((group) => group === 0);

    if (firstFiveZero && groups[5] === 0xffff) {
        return groupsToIpv4(groups[6], groups[7]);
    }

    if (firstFiveZero && groups[5] === 0) {
        const isUnspecifiedOrLoopback = groups[6] === 0 && (groups[7] === 0 || groups[7] === 1);
        if (!isUnspecifiedOrLoopback) {
            return groupsToIpv4(groups[6], groups[7]);
        }
    }

    if (groups[0] === 0x64 && groups[1] === 0xff9b && groups.slice(2, 6).every((group) => group === 0)) {
        return groupsToIpv4(groups[6], groups[7]);
    }

    if (groups[0] === 0x2002) {
        return groupsToIpv4(groups[1], groups[2]);
    }

    return null;
}

export function isBlockedAddress(ip: string): boolean {
    const address = stripBrackets(ip.trim());
    const family = isIP(address);

    if (family === 4) {
        return ipv4BlockList.check(address, 'ipv4');
    }

    if (family === 6) {
        const groups = parseIpv6(address);
        if (!groups) {
            return true;
        }

        const mapped = embeddedIpv4(groups);
        if (mapped) {
            return ipv4BlockList.check(mapped, 'ipv4');
        }

        const normalized = groups.map((group) => group.toString(16)).join(':');
        return ipv6BlockList.check(normalized, 'ipv6');
    }

    return true;
}

export function normalizeHostname(hostname: string) {
    return stripBrackets(hostname.trim().toLowerCase()).replace(/\.+$/, '');
}

export function isLocalHostname(hostname: string) {
    const normalized = normalizeHostname(hostname);
    return normalized === 'localhost' || normalized.endsWith('.localhost') || normalized === '';
}

function parseUrl(rawUrl: string | URL): URL {
    if (rawUrl instanceof URL) {
        return rawUrl;
    }

    try {
        return new URL(rawUrl);
    } catch {
        throw new UnsafeUrlError('INVALID_URL', 'URL is not valid');
    }
}

function assertAllowedScheme(url: URL) {
    if (!ALLOWED_NAVIGATION_PROTOCOLS.has(url.protocol)) {
        throw new UnsafeUrlError(
            'UNSAFE_URL_SCHEME',
            `URL scheme "${url.protocol.replace(/:$/, '')}" is not allowed; only http and https are supported`
        );
    }
}

function blockedHostError(hostname: string) {
    return new UnsafeUrlError(
        'UNSAFE_URL_HOST',
        `Target host "${hostname}" resolves to a private or internal network address. Set HEADLESSX_ALLOW_PRIVATE_NETWORK=true to allow internal targets.`
    );
}

export function assertSafeUrlSync(rawUrl: string | URL): URL {
    const url = parseUrl(rawUrl);
    assertAllowedScheme(url);

    if (isPrivateNetworkAllowed()) {
        return url;
    }

    const hostname = normalizeHostname(url.hostname);
    if (isLocalHostname(hostname)) {
        throw blockedHostError(hostname || url.hostname);
    }

    if (isIP(hostname) !== 0 && isBlockedAddress(hostname)) {
        throw blockedHostError(hostname);
    }

    return url;
}

export async function assertSafeUrl(rawUrl: string | URL): Promise<URL> {
    const url = assertSafeUrlSync(rawUrl);

    if (isPrivateNetworkAllowed()) {
        return url;
    }

    const hostname = normalizeHostname(url.hostname);
    if (isIP(hostname) !== 0) {
        return url;
    }

    let addresses: LookupAddress[];
    try {
        addresses = await dnsLookup(hostname, { all: true, verbatim: true });
    } catch {
        throw new UnsafeUrlError('URL_HOST_UNRESOLVABLE', `Target host "${hostname}" could not be resolved`);
    }

    if (addresses.length === 0) {
        throw new UnsafeUrlError('URL_HOST_UNRESOLVABLE', `Target host "${hostname}" could not be resolved`);
    }

    if (addresses.some((entry) => isBlockedAddress(entry.address))) {
        throw blockedHostError(hostname);
    }

    return url;
}

export async function isSafeUrl(rawUrl: string | URL): Promise<boolean> {
    try {
        await assertSafeUrl(rawUrl);
        return true;
    } catch {
        return false;
    }
}

export function isSafeUrlSync(rawUrl: string | URL): boolean {
    try {
        assertSafeUrlSync(rawUrl);
        return true;
    } catch {
        return false;
    }
}

type LookupCallback = (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number
) => void;

export function createSafeLookup(): LookupFunction {
    return ((hostname: string, options: LookupOptions | number | LookupCallback, maybeCallback?: LookupCallback) => {
        const callback = (typeof options === 'function' ? options : maybeCallback) as LookupCallback;
        const lookupOptions: LookupOptions = typeof options === 'function'
            ? {}
            : typeof options === 'number'
                ? { family: options }
                : (options ?? {});

        dnsLookup(hostname, { ...lookupOptions, all: true })
            .then((addresses) => {
                if (addresses.length === 0) {
                    const error: NodeJS.ErrnoException = new Error(`getaddrinfo ENOTFOUND ${hostname}`);
                    error.code = 'ENOTFOUND';
                    callback(error, '', undefined);
                    return;
                }

                if (!isPrivateNetworkAllowed() && addresses.some((entry) => isBlockedAddress(entry.address))) {
                    const error: NodeJS.ErrnoException = blockedHostError(hostname);
                    error.code = 'UNSAFE_URL_HOST';
                    callback(error, '', undefined);
                    return;
                }

                if (lookupOptions.all) {
                    callback(null, addresses);
                    return;
                }

                callback(null, addresses[0].address, addresses[0].family);
            })
            .catch((error: NodeJS.ErrnoException) => {
                callback(error, '', undefined);
            });
    }) as LookupFunction;
}

function hasHttpScheme(value: string) {
    try {
        return ALLOWED_NAVIGATION_PROTOCOLS.has(new URL(value).protocol);
    } catch {
        return false;
    }
}

export const safeHttpUrl = z.string().url().refine(hasHttpScheme, {
    message: 'URL must use the http or https scheme',
});

const BROWSER_PASSTHROUGH_PROTOCOLS = new Set(['data:', 'blob:', 'about:']);
const HOST_CACHE_TTL_MS = 60_000;
const HOST_CACHE_MAX_ENTRIES = 500;
const hostSafetyCache = new Map<string, { safe: boolean; expiresAt: number }>();

async function isHostnameSafeCached(hostname: string): Promise<boolean> {
    const now = Date.now();
    const cached = hostSafetyCache.get(hostname);
    if (cached && cached.expiresAt > now) {
        return cached.safe;
    }

    let safe = true;
    try {
        const addresses = await dnsLookup(hostname, { all: true, verbatim: true });
        safe = !addresses.some((entry) => isBlockedAddress(entry.address));
    } catch {
        safe = true;
    }

    if (hostSafetyCache.size >= HOST_CACHE_MAX_ENTRIES) {
        const oldestKey = hostSafetyCache.keys().next().value;
        if (oldestKey !== undefined) {
            hostSafetyCache.delete(oldestKey);
        }
    }
    hostSafetyCache.set(hostname, { safe, expiresAt: now + HOST_CACHE_TTL_MS });
    return safe;
}

export function isBrowserRequestAllowedSync(rawUrl: string): boolean {
    let url: URL;
    try {
        url = new URL(rawUrl);
    } catch {
        return false;
    }

    if (BROWSER_PASSTHROUGH_PROTOCOLS.has(url.protocol)) {
        return true;
    }

    return isSafeUrlSync(url);
}

export async function isBrowserRequestAllowed(rawUrl: string): Promise<boolean> {
    if (!isBrowserRequestAllowedSync(rawUrl)) {
        return false;
    }

    const url = new URL(rawUrl);
    if (BROWSER_PASSTHROUGH_PROTOCOLS.has(url.protocol) || isPrivateNetworkAllowed()) {
        return true;
    }

    const hostname = normalizeHostname(url.hostname);
    if (isIP(hostname) !== 0) {
        return true;
    }

    return isHostnameSafeCached(hostname);
}

const YOUTUBE_HOSTNAMES = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
]);

export function isAllowedYoutubeUrl(rawUrl: string): boolean {
    try {
        const url = new URL(rawUrl);
        if (!ALLOWED_NAVIGATION_PROTOCOLS.has(url.protocol)) {
            return false;
        }
        if (url.username || url.password) {
            return false;
        }
        if (url.port && url.port !== '80' && url.port !== '443') {
            return false;
        }
        return YOUTUBE_HOSTNAMES.has(normalizeHostname(url.hostname));
    } catch {
        return false;
    }
}

export function assertYoutubeUrl(rawUrl: string): void {
    if (!isAllowedYoutubeUrl(rawUrl)) {
        throw new UnsafeUrlError(
            'UNSUPPORTED_YOUTUBE_URL',
            'Only YouTube URLs (youtube.com, youtu.be, youtube-nocookie.com) are supported'
        );
    }
}

const RECAPTCHA_IMAGE_HOST_SUFFIXES = ['google.com', 'gstatic.com', 'recaptcha.net'];

export function resolveRecaptchaImageUrl(src: string, baseUrl?: string): string | null {
    try {
        const url = new URL(src, baseUrl);
        if (url.protocol !== 'https:') {
            return null;
        }
        const hostname = normalizeHostname(url.hostname);
        const allowed = RECAPTCHA_IMAGE_HOST_SUFFIXES.some(
            (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`)
        );
        return allowed ? url.toString() : null;
    } catch {
        return null;
    }
}

export function describeUnsafeUrlError(error: UnsafeUrlError) {
    return { success: false as const, error: { code: error.code, message: error.message } };
}
