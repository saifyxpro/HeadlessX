import { Router } from 'express';
import { ScrapeController } from '../controllers/scrape/ScrapeController';
import { ApiKeyGuard } from '../middleware/ApiKeyGuard';
import { RequestLogger } from '../middleware/RequestLogger';
import { RequireInternal } from '../middleware/RequireInternal';

const router = Router();

// Middleware Stack
// 1. Log Request Result (Finish)
// 2. Guard API Key (Start)
router.use(RequestLogger);
router.use(ApiKeyGuard);

// Scrape Endpoints
router.post('/html', ScrapeController.getHtml);
router.post('/html-js', ScrapeController.getHtmlJs);
router.post('/content', ScrapeController.gptContent);
router.post('/screenshot', ScrapeController.screenshot);

// Config Endpoints
import { ConfigController } from '../controllers/config/ConfigController';
router.get('/config', RequireInternal, ConfigController.getConfig);
router.patch('/config', RequireInternal, ConfigController.updateConfig);

// Logs & Keys
import { RequestController } from '../controllers/RequestController';
router.get('/logs', RequireInternal, RequestController.getLogs);
router.get('/api-keys', RequireInternal, RequestController.getApiKeys);
router.post('/api-keys', RequireInternal, RequestController.createApiKey);

export default router;
