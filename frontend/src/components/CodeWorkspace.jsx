import { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';

export default function CodeWorkspace({ bookingId, socket }) {
  const [code, setCode] = useState('// Write code together here.'),
    [language, setLanguage] = useState('javascript');
  const [retry, setRetry] = useState(false);
  const [mode, setMode] = useState('loading');
  useEffect(() => {
    let active = true;
    const module = retry ? import('./editorEngine.js?retry') : import('./editorEngine');
    module.then(
      () => {
        if (active) setMode((current) => (current === 'loading' ? 'ready' : current));
      },
      () => {
        if (active) setMode('offline');
      },
    );
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!socket) return;
    function receive(data) {
      setCode(data.code);
      setLanguage(data.language);
    }
    socket.on('code-receive', receive);
    return () => socket.off('code-receive', receive);
  }, [socket]);
  function send(code, language) {
    setCode(code);
    setLanguage(language);
    socket?.emit('code-changed', { bookingId, code, language });
  }
  return (
    <div className="editor">
      <div className="between tools">
        <select
          aria-label="Programming language"
          value={language}
          onChange={(e) => send(code, e.target.value)}
        >
          {Object.entries({
            javascript: 'JavaScript',
            python: 'Python',
            java: 'Java',
            cpp: 'C++',
            html: 'HTML',
            css: 'CSS',
          }).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {mode === 'offline' && <small role="status">Editor unavailable. Using plain text.</small>}
        {(mode === 'plain' || mode === 'offline') && (
          <button
            onClick={() => {
              setMode('loading');
              setRetry((v) => !v);
            }}
          >
            Retry editor
          </button>
        )}
        {mode === 'loading' && <button onClick={() => setMode('plain')}>Use plain text</button>}
      </div>
      <div className="editor-body">
        {mode === 'loading' ? (
          <p role="status">Loading editor…</p>
        ) : mode !== 'ready' ? (
          <textarea
            spellCheck={false}
            aria-label="Shared code"
            value={code}
            onChange={(e) => send(e.target.value, language)}
          />
        ) : (
          <Editor
            height="100%"
            language={language}
            theme="skillswap"
            value={code}

            loading={<p role="status">Loading editor…</p>}
            onChange={(v) => send(v ?? '', language)}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              automaticLayout: true,
              scrollbar: { vertical: 'visible', horizontal: 'visible' },
            }}
          />
        )}
      </div>
    </div>
  );
}
