import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    type: { type: String, enum: ['booking', 'message', 'reminder', 'review', 'swap'], required: true },
    section: { type: String, enum: ['requests', 'upcoming', 'history'] },
    text: { type: String, required: true },
    key: { type: String, unique: true, sparse: true },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, expires: 30 * 86400 },
  },
  { bufferCommands: false },
);
schema.index({ recipient: 1, _id: -1 });
export default mongoose.model('Notification', schema);
