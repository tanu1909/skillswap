import { Router } from 'express';
import Notification from '../models/Notification.model.js';
import { protect } from '../middleware/auth.middleware.js';
const router = Router();
router.use(protect);
router.get('/', async (req, res, next) => {
  try {
    const recipient = req.user._id;
    const [items, unread] = await Promise.all([
      Notification.find({ recipient })
        .sort({ _id: -1 })
        .limit(40)
        .populate('actor', 'name')
        .select('-key -recipient'),
      Notification.countDocuments({ recipient, read: false }),
    ]);
    res.set('Cache-Control', 'no-store').json({ items, unread });
  } catch (e) {
    next(e);
  }
});
router.put('/read', async (req, res, next) => {
  try {
    if (!/^[a-f0-9]{24}$/.test(req.body.through)) return res.sendStatus(400);
    await Notification.updateMany(
      { recipient: req.user._id, read: false, _id: { $lte: req.body.through } },
      { $set: { read: true } },
    );
    req.app
      .get('io')
      ?.to('user:' + req.user._id)
      .emit('notifications-read');
    res.sendStatus(204);
  } catch (e) {
    next(e);
  }
});
export default router;
