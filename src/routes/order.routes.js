import { Router } from 'express';
import { requireAuth,requireRole } from '../middleware/auth.middleware.js';
import {
  postCheckout,
  getOrders,
  getOrder,
  postCancelOrder,
  patchOrderStatus
} from '../controller/order.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/checkout', postCheckout);
router.get('/', getOrders);
router.get('/:orderId', getOrder);
router.post('/:orderId/cancel', postCancelOrder);
router.patch('/:orderId/status', requireRole('admin'), patchOrderStatus);

export default router;