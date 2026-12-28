import { useEffect, useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import VideoCall from '../components/VideoCall';
import { connectSocket } from '../api/socket';
import CodeWorkspace from '../components/CodeWorkspace';
import Whiteboard from '../components/WhiteBoard';
import { Tabs } from '../components/UI';

export default function VideoRoom() {
  const { bookingId } = useParams(),
    { state } = useLocation();
  const [mode, setMode] = useState('code'),
    [split, setSplit] = useState(48);
  const [iceServers, setIceServers] = useState(null);
  const [socket, setSocket] = useState(null),
    [connection, setConnection] = useState('Connecting…');
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 840px)').matches);
  const [video, setVideo] = useState(true);
  useEffect(() => {
    const media = matchMedia('(max-width: 840px)');
    const resize = () => setMobile(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    const client = connectSocket();
    setSocket(client);
    client.on('connect', () => {
      setConnection('Checking session…');
      client.timeout(15000).emit('join-classroom', bookingId, (error, result) => {
        if (!client.connected) return;
        setIceServers(result?.ok ? result.iceServers : null);
        setConnection(
          error
            ? 'Could not verify the session. Reload to retry.'
            : result?.ok
              ? 'Classroom connected'
              : 'This session is unavailable or unconfirmed.',
        );
      });
    });
    client.on('disconnect', () => {
      setIceServers(null);
      setConnection('Connection lost. Reconnecting…');
    });
    client.on('classroom-ended', () => {
      setIceServers(null);
      setConnection('Session ended');
    });
    client.on('connect_error', () => setConnection('Sharing unavailable'));
    return () => client.removeAllListeners().disconnect();
  }, [bookingId]);
  return (
    <main className="classroom">
      <header className="between">
        <div>
          <h1>{state?.skillTitle || 'Classroom'}</h1>
          <small role="status">{connection}</small>
        </div>
        <Link className="btn" to="/dashboard">
          Leave session
        </Link>
      </header>
      <div className="between">
        <Tabs
          label="Workspace"
          items={{ ...(mobile && { video: 'Video' }), code: 'Code editor', board: 'Whiteboard' }}
          value={mobile && video ? 'video' : mode}
          onChange={(next) => {
            setVideo(next === 'video');
            if (next !== 'video') setMode(next);
          }}
        />
        {!mobile && (
          <label className="resize">
            Video width
            <input
              type="range"
              value={split}
              min={30}
              max={68}
              onChange={(e) => setSplit(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="panes" style={{ '--split': split + '%' }}>
        <div hidden={mobile && !video}>
          <VideoCall key={bookingId} bookingId={bookingId} socket={socket} iceServers={iceServers} />
        </div>
        <div hidden={mobile && video}>
          <div className="tool" hidden={mode !== 'code'}>
            <CodeWorkspace socket={socket} bookingId={bookingId} />
          </div>
          <div className="tool" hidden={mode !== 'board'}>
            <Whiteboard socket={socket} bookingId={bookingId} />
          </div>
        </div>
      </div>
    </main>
  );
}
