import { Router } from 'express';
import userRoutes from './user.routes.js';
import weddingRoutes from './wedding.routes.js';
import systemRoutes from './system.routes.js';
import billingRoutes from './billing.routes.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({
    code: 200,
    status: true,
    msg: 'nhathieponline.wedding.api',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

router.get('/health', (req, res) => {
  res.json({ code: 200, status: true, msg: 'ok' });
});

router.use('/user', userRoutes);
router.use('/wedding', weddingRoutes);
router.use('/system', systemRoutes);
// Mount thêm tại /payments để có POST /api/v1/payments/sepay/webhook
// (các route cũ dưới /api/v1/user/* giữ nguyên).
router.use('/payments', billingRoutes);

export default router;
