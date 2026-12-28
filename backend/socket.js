import { notify } from './utils/notifications.js';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from './models/User.model.js';
import Booking from './models/Booking.model.js';
import Message from './models/Message.model.js';

const validId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id);
const chatRoom = (a, b) => [a, b].sort().join('_');

function iceServers(id) {
  const servers = [{ urls: process.env.STUN_URL || 'stun:stun.l.google.com:19302' }];
  // TURN REST credentials expire. The shared secret never goes to the browser.
  if (process.env.TURN_URLS && process.env.TURN_SECRET) {
    const username = Math.floor(Date.now() / 1000 + 7200) + ':' + id;
    const credential = createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64');
    servers.push({
      urls: process.env.TURN_URLS.split(',').map((url) => url.trim()),
      username,
      credential,
    });
  }
  return servers;
}

export function attachSockets(io) {
  io.use(async (socket, next) => {
    try {
      const { id, exp, version = 0 } = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
      if (
        !validId(id) ||
        !exp ||
        !(await User.exists({ _id: id, authVersion: version === 0 ? { $in: [0, null] } : version }))
      )
        throw new Error();
      socket.data.userId = id;
      socket.data.expires = exp * 1000;
      next();
    } catch {
      next(new Error('Sign in to connect'));
    }
  });

  io.on('connection', (socket) => {
    const id = socket.data.userId;
    socket.join('user:' + id);
    const expiry = setInterval(() => {
      if (Date.now() >= socket.data.expires) socket.disconnect(true);
    }, 1000);
    socket.once('disconnect', () => clearInterval(expiry));

    socket.on('join_room', (data) => {
      const peer = data?.counterpartId;
      if (validId(peer) && peer !== id) socket.join(chatRoom(id, peer));
    });

    socket.on('send_message', async (data) => {
      const peer = data?.receiverId;
      if (!validId(peer) || typeof data.text !== 'string') return;
      const room = chatRoom(id, peer);
      const text = data.text.trim();
      if (!socket.rooms.has(room) || !text || text.length > 4000) return;
      try {
        const message = await Message.create({ chatRoomId: room, sender: id, receiver: peer, text });
        io.to(room).emit('receive_message', message);
        await notify(io, peer, 'message', 'Sent you a message.', id);
      } catch {
        socket.emit('chat_error', 'Message could not be saved');
      }
    });

    socket.on('join-classroom', async (bookingId, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {};
      if (!validId(bookingId)) return respond({ ok: false });
      const filter = { _id: bookingId, status: 'confirmed', $or: [{ teacher: id }, { learner: id }] };
      const room = 'room_' + bookingId;
      try {
        if (!(await Booking.exists(filter)) || !socket.connected) return respond({ ok: false });
        await socket.join(room);
        // Close the race with a cancellation while the join was pending.
        if (!(await Booking.exists(filter))) {
          socket.leave(room);
          return respond({ ok: false });
        }
        respond({ ok: true, iceServers: iceServers(id) });
      } catch {
        socket.leave(room);
        respond({ ok: false });
      }
    });

    // Only relay signaling to the other confirmed participant, never to an arbitrary socket.
    let calling;
    function endCall() {
      if (calling && socket.rooms.has(calling)) {
        socket
          .to(calling)
          .except('user:' + id)
          .emit('call-signal', { from: socket.id, type: 'leave' });
      }
      calling = undefined;
    }
    socket.on('disconnecting', endCall);
    socket.on('call-signal', (data) => {
      if (!validId(data?.bookingId)) return;
      const room = 'room_' + data.bookingId;
      if (!socket.rooms.has(room)) return;
      const { type, to, payload } = data;
      if (type === 'leave') {
        endCall();
        return;
      }
      if (type === 'hello') calling = room;
      if (room !== calling || !['hello', 'present', 'offer', 'answer', 'ice'].includes(type)) return;
      if (type !== 'hello' && (typeof to !== 'string' || to.length > 64)) return;
      if (
        (type === 'offer' || type === 'answer') &&
        (typeof payload !== 'string' || payload.length > 64000)
      )
        return;
      if (type === 'ice' && (typeof payload?.candidate !== 'string' || payload.candidate.length > 2048))
        return;
      socket
        .to(room)
        .except('user:' + id)
        .emit('call-signal', { type, from: socket.id, to, payload });
    });

    function relay(bookingId, event, payload) {
      if (!validId(bookingId)) return;
      const room = 'room_' + bookingId;
      if (socket.rooms.has(room)) socket.to(room).emit(event, payload);
    }
    socket.on('code-changed', (data) => {
      if (typeof data?.code !== 'string' || typeof data.language !== 'string') return;
      relay(data.bookingId, 'code-receive', { code: data.code, language: data.language });
    });
    socket.on('drawing', (data) => {
      const { bookingId, x0, y0, x1, y1, color } = data || {};
      if ([x0, y0, x1, y1].every(Number.isFinite) && typeof color === 'string') {
        relay(bookingId, 'drawing-receive', { x0, y0, x1, y1, color });
      }
    });
    socket.on('clear-canvas', (id) => relay(id, 'clear-canvas-receive'));
  });
}
