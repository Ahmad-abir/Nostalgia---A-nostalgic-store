import { Router } from 'express';
import { getMe, login, register } from '../controller/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.post('/register',register);
router.post('/login',login);
router.get('/me',requireAuth,getMe);

export default router;
