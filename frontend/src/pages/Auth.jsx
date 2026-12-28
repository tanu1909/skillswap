import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Brand, Password, Notice } from '../components/UI';
export default function Auth({ registerMode = false }) {
  const { register, login, expired } = useAuth();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await (registerMode ? register : login)(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to connect. Please try again.');
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div>
        <Brand />
        <h1>{registerMode ? 'Create your account' : 'Sign in'}</h1>
        <form onSubmit={submit} className="stack" aria-busy={busy}>
          {registerMode && (
            <label>
              Full name
              <input name="name" autoComplete="name" required />
            </label>
          )}
          <label>
            Email address
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <Password
            label={registerMode ? 'Password (at least 6 characters)' : 'Password'}
            name="password"
            minLength={registerMode ? 6 : undefined}
            autoComplete={registerMode ? 'new-password' : 'current-password'}
          />
          {!registerMode && <Link to="/forgot">Forgot password?</Link>}
          <Notice
            error={
              error || (!registerMode && expired ? 'Your session expired. Please sign in again.' : '')
            }
          />
          <button className="primary" disabled={busy}>
            {busy
              ? registerMode
                ? 'Creating account…'
                : 'Signing in…'
              : registerMode
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>
        <p>
          {registerMode ? 'Already have an account? ' : 'New to SkillSwap? '}
          <Link to={registerMode ? '/login' : '/register'}>
            {registerMode ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}
