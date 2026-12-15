import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { RequireInternal } from '../middleware/RequireInternal';

function createResponse() {
    const res = {
        status: vi.fn(),
        json: vi.fn(),
    };
    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    return res;
}

describe('RequireInternal', () => {
    it.each([undefined, false])('responds 403 when isInternal is %s', (isInternal) => {
        const req = { isInternal, apiKeyId: 'key-1' } as unknown as Request;
        const res = createResponse();
        const next = vi.fn() as unknown as NextFunction;

        RequireInternal(req, res as unknown as Response, next);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            error: {
                code: 'ADMIN_ACCESS_REQUIRED',
                message: 'This endpoint is restricted to the HeadlessX dashboard',
            },
        });
    });

    it('calls next for internal dashboard requests', () => {
        const req = { isInternal: true } as unknown as Request;
        const res = createResponse();
        const next = vi.fn() as unknown as NextFunction;

        RequireInternal(req, res as unknown as Response, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
    });
});
