import { Router } from 'express';
import { DashboardController } from '../../controllers/dashboard/DashboardController';
import { ApiKeyGuard } from '../../middleware/ApiKeyGuard';
import { RequestLogger } from '../../middleware/RequestLogger';
import { RequireInternal } from '../../middleware/RequireInternal';

const router = Router();

router.use(RequestLogger);
router.use(ApiKeyGuard);
router.use(RequireInternal);

// Get dashboard stats
router.get('/stats', DashboardController.getStats);

export default router;
