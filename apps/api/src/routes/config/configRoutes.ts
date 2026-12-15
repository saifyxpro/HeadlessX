import { Router } from 'express';
import { ConfigController } from '../../controllers/config/ConfigController';
import { ApiKeyGuard } from '../../middleware/ApiKeyGuard';
import { RequestLogger } from '../../middleware/RequestLogger';
import { RequireInternal } from '../../middleware/RequireInternal';

const router = Router();

// Middleware Stack
router.use(RequestLogger);
router.use(ApiKeyGuard);
router.use(RequireInternal);

/**
 * System Configuration Endpoints
 * Base: /api/config
 */

// GET /api/config - Get current configuration
router.get('/', ConfigController.getConfig);

// POST /api/config/proxy/test - Test current proxy configuration values
router.post('/proxy/test', ConfigController.testProxy);

// PATCH /api/config - Update configuration
router.patch('/', ConfigController.updateConfig);

export default router;
