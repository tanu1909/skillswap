import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Brand, Password, Notice } from '../components/UI';
import API, { setSession, storedUser } from '../api/axios';
const labels = { forgot: 'Send reset link', reset: 'Reset password', verify: 'Verify email' };
export default function AccountLink({ action }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const { data } = await API.post('/auth/' + action, { ...fields, token: location.hash.slice(1) });
      if (action === 'reset') setSession(null);
      if (action === 'verify' && storedUser()?._id === data.userId)
        setSession({ ...storedUser(), isVerified: true });
      history.replaceState(null, '', location.pathname);
      setMessage(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to connect. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div>
        <Brand />
        <h1>{labels[action]}</h1>
        {message ? (
          <Notice>{message}</Notice>
        ) : (
          <form className="stack" onSubmit={submit}>
            {action === 'forgot' && (
              <label>
                Email address
                <input type="email" name="email" autoComplete="email" required />
              </label>
            )}
            {action === 'reset' && (
              <Password
                label="New password (6 or more characters)"
                name="password"
                minLength={6}
                autoComplete="new-password"
              />
            )}
            <Notice error={error} />
            <button disabled={busy} className="primary">
              {busy ? 'Please wait…' : labels[action]}
            </button>
          </form>
        )}
        <p>
          <Link to="/login">{storedUser() ? 'Return to dashboard' : 'Sign in'}</Link>
        </p>
      </div>
    </main>
  );
}
