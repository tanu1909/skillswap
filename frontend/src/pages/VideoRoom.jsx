import { useEffect, useState, useRef } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { JitsiMeeting } from '@jitsi/react-sdk';
import { useAuth } from '../hooks/useAuth';
import { connectSocket } from '../api/socket';
import CodeWorkspace from '../components/CodeWorkspace';
import Whiteboard from '../components/WhiteBoard';
import { Tabs } from '../components/UI';

function Video({ bookingId }) {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState(Boolean(window.JitsiMeetExternalAPI));
  const [status, setStatus] = useState('Connecting to video…'),
    [attempt, setAttempt] = useState(0);
  const api = useRef(null);
  useEffect(
    () => () => {
      api.current?.dispose();
      api.current = null;
    },
    [attempt],
  );
  // The SDK caches failed script requests. Load the script first so retry stays local to video.
  useEffect(() => {
    if (window.JitsiMeetExternalAPI) {
      setLoaded(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://meet.jit.si/external_api.js';
    script.onload = () =>
      window.JitsiMeetExternalAPI ? setLoaded(true) : setStatus('Video unavailable.');
    script.onerror = () => setStatus('Unable to load video. Check your connection.');
    document.head.appendChild(script);
    return () => {
      script.onload = script.onerror = null;
      script.remove();
    };
  }, [attempt]);
  useEffect(() => {
    if (status !== 'Connecting to video…') return;
    const timer = setTimeout(() => setStatus('Video is taking longer than expected.'), 18000);
    return () => clearTimeout(timer);
  }, [status, attempt]);
  return (
    <div className="video">
      {status && (
        <div className="between tools" role="status">
          {status}
          <button
            onClick={() => {
              setStatus('Connecting to video…');
              setAttempt((n) => n + 1);
            }}
          >
            Reconnect
          </button>
        </div>
      )}
      <div className="meeting">
        {loaded && (
          <JitsiMeeting
            key={attempt}
            domain="meet.jit.si"
            roomName={'SkillSwap_Room_' + bookingId}
            configOverwrite={{
              startWithAudioMuted: false,
              startWithVideoMuted: false,
              disableThirdPartyRequests: false,
              enableWelcomePage: true,
              prejoinPageEnabled: true,
              remoteVideoMenu: { disableKick: false },
            }}
            interfaceConfigOverwrite={{
              TOOLBAR_BUTTONS: [
                'microphone',
                'camera',
                'closedcaptions',
                'desktop',
                'fullscreen',
                'hangup',
                'chat',
                'raisehand',
                'videoquality',
                'filmstrip',
              ],
              SHOW_JITSI_WATERMARK: false,
              MOBILE_APP_PROMO: false,
            }}
            userInfo={{
              displayName: user?.name || 'SkillSwap Peer',
              email: user?.email || 'unknown@skillswap.local',
            }}
            onApiReady={(instance) => {
              api.current = instance;
              setStatus('');
            }}
            onReadyToClose={() => setStatus('Call ended.')}
            getIFrameRef={(el) => {
              if (el) Object.assign(el.style, { height: '100%', width: '100%', display: 'block' });
            }}
          />
        )}
      </div>
    </div>
  );
}
export default function VideoRoom() {
  const { bookingId } = useParams(),
    { state } = useLocation();
  const [mode, setMode] = useState('code'),
    [split, setSplit] = useState(48);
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
      client.emit('join-classroom', bookingId);
      setConnection('Connected to server');
    });
    client.on('disconnect', () => setConnection('Connection lost'));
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
          <Video bookingId={bookingId} />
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
