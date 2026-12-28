import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import User from '../models/User.model.js';
import { session, consume, issue, readCookie, clearCookie, revoke } from '../utils/credentials.js';
import { frontend } from '../config/origins.js';

const validPassword = (value) =>
  typeof value === 'string' && value.length >= 6 && Buffer.byteLength(value) <= 72;
const emailOf = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const mailEnabled = () => Boolean(frontend && process.env.SMTP_URL && process.env.MAIL_FROM);

async function sendLink(user, purpose) {
  const reset = purpose === 'reset';
  const token = await issue(user, purpose, reset ? 1800000 : 86400000);
  const link = frontend + '/' + purpose + '#' + token;
  const title = reset ? 'Reset your password' : 'Verify your email';
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.MAIL_FROM,
    to: { address: user.email },
    subject: 'SkillSwap | ' + title,
    text:
      title +
      ' using this link within ' +
      (reset ? '30 minutes' : '24 hours') +
      ':\n' +
      link +
      '\n\nIf you did not request this, ignore this email.',
  });
}
export async function registerUser(req, res) {
  const { name, password } = req.body;
  const email = emailOf(req.body.email);
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    email.length > 254 ||
    !/^[-a-z0-9._+%]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
    !validPassword(password)
  )
    return res.status(400).json({
      message: 'Enter a name, valid email and password of at least 6 characters (maximum 72 bytes).',
    });
  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Email already registered.' });
    throw err;
  }
  if (mailEnabled())
    void sendLink(user, 'verify').catch(() => console.warn('Verification email delivery failed'));
  await session(res, user, 201);
}
export async function loginUser(req, res) {
  const email = emailOf(req.body.email);
  const user = email && (await User.findOne({ email }));
  if (
    !user ||
    typeof req.body.password !== 'string' ||
    !(await bcrypt.compare(req.body.password, user.passwordHash))
  )
    return res.status(401).json({ message: 'Invalid email or password.' });
  await session(res, user);
}
export async function refresh(req, res) {
  const grant = await consume(readCookie(req), 'refresh');
  const user = grant && (await User.findById(grant.user));
  if (!user || user.authVersion !== grant.version)
    return res.status(401).json({ message: 'Please sign in again.' });
  await session(res, user);
}
export async function logout(req, res) {
  await consume(readCookie(req), 'refresh');
  clearCookie(res);
  res.sendStatus(204);
}
export async function forgot(req, res) {
  if (!mailEnabled())
    return res.status(503).json({ message: 'Password recovery email is not configured.' });
  const user = await User.findOne({ email: emailOf(req.body.email) });
  if (user)
    void sendLink(user, 'reset').catch(() => console.warn('Password reset email delivery failed'));
  res.json({ message: 'If the account exists, check your email for a reset link.' });
}
export async function resend(req, res) {
  if (req.user.isVerified) return res.json({ message: 'Email already verified.' });
  if (!mailEnabled()) return res.status(503).json({ message: 'Verification email is not configured.' });
  await sendLink(req.user, 'verify');
  res.json({ message: 'Check your inbox for a verification link.' });
}
export async function redeem(req, res) {
  const reset = req.path === '/reset';
  if (reset && !validPassword(req.body.password))
    return res.status(400).json({ message: 'Use at least 6 characters and no more than 72 bytes.' });
  const grant = await consume(req.body.token, reset ? 'reset' : 'verify');
  const user = grant && (await User.findById(grant.user));
  if (!user || user.authVersion !== grant.version)
    return res.status(400).json({ message: 'This link has expired or has already been used.' });
  if (reset) {
    user.passwordHash = await bcrypt.hash(req.body.password, 10);
    user.authVersion++;
    await user.save();
    await revoke(user, req.app.get('io'));
    clearCookie(res);
  } else {
    user.isVerified = true;
    await user.save();
  }
  res.json({
    userId: String(user._id),
    message: reset ? 'Password updated. Sign in again.' : 'Email verified.',
  });
}
