import Notification from '../models/Notification.model.js';
import Booking from '../models/Booking.model.js';

// A delivery failure must not turn an already committed booking or message into a failed request.
export async function notify(io, recipient, type, text, actor, key, section) {
  if (!recipient || !Notification.db.readyState) return;
  try {
    const alert = await Notification.create({ recipient, type, text, actor, key, section });
    io?.to('user:' + recipient).emit('notification', { _id: alert._id, type, text });
  } catch (error) {
    if (error.code !== 11000) console.warn('Unable to save notification', type);
  }
}

export function startTime(booking) {
  const [label] = booking.timeSlot.split(' - ');
  const parts = label.match(/^(\d{1,2}):(\d{2}) (AM|PM)$/);
  if (!parts) return NaN;
  const hour = (Number(parts[1]) % 12) + (parts[3] === 'PM' ? 12 : 0);
  return Date.parse(
    booking.sessionDate.toISOString().slice(0, 10) +
      'T' +
      String(hour).padStart(2, '0') +
      ':' +
      parts[2] +
      ':00+05:30',
  );
}

export async function remind(io, now = Date.now()) {
  const day = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  const bookings = Booking.find({ sessionDate: new Date(day), status: 'confirmed' })
    .lean()
    .cursor();
  for await (const b of bookings) {
    const remaining = startTime(b) - now;
    if (!(remaining > 0 && remaining <= 15 * 60000)) continue;
    for (const recipient of [b.teacher, b.learner]) {
      await notify(
        io,
        recipient,
        'reminder',
        b.skillTitle + ' starts at ' + b.timeSlot.split(' - ')[0] + ' IST.',
        undefined,
        'reminder:' + b._id + ':' + recipient,
      );
    }
  }
}
export function startReminders(io) {
  async function tick() {
    try {
      await remind(io);
    } catch {
      console.warn('Session reminder check failed');
    }
    setTimeout(tick, 60000).unref();
  }
  void tick();
}
