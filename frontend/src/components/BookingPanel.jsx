import React, { useState } from 'react';
import { createBookingAPI } from '../api/booking.api.js';
import { Notice } from './UI';

function BookingPanel({ teacherId, swapRequestId, skillTitle, close }) {
  const [sessionDate, setSessionDate] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const availableSlots = [
    '09:00 AM - 10:00 AM',
    '11:00 AM - 12:00 PM',
    '02:00 PM - 03:00 PM',
    '04:00 PM - 05:00 PM',
    '06:00 PM - 07:00 PM',
  ];

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    if (!sessionDate || !timeSlot) {
      setError('Please select a date and time slot.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      await createBookingAPI({
        swapRequest: swapRequestId,
        teacher: teacherId,
        skillTitle: skillTitle || 'General Skill Swap',
        sessionDate,
        timeSlot,
      });
      setMessage('Request sent. Track it in Dashboard under Requests.');
      setSessionDate('');
      setTimeSlot('');
    } catch (err) {
      setError(err.response?.data?.message || 'Error processing request.');
    } finally {
      setLoading(false);
    }
  };

  return message ? (
    <div className="stack booking">
      <Notice>{message}</Notice>
      <button onClick={close}>Done</button>
    </div>
  ) : (
    <form className="stack booking" onSubmit={handleBookingSubmit}>
      <label>
        Date
        <input
          type="date"
          required
          value={sessionDate}
          onChange={(e) => setSessionDate(e.target.value)}
        />
      </label>
      <label>
        Time slot (IST)
        <select value={timeSlot} required onChange={(e) => setTimeSlot(e.target.value)}>
          <option value="">Choose a time</option>
          {availableSlots.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Notice error={error} />
      <button disabled={loading} className="primary">
        {loading ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}
export default BookingPanel;
