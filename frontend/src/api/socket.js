import { io } from 'socket.io-client';
import { storedUser, renew } from './axios';

export function connectSocket() {
  const hosted = import.meta.env.PROD && window.location.hostname.endsWith('.vercel.app');
  const url = hosted
    ? import.meta.env.VITE_SOCKET_URL || 'https://skillswap-3-r5yn.onrender.com'
    : import.meta.env.VITE_SOCKET_URL ||
      (import.meta.env.PROD
        ? window.location.origin
        : import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5000');
  const client = io(url, {
    transports: ['websocket'],
    auth: (done) => done({ token: storedUser()?.token }),
  });
  client.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') {
      // Let a concurrent password change install the new access token before reconnecting.
      setTimeout(() => {
        if (client.hasListeners('connect') && storedUser()) client.connect();
      }, 1000);
    }
  });
  let retrying = false;
  client.on('connect_error', async (error) => {
    if (error.message !== 'Sign in to connect' || retrying) return;
    retrying = true;
    try {
      const user = await renew(storedUser()?.token);
      if (user && client.hasListeners('connect')) client.connect();
    } catch {
      /* The session handler displays the sign-in prompt. */
    }
  });
  client.on('connect', () => {
    retrying = false;
  });
  return client;
}
