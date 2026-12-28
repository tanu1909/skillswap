import express from 'express';
import {
  registerUser,
  loginUser,
  refresh,
  logout,
  forgot,
  resend,
  redeem,
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.middleware.js';
const router = express.Router();
const run = (fn) => (req, res, next) => fn(req, res).catch(next);
router.post('/register', run(registerUser));
router.post('/login', run(loginUser));
router.post('/refresh', run(refresh));
router.post('/logout', run(logout));
router.post('/forgot', run(forgot));
router.post('/resend', protect, run(resend));
router.post('/reset', run(redeem));
router.post('/verify', run(redeem));
export default router;
