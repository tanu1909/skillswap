import { jest } from '@jest/globals';
import request from 'supertest';
import { Server } from 'socket.io';
import { io as client } from 'socket.io-client';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import Booking from './models/Booking.model.js';
import User from './models/User.model.js';
import Review from './models/Review.model.js';
import Message from './models/Message.model.js';
import { attachSockets } from './socket.js';

process.env.JWT_SECRET = 'test-only';
process.env.REDIS_URL = '';
process.env.TRUST_PROXY_HOPS = '';
const { default: app } = await import('./app.js');
const teacher = '1'.repeat(24);
const learner = '2'.repeat(24);
const other = '3'.repeat(24);
const id = '4'.repeat(24);
const token = user => jwt.sign({ id: user }, process.env.JWT_SECRET, { expiresIn: '5m' });
const auth = user => ({ Authorization: 'Bearer ' + token(user) });
const booking = status => ({ _id: id, teacher, learner, status });

beforeEach(() => {
  jest.spyOn(User, 'findById').mockImplementation(_id => ({ select: async () => ({ _id }) }));
});
afterEach(() => jest.restoreAllMocks());

test.each([
  [learner, 'pending', 'confirmed', 403],
  [other, 'pending', 'cancelled', 403],
  [learner, 'confirmed', 'completed', 403],
  [teacher, 'completed', 'cancelled', 409],
  [teacher, 'pending', 'completed', 409],
  [learner, 'confirmed', 'cancelled', 200],
  [teacher, 'confirmed', 'completed', 200]
])('booking %s from %s to %s', async (actor, from, status, result) => {
  jest.spyOn(Booking, 'findById').mockResolvedValue(booking(from));
  const update = jest.spyOn(Booking, 'findOneAndUpdate').mockResolvedValue({ toObject: () => booking(status) });
  await request(app).put('/api/bookings/' + id).set(auth(actor)).send({ status }).expect(result);
  if (result === 200) expect(update.mock.calls[0][0]).toEqual({ _id: id, status: from });
  else expect(update).not.toHaveBeenCalled();
});

test('competing confirmations return a conflict', async () => {
  jest.spyOn(Booking, 'findById').mockResolvedValue(booking('pending'));
  jest.spyOn(Booking, 'findOneAndUpdate').mockRejectedValue({ code: 11000 });
  await request(app).put('/api/bookings/' + id).set(auth(teacher)).send({ status: 'confirmed' }).expect(409);
  expect(Booking.schema.indexes()).toContainEqual([
    { teacher: 1, sessionDate: 1, timeSlot: 1 },
    expect.objectContaining({ unique: true, partialFilterExpression: { status: 'confirmed' } })
  ]);
});

test.each([[other, 'completed', 403], [learner, 'pending', 409], [learner, 'completed', 201]])(
  'review by %s for %s', async (actor, status, result) => {
    jest.spyOn(Booking, 'findById').mockResolvedValue(booking(status));
    jest.spyOn(Review, 'findOne').mockResolvedValue(null);
    const create = jest.spyOn(Review, 'create').mockResolvedValue({});
    await request(app).post('/api/reviews').set(auth(actor)).send({ bookingId: id, rating: 4 }).expect(result);
    if (result === 201) expect(create).toHaveBeenCalledWith(expect.objectContaining({ reviewee: teacher }));
    else expect(create).not.toHaveBeenCalled();
  }
);

test('history is bounded and returns a cursor for earlier messages', async () => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ _id: (100 - i).toString().padStart(24, '0') }));
  const limit = jest.fn(() => ({ lean: async () => rows }));
  const find = jest.spyOn(Message, 'find').mockReturnValue({ sort: () => ({ limit }) });
  const result = await request(app).get('/api/chat/' + teacher + '?before=' + id).set(auth(learner)).expect(200);
  expect(find).toHaveBeenCalledWith({ chatRoomId: teacher + '_' + learner, _id: { $lt: id } });
  expect(limit).toHaveBeenCalledWith(31);
  expect(result.body.messages).toEqual(rows.slice(0, 30).reverse());
  expect(result.body.nextCursor).toBe(rows[29]._id);
});

test('authentication endpoints throttle repeated requests', async () => {
  for (let i = 0; i < 15; i++) await request(app).post('/api/auth/register').send({}).expect(400);
  await request(app).post('/api/auth/register').send({}).expect(429);
});

test('sockets require a token and use its owner for chat and classroom access', async () => {
  const io = new Server();
  attachSockets(io);
  io.listen(0, { host: '127.0.0.1' });
  const url = 'http://127.0.0.1:' + io.httpServer.address().port;
  const open = token => client(url, { auth: { token }, transports: ['websocket'], reconnection: false });
  jest.spyOn(User, 'exists').mockResolvedValue(true);
  const check = jest.spyOn(Booking, 'exists').mockResolvedValue(null);
  jest.spyOn(Message, 'create').mockImplementation(async data => data);
  const rejected = open('');
  const valid = open(token(learner));
  try {
    await Promise.all([once(rejected, 'connect_error'), once(valid, 'connect')]);
    expect(await valid.timeout(2000).emitWithAck('join-classroom', id)).toEqual({ ok: false });
    valid.emit('join_room', { userId: other, counterpartId: teacher });
    valid.emit('send_message', { senderId: other, receiverId: teacher, text: 'hello' });
    const [message] = await once(valid, 'receive_message');
    expect(message.sender).toBe(learner);
    expect(check).toHaveBeenCalledWith({ _id: id, status: 'confirmed', $or: [{ teacher: learner }, { learner }] });
    expect(io.sockets.sockets.get(valid.id).rooms.has('room_' + id)).toBe(false);
  } finally {
    valid.disconnect();
    rejected.disconnect();
    await io.close();
  }
});

test('direct booking works without a placeholder swap ID', async () => {
  jest.spyOn(User, 'exists').mockResolvedValue(true);
  jest.spyOn(Booking, 'findOne').mockResolvedValue(null);
  const create = jest.spyOn(Booking, 'create').mockImplementation(async data => {
    const doc = new Booking(data);
    await doc.validate();
    return doc;
  });
  const details = { teacher, skillTitle: 'React', sessionDate: '2030-05-01', timeSlot: '09:00 AM - 10:00 AM' };
  await request(app).post('/api/bookings').set(auth(learner)).send(details).expect(201);
  await request(app).post('/api/bookings').set(auth(teacher)).send(details).expect(400);
  expect(create).toHaveBeenCalledTimes(1);
});

test('teacher confirmation uses the current pending status', async () => {
  const confirmed = { ...booking('confirmed'), toObject: () => booking('confirmed') };
  jest.spyOn(Booking, 'findById').mockResolvedValueOnce(booking('pending'))
    .mockReturnValueOnce({ populate: async () => ({ teacher: {} }) });
  const update = jest.spyOn(Booking, 'findOneAndUpdate').mockResolvedValue(confirmed);
  await request(app).put('/api/bookings/' + id).set(auth(teacher)).send({ status: 'confirmed' }).expect(200);
  expect(update.mock.calls[0][0]).toEqual({ _id: id, status: 'pending' });
});

test('review uniqueness conflicts return 409', async () => {
  jest.spyOn(Booking, 'findById').mockResolvedValue(booking('completed'));
  jest.spyOn(Review, 'findOne').mockResolvedValue(null);
  jest.spyOn(Review, 'create').mockRejectedValue({ code: 11000 });
  await request(app).post('/api/reviews').set(auth(teacher)).send({ bookingId: id, rating: 5 }).expect(409);
});
