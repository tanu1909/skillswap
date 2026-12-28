import express from 'express';
import { searchUsersBySkill, getUserProfile, updateMyProfile, getMatches, changePassword } from '../controllers/user.controller.js';
import { protect, optionalAuth } from '../middleware/auth.middleware.js';

const router = express.Router();

router.get('/search', optionalAuth, searchUsersBySkill);
router.get('/matches', protect, getMatches);
router.put('/me', protect, updateMyProfile);
router.post('/me/change-password', protect, changePassword);
router.get('/:id', getUserProfile);


export default router;
