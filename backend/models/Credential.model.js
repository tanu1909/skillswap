import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  digest: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  purpose: { type: String, enum: ['refresh', 'reset', 'verify', 'calendar'], required: true },
  version: { type: Number, required: true },
  expires: { type: Date, required: true, expires: 0 },
});
export default mongoose.model('Credential', schema);
