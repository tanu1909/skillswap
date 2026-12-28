import React, { useState, useEffect, useRef } from 'react';
import { connectSocket } from '../api/socket.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { getChatHistoryAPI } from '../api/chat.api.js';
import { useLocation, Link } from 'react-router-dom';
import { Notice } from '../components/UI';

function Chat() {
  const { state } = useLocation();
  return <Conversation key={state?.partnerId} />;
}

function Conversation() {
  const { user } = useAuth();
  const routerLocation = useLocation();
  const messagesEndRef = useRef(null);

  const { partnerId, partnerName } = routerLocation.state || {};

  const [messages, setMessages] = useState([]);
  const [typedText, setTypedText] = useState('');
  const [socket, setSocket] = useState(null);
  const [loading, setLoading] = useState(true);

  const [cursor, setCursor] = useState(null);
  const [paging, setPaging] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [reload, setReload] = useState(0);
  const stream = useRef(null);

  useEffect(() => {
    if (!user?._id || !partnerId) return;
    let active = true;
    setHistoryError('');
    setLoading(true);
    const client = connectSocket();
    setSocket(client);
    client.on('connect', () => {
      client.emit('join_room', { counterpartId: partnerId });
      setConnected(true);
      setError('');
    });
    client.on('disconnect', () => setConnected(false));
    client.on('connect_error', () =>
      setError('Chat unavailable. Check your connection or sign in again.'),
    );
    client.on('chat_error', setError);
    client.on('receive_message', (message) => {
      setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
    });
    getChatHistoryAPI(partnerId)
      .then((page) => {
        if (!active) return;
        setMessages((prev) => [
          ...page.messages,
          ...prev.filter((m) => !page.messages.some((p) => p._id === m._id)),
        ]);
        setCursor(page.nextCursor);
      })
      .catch(() => {
        if (active) setHistoryError('Unable to load messages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      client.removeAllListeners().disconnect();
    };
  }, [user?._id, partnerId, reload]);

  const loadOlder = async () => {
    setPaging(true);
    setError('');
    try {
      const page = await getChatHistoryAPI(partnerId, cursor);
      const height = stream.current.scrollHeight;
      setMessages((prev) => [
        ...page.messages.filter((m) => !prev.some((p) => p._id === m._id)),
        ...prev,
      ]);
      setCursor(page.nextCursor);
      requestAnimationFrame(() => {
        if (stream.current) stream.current.scrollTop += stream.current.scrollHeight - height;
      });
    } catch {
      setError('Unable to load older messages.');
    } finally {
      setPaging(false);
    }
  };

  const latest = messages.at(-1)?._id;
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [latest, loading]);

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!typedText.trim() || !socket?.connected) return;

    const messagePayload = {
      receiverId: partnerId,
      text: typedText.trim(),
    };

    // Emit event directly to backend socket instance
    setError('');
    socket.emit('send_message', messagePayload);
    setTypedText('');
  };

  if (!partnerId)
    return (
      <>
        <h1>Messages</h1>
        <p className="empty">
          Select a partner from your <Link to="/dashboard">dashboard</Link> to start a conversation.
        </p>
      </>
    );
  const day = (m) =>
    m?.createdAt
      ? new Date(m.createdAt).toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '';
  return (
    <div className="chat">
      <header className="between section-title">
        <div>
          <h1>{partnerName}</h1>
          <small role="status">{connected ? 'Connected' : error ? 'Disconnected' : 'Connecting…'}</small>
        </div>
        <Link to="/dashboard">Dashboard</Link>
      </header>
      <Notice error={error} />
      <Notice error={historyError} retry={() => setReload((n) => n + 1)} />
      <div className="stream" role="log" aria-label="Messages" tabIndex={0} ref={stream}>
        {cursor && (
          <button disabled={paging} onClick={loadOlder}>
            {paging ? 'Loading…' : 'Load older messages'}
          </button>
        )}
        {loading ? (
          <p className="empty">Loading messages…</p>
        ) : !messages.length && !historyError ? (
          <p className="empty">Start a conversation with {partnerName}.</p>
        ) : (
          messages.map((m, i) => {
            const mine = (m.sender?._id || m.sender) === user._id;
            return (
              <React.Fragment key={m._id}>
                {day(m) !== day(messages[i - 1]) && <div className="day">{day(m)}</div>}
                <div className={mine ? 'bubble mine' : 'bubble'}>
                  <small>
                    {mine ? 'You' : partnerName}{' '}
                    {m.createdAt && (
                      <time dateTime={m.createdAt}>
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    )}
                  </small>
                  <div>{m.text}</div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>
      <form className="row compose" onSubmit={handleSendMessage}>
        <input
          className="grow"
          maxLength={4000}
          aria-label="Message"
          placeholder="Write a message"
          required
          value={typedText}
          onChange={(e) => setTypedText(e.target.value)}
        />
        <button className="primary" disabled={!connected || !typedText.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
export default Chat;
