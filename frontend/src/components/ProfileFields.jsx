import API from '../api/axios';
import { useState, useRef } from 'react';
import { X } from 'lucide-react';
import { Avatar, Notice, Password } from './UI';
import { changePasswordAPI } from '../api/user.api';
import { memberSince } from './ProfileDetails';
export function Picture({ value, change }) {
  const file = useRef(null),
    [error, setError] = useState('');
  function read(e) {
    const image = e.target.files[0];
    if (!image) return;
    e.target.value = '';
    if (
      !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(image.type) ||
      image.size > 2 * 1024 * 1024
    )
      return setError('Choose a JPG, PNG, GIF or WebP file up to 2 MB.');
    setError('');
    const reader = new FileReader();
    reader.onload = () => change(reader.result);
    reader.onerror = () => setError('Could not read this image.');
    reader.readAsDataURL(image);
  }
  return (
    <div>
      <div className="row">
        <Avatar person={value} large />
        <input
          hidden
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={read}
        />
        <button type="button" onClick={() => file.current.click()}>
          Change photo
        </button>
        {value.avatar && (
          <button type="button" className="quiet" onClick={() => change('')}>
            Remove photo
          </button>
        )}
      </div>
      <Notice error={error} />
    </div>
  );
}
export function Skills({ teaching = false, values, change }) {
  const [name, setName] = useState(''),
    [level, setLevel] = useState('Intermediate'),
    [error, setError] = useState('');
  const label = teaching ? 'Skill you can teach' : 'Skill you want to learn';
  const title = (v) => (teaching ? v.skill : v);
  function add() {
    const skill = name.trim();
    if (!skill) return;
    if (values.some((v) => title(v).toLowerCase() === skill.toLowerCase()))
      return setError('This skill is already listed.');
    change([...values, teaching ? { skill, level } : skill]);
    setName('');
    setError('');
  }
  return (
    <div>
      <div className="row skill-input">
        <label className="grow">
          {label}
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
        </label>
        {teaching && (
          <label>
            Experience
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              {['Beginner', 'Intermediate', 'Expert'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" onClick={add} disabled={!name.trim()}>
          Add skill
        </button>
      </div>
      <Notice error={error} />
      {values.map((v, i) => (
        <div key={i} className="between line">
          <span>
            {title(v)} {teaching && <small> · {v.level}</small>}
          </span>
          <button
            className="quiet"
            aria-label={'Remove ' + title(v)}
            type="button"
            onClick={() => {
              change(values.filter((_, j) => j !== i));
              setError('');
            }}
          >
            <X />
          </button>
        </div>
      ))}
    </div>
  );
}
export function Security({ profile }) {
  const [mail, setMail] = useState({});
  async function verify() {
    setMail({ busy: true });
    try {
      const { data } = await API.post('/auth/resend');
      setMail({ children: data.message });
    } catch (err) {
      setMail({ error: err.response?.data?.message || 'Unable to send email.' });
    }
  }
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState({});
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const { currentPassword, newPassword, confirm } = Object.fromEntries(new FormData(form));
    if (confirm !== newPassword) return setNotice({ error: 'New passwords do not match.' });
    setBusy(true);
    setNotice({});
    try {
      await changePasswordAPI({ currentPassword, newPassword });
      form.reset();
      setNotice({ children: 'Password changed.' });
    } catch (err) {
      setNotice({ error: err.response?.data?.message || 'Could not change your password.' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <dl className="facts">
        <dt>Email</dt>
        <dd>{profile.email}</dd>
        <dt>Account</dt>
        <dd>{profile.isVerified ? 'Verified' : 'Unverified'}</dd>
        <dt>Member since</dt>
        <dd>{memberSince(profile.createdAt)}</dd>
      </dl>
      {!profile.isVerified && (
        <div>
          <button disabled={mail.busy} onClick={verify}>
            {mail.busy ? 'Sending…' : 'Send verification email'}
          </button>
          <Notice {...mail} />
        </div>
      )}
      <form className="stack security" onSubmit={submit}>
        <h2>Change password</h2>
        <Password name="currentPassword" label="Current password" />
        <Password
          name="newPassword"
          autoComplete="new-password"
          minLength={6}
          label="New password (6 or more characters)"
        />
        <Password name="confirm" autoComplete="new-password" label="Confirm new password" />
        <Notice {...notice} />
        <button className="primary" disabled={busy}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </div>
  );
}
