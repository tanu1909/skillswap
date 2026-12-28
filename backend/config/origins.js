import 'dotenv/config';

const production = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
const origins = (
  process.env.FRONTEND_URL ||
  (production
    ? 'https://skillswap-frontend-9tok-kappa.vercel.app'
    : 'http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173')
)
  .split(',')
  .map((url) => url.trim().replace(/\/$/, ''))
  .filter(Boolean);
export const frontend = origins[0];
export const isAllowedOrigin = (origin) => !origin || origins.includes(origin);
