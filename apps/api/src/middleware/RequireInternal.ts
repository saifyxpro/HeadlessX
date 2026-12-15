import type { NextFunction, Request, Response } from 'express';

export const RequireInternal = (req: Request, res: Response, next: NextFunction) => {
    if (req.isInternal !== true) {
        return res.status(403).json({
            success: false,
            error: {
                code: 'ADMIN_ACCESS_REQUIRED',
                message: 'This endpoint is restricted to the HeadlessX dashboard',
            },
        });
    }

    next();
};
