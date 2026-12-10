import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import {
  getProductMediaList,
  getProductMediaItem,
  postProductMedia,
  patchProductMedia,
  deleteProductMediaItem,
} from '../controller/productMedia.controller.js';

const router = Router({ mergeParams: true });

router.get('/', getProductMediaList);
router.get('/:mediaId', getProductMediaItem);

router.post('/', requireAuth, requireRole('admin'), postProductMedia);
router.patch('/:mediaId', requireAuth, requireRole('admin'), patchProductMedia);
router.delete('/:mediaId', requireAuth, requireRole('admin'), deleteProductMediaItem);

export default router;