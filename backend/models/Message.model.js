import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({

chatRoomId: {
      type: String, //sorted alphabetically 
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
  },

 {timestamps:true});


messageSchema.index({ chatRoomId: 1, _id: -1 });

const Message = mongoose.model('Message', messageSchema);
export default Message;