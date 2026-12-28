import { useEffect, useRef, useState, useId } from 'react';
import { Link } from 'react-router-dom';
import { X, Star } from 'lucide-react';

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" width="32" height="32" alt="" />
      SkillSwap
    </span>
  );
}
export function Avatar({ person, large = false }) {
  const [broken, setBroken] = useState('');
  const initials = person.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
  return (
    <span className={'avatar' + (large ? ' large' : '')} aria-hidden="true">
      {person.avatar && broken !== person.avatar ? (
        <img alt="" src={person.avatar} onError={() => setBroken(person.avatar)} />
      ) : (
        initials
      )}
    </span>
  );
}
export function Notice({ error, children, retry }) {
  if (!error && !children) return null;
  return (
    <div className={'notice ' + (error ? 'error' : '')} role={error ? 'alert' : 'status'}>
      {error || children}
      {retry && (
        <button onClick={retry} type="button">
          Retry
        </button>
      )}
    </div>
  );
}
export function Dialog({ title, close, children }) {
  const ref = useRef(null),
    id = useId();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="between">
        <h2 id={id}>{title}</h2>
        <button className="quiet" type="button" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Password({ label, autoComplete = 'current-password', ...props }) {
  const [show, setShow] = useState(false),
    id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          {...props}
        />
        <button
          type="button"
          className="quiet"
          aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}
          onClick={() => setShow(!show)}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );
}
export function MessageLink({ person }) {
  return (
    <Link className="btn" to="/chat" state={{ partnerId: person._id, partnerName: person.name }}>
      Message
    </Link>
  );
}
export function Rating({ average, count }) {
  return count ? (
    <span className="rating">
      <Star size={15} aria-hidden="true" />
      {Number(average).toFixed(1)}{' '}
      <span className="muted">
        ({count} {count === 1 ? 'review' : 'reviews'})
      </span>
    </span>
  ) : (
    <small>No reviews yet</small>
  );
}
export function Tabs({ items, value, onChange, label }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {Object.entries(items).map(([key, name]) => (
        <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}
