import { randomBytes, createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import Credential from '../models/Credential.model.js';

const digest = (token) => createHash('sha256').update(token).digest('hex');
const random = () => randomBytes(32).toString('hex');
const cookie = 'skillswap_refresh';
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || process.env.RENDER === 'true',
  sameSite: 'lax',
  path: '/api/auth',
};
const lifetime = 30 * 86400000;
export async function issue(user, purpose, ms) {
  const token = random();
  await Credential.create({
    user: user._id,
    version: user.authVersion || 0,
    digest: digest(token),
    purpose,
    expires: new Date(Date.now() + ms),
  });
  return token;
}
export function consume(token, purpose) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  return Credential.findOneAndDelete({ purpose, digest: digest(token), expires: { $gt: new Date() } });
}
export function readCookie(req) {
  return req.headers.cookie
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookie + '='))
    ?.slice(cookie.length + 1);
}
export function clearCookie(res) {
  res.clearCookie(cookie, options);
}
export async function session(res, user, status = 200) {
  const refresh = await issue(user, 'refresh', lifetime);
  const token = jwt.sign({ id: user._id, version: user.authVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: '15m',
  });
  res
    .cookie(cookie, refresh, { ...options, maxAge: lifetime })
    .set('Cache-Control', 'no-store')
    .status(status)
    .json({
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      isVerified: user.isVerified,
      token,
    });
}
export async function revoke(user, io) {
  await Credential.deleteMany({ user: user._id, version: { $lt: user.authVersion } });
  io?.in('user:' + user._id).disconnectSockets(true);
}
