import { Router, Request, Response } from 'express';
import { ApiKeyGuard } from '../../middleware/ApiKeyGuard';
import { RequestLogger } from '../../middleware/RequestLogger';
import { RequireInternal } from '../../middleware/RequireInternal';
import { GoogleSerpController } from '../../controllers/scrape/GoogleSerpController';

const router = Router();

// Middleware Stack
router.use(RequestLogger);
router.use(ApiKeyGuard);

/**
 * Google AI Search operator endpoints
 * Base: /api/operators/google/ai-search
 */

router.post('/search', GoogleSerpController.search);
router.get('/stream', GoogleSerpController.searchStream);
router.get('/status', GoogleSerpController.getStatus);
router.get('/cookies/status', GoogleSerpController.getCookieStatus);
router.post('/cookies/build', RequireInternal, GoogleSerpController.buildCookies);
router.post('/cookies/stop', RequireInternal, GoogleSerpController.stopCookies);


export default router;
