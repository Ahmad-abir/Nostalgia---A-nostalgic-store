import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  getCart,
  postCartItem,
  patchCartItem,
  deleteCartItem,
} from '../controller/cart.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', getCart);
router.post('/items', postCartItem);
router.patch('/items/:productId', patchCartItem);
router.delete('/items/:productId', deleteCartItem);

export default router;