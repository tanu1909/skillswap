import Message from '../models/Message.model.js';

export const getChatHistory = async (req, res) => {
  const { counterpartId } = req.params;
  const { before } = req.query;
  const valid = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
  if (!valid(counterpartId) || (before !== undefined && !valid(before))) {
    return res.status(400).json({ message: 'Invalid conversation or cursor' });
  }

  const query = { chatRoomId: [String(req.user._id), counterpartId].sort().join('_') };
  if (before) query._id = { $lt: before };
  try {
    const page = await Message.find(query).sort({ _id: -1 }).limit(31).lean();
    const messages = page.slice(0, 30).reverse();
    res.json({ messages, nextCursor: page.length > 30 ? messages[0]._id : null });
  } catch {
    res.status(500).json({ message: 'Unable to load messages' });
  }
};
