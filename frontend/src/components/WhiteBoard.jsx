import { useState, useEffect, useRef } from 'react';
import { Dialog } from './UI';

const colors = { Blue: '#60A5FA', Green: '#34D399', Red: '#F87171', White: '#FFFFFF' };
function draw(canvas, { x0, y0, x1, y1, color }) {
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.stroke();
}
function position(e) {
  const canvas = e.currentTarget,
    rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) * canvas.width) / rect.width,
    y: ((e.clientY - rect.top) * canvas.height) / rect.height,
  };
}
export default function Whiteboard({ bookingId, socket }) {
  const board = useRef(null),
    last = useRef(null);
  const [color, setColor] = useState(colors.Blue),
    [confirm, setConfirm] = useState(false);
  function clear() {
    const canvas = board.current;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }
  useEffect(() => {
    if (!socket) return;
    const receive = (data) => draw(board.current, data);
    socket.on('drawing-receive', receive);
    socket.on('clear-canvas-receive', clear);
    return () => {
      socket.off('drawing-receive', receive);
      socket.off('clear-canvas-receive', clear);
    };
  }, [socket]);
  function start(e) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = position(e);
  }
  function move(e) {
    if (!last.current || !e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const point = position(e),
      line = { x0: last.current.x, y0: last.current.y, x1: point.x, y1: point.y, color };
    draw(board.current, line);
    socket?.emit('drawing', { bookingId, ...line });
    last.current = point;
  }
  return (
    <>
      <div className="between tools">
        <div className="palette" role="group" aria-label="Pen color">
          {Object.entries(colors).map(([label, c]) => (
            <button key={c} aria-label={label} aria-pressed={c === color} onClick={() => setColor(c)}>
              <span style={{ backgroundColor: c }} />
            </button>
          ))}
        </div>
        <button onClick={() => setConfirm(true)}>Clear board</button>
      </div>
      <canvas
        aria-label="Shared whiteboard. Draw with a mouse, touch or pen."
        width="650"
        height="400"
        ref={board}
        onPointerDown={start}
        onPointerMove={move}
        onLostPointerCapture={() => {
          last.current = null;
        }}
      />
      {confirm && (
        <Dialog title="Clear the board for everyone?" close={() => setConfirm(false)}>
          <div className="actions">
            <button onClick={() => setConfirm(false)}>Keep drawing</button>
            <button
              className="danger"
              onClick={() => {
                clear();
                socket?.emit('clear-canvas', bookingId);
                setConfirm(false);
              }}
            >
              Clear board
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
