import type { NextRequest } from 'next/server';
import {
    getDashboardAuthState,
    isSameOriginRequest,
    SESSION_COOKIE_NAME,
    verifySessionToken,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

const STATE_CHANGING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

type RouteContext = {
    params: Promise<{ path?: string[] }> | { path?: string[] };
};

function getBackendApiUrl() {
    return process.env.INTERNAL_API_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim() || null;
}

function getDashboardInternalApiKey() {
    return process.env.DASHBOARD_INTERNAL_API_KEY?.trim() || null;
}

function buildBackendUrl(request: NextRequest, backendApiUrl: string, path: string[]): URL {
    const url = new URL(`/api/${path.join('/')}`, backendApiUrl);
    url.search = request.nextUrl.search;
    return url;
}

function buildForwardHeaders(request: NextRequest, dashboardInternalApiKey: string): Headers {
    const headers = new Headers(request.headers);

    headers.delete('host');
    headers.delete('connection');
    headers.delete('content-length');
    headers.delete('cookie');
    headers.delete('x-api-key');
    headers.set('x-api-key', dashboardInternalApiKey || '');

    return headers;
}

function buildResponseHeaders(upstreamHeaders: Headers): Headers {
    const headers = new Headers(upstreamHeaders);
    headers.delete('content-length');
    return headers;
}

function authorizeRequest(request: NextRequest): Response | null {
    const authState = getDashboardAuthState();

    if (authState !== 'ready') {
        return Response.json(
            {
                success: false,
                error: {
                    code: 'DASHBOARD_PASSWORD_NOT_CONFIGURED',
                    message: 'Dashboard password is not set. Run `headlessx dashboard set-password` or `headlessx init`.',
                },
            },
            { status: 503 }
        );
    }

    if (!verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value)) {
        return Response.json(
            {
                success: false,
                error: { code: 'DASHBOARD_AUTH_REQUIRED', message: 'Sign in to the HeadlessX dashboard' },
            },
            { status: 401, headers: { 'x-headlessx-auth': 'required' } }
        );
    }

    if (STATE_CHANGING_METHODS.has(request.method) && !isSameOriginRequest(request.headers)) {
        return Response.json(
            {
                success: false,
                error: { code: 'DASHBOARD_ORIGIN_MISMATCH', message: 'Cross-origin requests are not allowed' },
            },
            { status: 403 }
        );
    }

    return null;
}

async function proxyRequest(request: NextRequest, context: RouteContext): Promise<Response> {
    const authError = authorizeRequest(request);

    if (authError) {
        return authError;
    }

    const backendApiUrl = getBackendApiUrl();

    if (!backendApiUrl) {
        return Response.json(
            { success: false, error: 'INTERNAL_API_URL or NEXT_PUBLIC_API_URL is not configured' },
            { status: 500 }
        );
    }

    const dashboardInternalApiKey = getDashboardInternalApiKey();

    if (!dashboardInternalApiKey) {
        return Response.json(
            { success: false, error: 'DASHBOARD_INTERNAL_API_KEY is not configured' },
            { status: 500 }
        );
    }

    const resolvedParams = await Promise.resolve(context.params);
    const backendUrl = buildBackendUrl(request, backendApiUrl, resolvedParams.path || []);

    const init: RequestInit = {
        method: request.method,
        headers: buildForwardHeaders(request, dashboardInternalApiKey),
        cache: 'no-store',
        redirect: 'manual',
        signal: request.signal,
    };

    if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = await request.arrayBuffer();
    }

    let upstreamResponse: Response;

    try {
        upstreamResponse = await fetch(backendUrl, init);
    } catch (error) {
        return Response.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to reach backend API',
                backendUrl: backendUrl.toString(),
            },
            { status: 503 }
        );
    }

    return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers: buildResponseHeaders(upstreamResponse.headers),
    });
}

export async function GET(request: NextRequest, context: RouteContext) {
    return proxyRequest(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
    return proxyRequest(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
    return proxyRequest(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
    return proxyRequest(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
    return proxyRequest(request, context);
}
