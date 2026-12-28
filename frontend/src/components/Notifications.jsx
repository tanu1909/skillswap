import { useEffect, useState, useRef, useCallback } from 'react';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dialog, Notice } from './UI';
import API from '../api/axios';
import { connectSocket } from '../api/socket';

function destination(item) {
  if (item.type === 'message' && item.actor)
    return ['/chat', { partnerId: item.actor._id, partnerName: item.actor.name }];
  if (item.type === 'review') return ['/profile/view'];
  if (item.type === 'swap' && item.actor) return ['/users/' + item.actor._id];
  return ['/dashboard', { section: item.section || 'upcoming' }];
}

export default function Notifications() {
  const [open, setOpen] = useState(false),
    [error, setError] = useState('');
  const [data, setData] = useState(null),
    [announcement, setAnnouncement] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => {
    const seq = ++request.current;
    try {
      const { data } = await API.get('/notifications');
      if (seq === request.current) {
        setData(data);
        setError('');
      }
    } catch {
      if (seq === request.current) setError('Unable to load notifications.');
    }
  }, []);
  useEffect(() => {
    load();
    const socket = connectSocket();
    socket.on('connect', load);
    socket.on('notifications-read', load);
    socket.on('notification', (item) => {
      setAnnouncement(item.text);
      load();
      if (item.type === 'booking') window.dispatchEvent(new Event('bookings-updated'));
    });
    return () => {
      request.current++;
      socket.removeAllListeners().disconnect();
    };
  }, [load]);
  async function read() {
    try {
      await API.put('/notifications/read', { through: data.items[0]._id });
      await load();
    } catch {
      setError('Unable to mark notifications as read.');
    }
  }
  const count = data?.unread || 0;
  return (
    <>
      <button
        type="button"
        className="quiet bell"
        aria-label={'Notifications, ' + count + ' unread'}
        onClick={() => {
          load();
          setOpen(true);
        }}
      >
        <Bell />
        {count > 0 && <span>{count > 99 ? '99+' : count}</span>}
      </button>
      <span className="sr-only" role="status">
        {announcement}
      </span>
      {open && (
        <Dialog title="Notifications" close={() => setOpen(false)}>
          <Notice error={error} retry={load} />
          {!data && !error && <p role="status">Loading notifications…</p>}
          {count > 0 && data.items.length > 0 && <button onClick={read}>Mark all as read</button>}
          {data?.items.length === 0 && <p>No notifications yet.</p>}
          {data?.items.map((item) => {
            const [to, state] = destination(item);
            return (
              <Link
                className="notification line"
                key={item._id}
                to={to}
                state={state}
                onClick={() => setOpen(false)}
              >
                <span>
                  {!item.read && <strong className="accent">New · </strong>}
                  {item.actor?.name}
                </span>
                <span>{item.text}</span>
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
              </Link>
            );
          })}
        </Dialog>
      )}
    </>
  );
}
