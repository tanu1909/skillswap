import { useEffect, useState, useRef } from 'react';
import { Video, Mic, MicOff, VideoOff, PhoneOff, ScreenShare, ExternalLink } from 'lucide-react';

const stop = (stream) => stream?.getTracks().forEach((track) => track.stop());

export default function VideoCall({ bookingId, socket, iceServers }) {
  const preview = useRef(null),
    remote = useRef(null),
    screen = useRef(null),
    pc = useRef(null);
  const capture = useRef(null),
    request = useRef(0);
  const [stream, setStream] = useState(null),
    [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false),
    [camera, setCamera] = useState(true),
    [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState(''),
    [error, setError] = useState(''),
    [audioBlocked, setAudioBlocked] = useState(false);
  const fallback = 'https://meet.jit.si/SkillSwap_Room_' + encodeURIComponent(bookingId);
  function release() {
    request.current++;
    stop(capture.current);
    stop(screen.current);
    capture.current = null;
    screen.current = null;
  }
  function hangup() {
    release();
    setStream(null);
    setSharing(false);
    setBusy(false);
    setStatus('');
    setError('');
    setAudioBlocked(false);
  }
  useEffect(() => {
    window.addEventListener('pagehide', hangup);
    return () => {
      window.removeEventListener('pagehide', hangup);
      release();
    };
  }, []);
  useEffect(() => {
    if (iceServers) return;
    // Keep devices open briefly during an automatic access-token reconnect.
    if (!socket || socket.connected) {
      hangup();
      return;
    }
    const timer = setTimeout(hangup, 10000);
    return () => clearTimeout(timer);
  }, [iceServers, socket]);
  useEffect(() => {
    preview.current.srcObject = sharing ? screen.current : stream;
  }, [stream, sharing]);
  async function join(video) {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      setError('This browser cannot start a call here. Open Jitsi in a new tab.');
      return;
    }
    const id = ++request.current;
    setBusy(true);
    setError('');
    try {
      const local = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      if (id !== request.current) {
        stop(local);
        return;
      }
      capture.current = local;
      for (const track of local.getTracks()) {
        track.onended = () => {
          if (capture.current !== local) return;
          hangup();
          setError(
            (track.kind === 'video' ? 'Camera' : 'Microphone') +
              ' disconnected. Check your device and rejoin.',
          );
        };
        if (track.readyState === 'ended') return track.onended();
      }
      setStream(local);
      setMuted(false);
      setCamera(video);
    } catch (err) {
      if (id === request.current)
        setError(
          err.name === 'NotAllowedError'
            ? 'Allow access in your browser’s site settings, then try again.'
            : 'Check that your devices are connected and available, or try audio only.',
        );
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (!stream || !iceServers || !socket) return;
    const player = remote.current;
    let peer,
      connection,
      timeout,
      active = true;
    const send = (type, payload) => {
      if (socket.connected) socket.emit('call-signal', { bookingId, type, to: peer, payload });
    };
    function close() {
      clearTimeout(timeout);
      connection?.close();
      connection = null;
      pc.current = null;
      peer = null;
      player.srcObject = null;
    }
    function failed() {
      close();
      setStatus('Call interrupted.');
      setError('The direct connection failed. Leave and rejoin, or both open Jitsi in a new tab.');
    }
    function create(from) {
      peer = from;
      const call = new RTCPeerConnection({ iceServers });
      connection = call;
      const video = screen.current?.getVideoTracks()[0] || stream.getVideoTracks()[0];
      const sender = video
        ? call.addTrack(video, stream)
        : socket.id < from
          ? call.addTransceiver('video', { direction: 'sendrecv', streams: [stream] }).sender
          : null;
      call.addTrack(stream.getAudioTracks()[0], stream);
      pc.current = { sender };
      const incoming = new MediaStream();

      call.ontrack = ({ track }) => {
        if (connection !== call) return;
        incoming.addTrack(track);
        const media = incoming;
        if (player.srcObject !== media) player.srcObject = media;
        player
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => {
            if (connection === call) setAudioBlocked(true);
          });
      };
      call.onicecandidate = ({ candidate }) => {
        if (candidate && connection === call) send('ice', candidate.toJSON());
      };
      setStatus('Connecting call…');
      timeout = setTimeout(failed, 25000);
      call.onconnectionstatechange = () => {
        if (call !== connection) return;
        if (call.connectionState === 'connected') {
          clearTimeout(timeout);
          setStatus('In call');
          setError('');
        }
        if (call.connectionState === 'failed') failed();
        if (call.connectionState === 'disconnected') setStatus('Connection interrupted…');
      };
      return call;
    }
    // Both browsers announce presence. The lower socket ID offers, avoiding simultaneous offers.
    async function handle({ from, to, type, payload }) {
      if (!active || (type !== 'hello' && type !== 'leave' && to !== socket.id)) return;
      if (type === 'leave') {
        if (peer === from) {
          close();
          setStatus('Your partner left. Waiting for them to rejoin.');
        }
        return;
      }
      if (peer && peer !== from) return;
      if (type === 'hello' || type === 'present') {
        if (connection) return;
        const call = create(from);
        if (type === 'hello') send('present');
        if (socket.id < from) {
          await call.setLocalDescription(await call.createOffer());
          if (connection === call) send('offer', call.localDescription.sdp);
        }
        return;
      }
      const call = connection;
      if (!call || peer !== from) return;
      if (type === 'offer') {
        await call.setRemoteDescription({ type, sdp: payload });
        if (connection !== call) return;
        if (!pc.current.sender) {
          const transceiver = call.getTransceivers().find((t) => t.receiver.track.kind === 'video');
          transceiver.direction = 'sendrecv';
          pc.current.sender = transceiver.sender;
          await transceiver.sender.replaceTrack(screen.current?.getVideoTracks()[0] || null);
        }
        await call.setLocalDescription(await call.createAnswer());
        if (connection === call) send('answer', call.localDescription.sdp);
      } else if (type === 'answer') await call.setRemoteDescription({ type, sdp: payload });
      else if (type === 'ice') await call.addIceCandidate(payload);
    }
    // Serialize descriptions and candidates, including early ICE during negotiation.
    let queue = Promise.resolve();
    const signal = (data) => {
      queue = queue
        .then(() => handle(data))
        .catch(() => {
          if (active) failed();
        });
    };
    socket.on('call-signal', signal);
    setStatus('Waiting for your partner to join…');
    send('hello');
    return () => {
      active = false;
      socket.off('call-signal', signal);
      send('leave');
      close();
    };
  }, [stream, iceServers, socket, bookingId]);

  function toggleAudio() {
    stream.getAudioTracks()[0].enabled = muted;
    setMuted(!muted);
  }
  function toggleCamera() {
    stream.getVideoTracks()[0].enabled = !camera;
    setCamera(!camera);
  }
  async function share() {
    const local = stream;
    try {
      if (screen.current) {
        const old = screen.current;
        screen.current = null;
        stop(old);
        setSharing(false);
        await pc.current?.sender?.replaceTrack(local.getVideoTracks()[0] || null);
        return;
      }
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (local !== capture.current) {
        stop(display);
        return;
      }
      screen.current = display;
      const track = display.getVideoTracks()[0];
      track.onended = () => {
        if (screen.current === display) void share();
      };
      await pc.current?.sender?.replaceTrack(track);
      if (display === screen.current) setSharing(true);
    } catch (err) {
      stop(screen.current);
      screen.current = null;
      setSharing(false);
      if (err.name !== 'NotAllowedError') setError('Screen sharing is unavailable.');
    }
  }
  return (
    <section className="video" aria-label="Video call">
      <div className="call-stage">
        <video ref={remote} autoPlay playsInline aria-label="Partner video" />
        <video
          ref={preview}
          className="preview"
          autoPlay
          muted
          playsInline
          hidden={!stream || (!camera && !sharing)}
          aria-label="Your preview"
        />
        {!stream && (
          <div className="call-start">
            <Video />
            <h2>Video call</h2>
            <p>Join with your partner while you work together.</p>
            <button className="primary" disabled={!iceServers || busy} onClick={() => join(true)}>
              {busy ? 'Waiting for permission…' : 'Join video call'}
            </button>
            <button disabled={!iceServers || busy} onClick={() => join(false)}>
              Audio only
            </button>
          </div>
        )}
      </div>
      <div className="call-controls">
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        {stream && (
          <>
            <small role="status">{status}</small>
            {audioBlocked && (
              <button
                onClick={() =>
                  remote.current
                    .play()
                    .then(() => setAudioBlocked(false))
                    .catch(() => setError('Allow media playback in your browser.'))
                }
              >
                Play partner audio
              </button>
            )}
            <div className="row">
              <button
                onClick={toggleAudio}
                aria-label={muted ? 'Unmute' : 'Mute'}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <MicOff /> : <Mic />}
              </button>
              {stream.getVideoTracks().length > 0 && (
                <button
                  disabled={sharing}
                  onClick={toggleCamera}
                  aria-label={camera ? 'Turn camera off' : 'Turn camera on'}
                  title={camera ? 'Turn camera off' : 'Turn camera on'}
                >
                  {camera ? <Video /> : <VideoOff />}
                </button>
              )}
              {navigator.mediaDevices?.getDisplayMedia && (
                <button
                  onClick={share}
                  title={sharing ? 'Stop sharing' : 'Share screen'}
                  aria-label={sharing ? 'Stop sharing' : 'Share screen'}
                  aria-pressed={sharing}
                >
                  <ScreenShare />
                </button>
              )}
              <button className="danger" onClick={hangup}>
                <PhoneOff />
                Hang up
              </button>
            </div>
          </>
        )}
        {iceServers && (
          <a href={fallback} onClick={hangup} target="_blank" rel="noopener noreferrer">
            Open Jitsi in a new tab <ExternalLink />
          </a>
        )}
      </div>
    </section>
  );
}
