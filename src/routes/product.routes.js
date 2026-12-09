import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import {
  getProducts,
  getProduct,
  postProduct,
  patchProduct,
} from '../controller/product.controller.js';

const router = Router();

router.get('/', getProducts);
router.get('/:identifier', getProduct);

router.post('/', requireAuth, requireRole('admin'), postProduct);
router.patch('/:id', requireAuth, requireRole('admin'), patchProduct);

export default router;