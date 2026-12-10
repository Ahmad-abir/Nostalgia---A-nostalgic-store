import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  postCheckout,
  getOrders,
  getOrder,
} from '../controller/order.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/checkout', postCheckout);
router.get('/', getOrders);
router.get('/:orderId', getOrder);

export default router;