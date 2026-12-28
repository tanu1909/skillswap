import 'dotenv/config';
import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { createClient } from 'redis';

export const redis = process.env.REDIS_URL ? createClient({ url: process.env.REDIS_URL }) : null;
if (redis) {
  redis.on('error', err => console.error('Redis connection error', err.message));
  await redis.connect();
}

function limiter(prefix, limit, windowMs) {
  return rateLimit({
    limit, windowMs, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { message: 'Too many requests. Please try again later.' },
    store: redis ? new RedisStore({
      prefix, sendCommand: (...args) => redis.sendCommand(args)
    }) : undefined
  });
}

export const apiLimit = limiter('skillswap:api:', 150, 60_000);
export const authLimit = limiter('skillswap:auth:', 15, 900_000);
