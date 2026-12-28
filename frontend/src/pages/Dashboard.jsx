import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, Video } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import API from '../api/axios';
import { getMyBookingsAPI, updateBookingStatusAPI } from '../api/booking.api';
import { getMatchesAPI } from '../api/user.api';
import { MessageLink, Dialog, Notice, Tabs } from '../components/UI';
import Partner from '../components/Partner';
import ReviewForm from '../components/ReviewForm';

function Suggestions() {
  const { data = [], error, loading, retry } = useResource(getMatchesAPI);
  const [all, setAll] = useState(false);
  return (
    <section>
      <div className="between section-title">
        <h2>Suggested partners</h2>
        <Link to="/profile">Edit learning goals</Link>
      </div>
      {loading ? (
        <p role="status" className="empty">
          Finding partners…
        </p>
      ) : error ? (
        <Notice error={error} retry={retry} />
      ) : data.length ? (
        <>
          {data.slice(0, all ? data.length : 4).map((person) => (
            <Partner key={person._id} person={person} />
          ))}
          {data.length > 4 && (
            <button className="quiet" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : 'See all ' + data.length + ' partners'}
            </button>
          )}
        </>
      ) : (
        <p className="empty">
          No matches yet. Add skills you want to learn or <Link to="/browse">browse partners</Link>.
        </p>
      )}
    </section>
  );
}
function Session({ booking: b, user, busy, change, open }) {
  const teaching = user._id === b.teacher?._id;
  const peer = teaching ? b.learner : b.teacher;
  const date = new Date(b.sessionDate);
  const pending = b.status === 'pending',
    confirmed = b.status === 'confirmed';
  return (
    <article className="session">
      <time className="date" dateTime={b.sessionDate}>
        <span>{date.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</span>
        <b>{date.getUTCDate()}</b>
        <span>{date.getUTCFullYear()}</span>
      </time>
      <div className="grow">
        <h3>{b.skillTitle}</h3>
        <p>
          {teaching ? 'Teaching' : 'Learning from'}{' '}
          {peer ? (
            <Link to={'/users/' + peer._id} title={peer.email}>
              {peer.name}
            </Link>
          ) : (
            'Deleted user'
          )}
        </p>
        <small>
          {date.toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' })} · {b.timeSlot} IST
        </small>
      </div>
      <div className="session-tools">
        <small className={pending ? 'pending' : ''}>
          {pending ? (teaching ? 'Needs your reply' : 'Awaiting confirmation') : b.status}
        </small>
        {peer && (
          <div className="actions">
            {confirmed && (
              <Link className="btn primary" to={'/room/' + b._id} state={{ skillTitle: b.skillTitle }}>
                <Video />
                Join session
              </Link>
            )}
            {pending && teaching && (
              <button disabled={busy} className="primary" onClick={() => change(b, 'confirmed')}>
                Accept
              </button>
            )}
            {b.status === 'completed' && !b.hasReview && (
              <button onClick={() => open('review', b)}>Review</button>
            )}
            <MessageLink person={peer} />
            {confirmed && teaching && (
              <button disabled={busy} onClick={() => open('completed', b)}>
                Complete
              </button>
            )}
            {(pending || confirmed) && (
              <button className="quiet" disabled={busy} onClick={() => open('cancelled', b)}>
                {pending && teaching ? 'Decline' : 'Cancel'}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
export default function Dashboard() {
  const { user } = useAuth();
  const { data = [], loading, error, retry } = useResource(getMyBookingsAPI);
  const location = useLocation();
  const [tab, setTab] = useState('upcoming'),
    [modal, setModal] = useState(null),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState({});
  useEffect(() => {
    if (location.state?.section) setTab(location.state.section);
  }, [location.key]);
  useEffect(() => {
    window.addEventListener('bookings-updated', retry);
    return () => window.removeEventListener('bookings-updated', retry);
  }, [retry]);
  const popup = useRef(null);
  const upcoming = data.filter((b) => b.status === 'confirmed');
  const requests = data.filter((b) => b.status === 'pending');
  const history = data.filter((b) => ['cancelled', 'completed'].includes(b.status));
  const items = { upcoming, requests, history }[tab];
  useEffect(() => {
    function receive(event) {
      if (!popup.current || event.source !== popup.current || event.data !== 'google-calendar-connected')
        return;
      popup.current.close();
      popup.current = null;
      setFeedback({ children: 'Google Calendar connected.' });
      retry();
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  async function calendar() {
    const win = window.open('', 'Google OAuth', 'width=600,height=700,left=200,top=100');
    if (!win) return setFeedback({ error: 'Allow pop-ups to connect Google Calendar.' });
    popup.current = win;
    try {
      const response = await API.get('/auth/google/connect');
      win.location.href = response.data.url;
    } catch {
      win.close();
      setFeedback({ error: 'Unable to connect Google Calendar. Try again.' });
    }
  }
  async function change(booking, status) {
    setBusy(true);
    setFeedback({});
    setModal(null);
    try {
      const result = await updateBookingStatusAPI(booking._id, status);
      setFeedback({ children: result.calendarSyncWarning || 'Session ' + status + '.' });
      retry();
    } catch (err) {
      setFeedback({ error: err.response?.data?.message || 'Unable to update session.' });
    } finally {
      setBusy(false);
    }
  }
  const close = () => setModal(null);
  return (
    <>
      <header className="between heading">
        <h1>Dashboard</h1>
        <Link className="btn primary" to="/browse">
          Find a partner <ArrowUpRight />
        </Link>
      </header>
      <section>
        <div className="between">
          <h2>Sessions</h2>
          {data.some(
            (b) => b.teacher?._id === user._id && ['confirmed', 'pending'].includes(b.status),
          ) && (
            <button className="quiet" onClick={calendar}>
              <CalendarPlus />
              Connect calendar
            </button>
          )}
        </div>
        <Tabs
          label="Session type"
          value={tab}
          onChange={setTab}
          items={{
            upcoming: 'Upcoming (' + upcoming.length + ')',
            requests: 'Requests (' + requests.length + ')',
            history: 'History (' + history.length + ')',
          }}
        />
        <Notice {...feedback} />
        {busy && <p role="status">Updating session…</p>}
        {loading ? (
          <p role="status" className="empty">
            Loading sessions…
          </p>
        ) : error ? (
          <Notice error={error} retry={retry} />
        ) : items.length ? (
          items.map((b) => (
            <Session
              key={b._id}
              booking={b}
              user={user}
              busy={busy}
              change={change}
              open={(type, booking) => setModal({ type, booking })}
            />
          ))
        ) : (
          <p className="empty">
            {tab === 'upcoming'
              ? 'No upcoming sessions.'
              : tab === 'requests'
                ? 'No pending requests.'
                : 'No completed or cancelled sessions.'}
            {tab === 'upcoming' && <Link to="/browse">Browse skills</Link>}
          </p>
        )}
      </section>
      <Suggestions />
      {modal &&
        (modal.type === 'review' ? (
          <Dialog title={'Review ' + modal.booking.skillTitle} close={close}>
            <ReviewForm
              bookingId={modal.booking._id}
              onCancel={close}
              onReviewSuccess={() => {
                close();
                setFeedback({ children: 'Review submitted.' });
                retry();
              }}
            />
          </Dialog>
        ) : (
          <Dialog
            title={modal.type === 'completed' ? 'Mark session complete?' : 'Cancel session?'}
            close={close}
          >
            <p>
              {modal.booking.skillTitle} · {modal.booking.timeSlot}
            </p>
            <div className="actions">
              <button onClick={close}>Go back</button>
              <button
                className={modal.type === 'completed' ? 'primary' : 'danger'}
                onClick={() => change(modal.booking, modal.type)}
              >
                {modal.type === 'completed' ? 'Mark complete' : 'Cancel session'}
              </button>
            </div>
          </Dialog>
        ))}
    </>
  );
}
