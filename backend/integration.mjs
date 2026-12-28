import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { once } from 'node:events';
import { Server } from 'socket.io';
import { io as client } from 'socket.io-client';
import { attachSockets } from './socket.js';
import { remind } from './utils/notifications.js';

Object.assign(process.env, {
  NODE_ENV: 'test',
  REDIS_URL: '',
  TRUST_PROXY_HOPS: '',
  JWT_SECRET: 'integration-only',
  FRONTEND_URL: 'http://localhost:3000',
  SMTP_URL: 'smtp://unused',
  MAIL_FROM: 'test@example.org',
  DOTENV_CONFIG_PATH: './.no-env',
});
const { default: app } = await import('./app.js');
const mail = [];
const transport = nodemailer.createTransport({ jsonTransport: true });
nodemailer.createTransport = () => ({
  async sendMail(message) {
    mail.push(JSON.parse((await transport.sendMail(message)).message));
  },
});
let db, io, socketUrl;
const api = request(app);
const auth = (user) => ({ Authorization: 'Bearer ' + user.token });
const cookie = (r) => r.headers['set-cookie'][0].split(';')[0];
const credentials = (name) => ({ name, email: name + '@example.org', password: 'example-password' });
const signup = (name) => api.post('/api/auth/register').send(credentials(name)).expect(201);
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  io = new Server();
  attachSockets(io);
  app.set('io', io);
  io.listen(0, { host: '127.0.0.1' });
  socketUrl = 'http://127.0.0.1:' + io.httpServer.address().port;
});
after(async () => {
  await io?.close();
  await mongoose.disconnect();
  await db?.stop();
});

test('session rotation, origin enforcement and logout', async () => {
  const first = await signup('alice');
  assert.match(first.headers['set-cookie'][0], /HttpOnly/);
  await api
    .post('/api/auth/refresh')
    .set('Origin', 'https://unknown.example')
    .set('Cookie', cookie(first))
    .expect(403);
  const next = await api.post('/api/auth/refresh').set('Cookie', cookie(first)).expect(200);
  assert.notEqual(cookie(first), cookie(next));
  await api.post('/api/auth/refresh').set('Cookie', cookie(first)).expect(401);
  await api.post('/api/auth/logout').set('Cookie', cookie(next)).expect(204);
  await api.post('/api/auth/refresh').set('Cookie', cookie(next)).expect(401);
});
async function linkFor(part) {
  for (let i = 0; i < 100; i++) {
    const message = mail.find(
      (m) => m.to[0].address === 'bob@example.org' && m.text.includes('/' + part + '#'),
    );
    if (message) return message.text.split('#')[1].split('\n')[0].trim();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Email not captured');
}
test('verification and reset links are single use and revoke old sessions', async () => {
  const bob = await signup('bob');
  const token = await linkFor('verify');
  await api.post('/api/auth/verify').send({ token }).expect(200);
  await api.post('/api/auth/verify').send({ token }).expect(400);
  const { email } = credentials('bob');
  await api.post('/api/auth/forgot').send({ email }).expect(200);
  const reset = { token: await linkFor('reset'), password: 'next-password' };
  await api.post('/api/auth/reset').send(reset).expect(200);
  await api.post('/api/auth/reset').send(reset).expect(400);
  await api.get('/api/bookings/mine').set(auth(bob.body)).expect(401);
  await api.post('/api/auth/refresh').set('Cookie', cookie(bob)).expect(401);
  const user = await api.post('/api/auth/login').send({ email, password: reset.password }).expect(200);
  assert.equal(user.body.isVerified, true);
});
test('matches, competing confirmations, private live notifications and deduplicated reminders', async () => {
  const teacher = (await signup('teacher')).body,
    learner = (await signup('learner')).body;
  const update = (user, skill, wanted) =>
    api
      .put('/api/users/me')
      .set(auth(user))
      .send({
        skillsOffered: [{ skill, level: 'Expert' }],
        skillsWanted: [wanted],
        availability: [{ day: 'Monday' }],
      })
      .expect(200);
  await update(teacher, 'React', 'Python');
  await update(learner, 'Python', 'React');
  const matches = await api.get('/api/users/matches').set(auth(learner)).expect(200);
  assert.equal(matches.body[0].matchScore, 90);
  const socket = client(socketUrl, { auth: { token: teacher.token }, transports: ['websocket'] });
  try {
    await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
    const live = once(socket, 'notification', { signal: AbortSignal.timeout(5000) });
    const create = () =>
      api
        .post('/api/bookings')
        .set(auth(learner))
        .send({
          teacher: teacher._id,
          skillTitle: 'React',
          sessionDate: '2031-01-02',
          timeSlot: '09:00 AM - 10:00 AM',
        })
        .expect(201);
    const a = await create();
    assert.equal((await live)[0].type, 'booking');
    const b = await create();
    const inbox = (user) => api.get('/api/notifications').set(auth(user)).expect(200);
    const list = await inbox(teacher);
    assert.equal(list.body.unread, 2);
    assert.equal((await inbox(learner)).body.unread, 0);
    const mark = (user) =>
      api
        .put('/api/notifications/read')
        .set(auth(user))
        .send({ through: list.body.items[0]._id })
        .expect(204);
    await mark(learner);
    assert.equal((await inbox(teacher)).body.unread, 2);
    await mark(teacher);
    assert.equal((await inbox(teacher)).body.unread, 0);
    const confirm = (r) =>
      api
        .put('/api/bookings/' + r.body._id)
        .set(auth(teacher))
        .send({ status: 'confirmed' });
    const results = await Promise.all([confirm(a), confirm(b)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const now = Date.parse('2031-01-02T08:50:00+05:30');
    await remind(io, now);
    await remind(io, now);
    assert.equal((await inbox(teacher)).body.unread, 1);
    assert.equal((await inbox(learner)).body.unread, 2);
  } finally {
    socket.disconnect();
  }
});

test('changing password invalidates existing access and refresh tokens', async () => {
  const old = await signup('dana');
  const updated = await api
    .post('/api/users/me/change-password')
    .set(auth(old.body))
    .send({ currentPassword: credentials('dana').password, newPassword: 'updated-password' })
    .expect(200);
  await api.get('/api/bookings/mine').set(auth(old.body)).expect(401);
  await api.post('/api/auth/refresh').set('Cookie', cookie(old)).expect(401);
  await api.get('/api/bookings/mine').set(auth(updated.body)).expect(200);
  await api.post('/api/auth/refresh').set('Cookie', cookie(updated)).expect(200);
});
