import { Router } from "express";
import {requireAuth} from '../middleware/auth.middleware.js'
import {
  patchMe,
  getMyAddresses,
  postMyAddress,
  patchMyAddress,
  removeMyAddress,
} from '../controllers/user.controller.js';

const router = Router();
router.use(requireAuth);
router.patch('/me', patchMe);

router.get('/me/addresses', getMyAddresses);
router.post('/me/addresses' , postMyAddress);
router.patch('/me/addresses/:addressId' ,patchMyAddress);
router.delete('/me/addresses/:addressId' , removeMyAddress);

export default router;
