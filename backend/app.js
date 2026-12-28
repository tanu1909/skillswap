import notifications from './routes/notification.routes.js';
import { isAllowedOrigin } from './config/origins.js';
import mongoose from 'mongoose';
import { apiLimit, authLimit } from './middleware/limits.js';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import swapRoutes from './routes/swap.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import chatRoutes from './routes/chat.routes.js';
import reviewRoutes from './routes/review.routes.js';
import googleAuthRoutes from './routes/googleAuth.routes.js';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  if (!isAllowedOrigin(req.get('origin')))
    return res.status(403).json({ message: 'Origin not allowed.' });
  next();
});
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    exposedHeaders: ['X-Has-More', 'X-Search-Engine'],
    credentials: true,
  }),
);
if (process.env.TRUST_PROXY_HOPS || process.env.RENDER === 'true')
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));
app.use(
  '/api',
  (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  },
  apiLimit,
);
app.use(
  [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/resend',
    '/api/auth/forgot',
    '/api/auth/reset',
    '/api/auth/verify',
  ],
  authLimit,
);
app.use(express.json({ limit: '3mb' }));

app.use('/api/notifications', notifications);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/swaps', swapRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/auth/google', googleAuthRoutes);

app.get('/', (req, res) => {
  res.send('SkillSwap API');
});

app.get('/health', (req, res) => {
  const up = mongoose.connection.readyState === 1;
  res.status(up ? 200 : 503).json({ status: up ? 'ready' : 'unavailable' });
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status === 413 ? 413 : err.status === 400 ? 400 : 500;
  res.status(status).json({
    message:
      status === 413
        ? 'Upload too large.'
        : status === 400
          ? 'Invalid request.'
          : 'Something went wrong. Please try again.',
  });
});
export default app;
