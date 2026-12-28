import Notification from './models/Notification.model.js';
import Credential from './models/Credential.model.js';
import { startReminders } from './utils/notifications.js';
import { frontend, isAllowedOrigin } from './config/origins.js';
import { startSearchSync } from './utils/elastic.js';
import http from 'http';
import { Server } from 'socket.io';
import app from './app.js';
import connectDB from './config/db.js';
import { attachSockets } from './socket.js';
import { redis } from './middleware/limits.js';
import { createAdapter } from '@socket.io/redis-adapter';
import Booking from './models/Booking.model.js';
import Review from './models/Review.model.js';
import Message from './models/Message.model.js';

if (!frontend || !process.env.JWT_SECRET || !process.env.MONGO_URI)
  throw new Error('Set FRONTEND_URL, JWT_SECRET and MONGO_URI before starting.');
await connectDB();
// Refuse traffic until the uniqueness constraints are active.
await Promise.all([
  Booking.init(),
  Review.init(),
  Message.init(),
  Notification.init(),
  Credential.init(),
]);
startSearchSync();

// Create HTTP Server wrapped around Express app instance
const server = http.createServer(app);
// Initialize Socket.io Server instance with CORS configuration
const io = new Server(server, {
  allowRequest: (req, done) => done(null, isAllowedOrigin(req.headers.origin)),
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error(`Socket CORS blocked origin: ${origin}`));
    },
    methods: ['GET', 'POST'],
  },
});

if (redis) {
  const subscriber = redis.duplicate();
  subscriber.on('error', (err) => console.error('Redis subscription error', err.message));
  await subscriber.connect();
  io.adapter(createAdapter(redis, subscriber));
}
app.set('io', io);
attachSockets(io);
startReminders(io);
const port = process.env.PORT || 5000;
server.listen(port, () => console.log('SkillSwap listening on', port));
