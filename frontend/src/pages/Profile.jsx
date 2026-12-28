import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useResource } from '../hooks/useResource';
import { getUserProfileAPI, updateMyProfileAPI, weekdays } from '../api/user.api';
import { Notice, Tabs } from '../components/UI';
import { ProfileDetails } from '../components/ProfileDetails';
import { Skills, Picture, Security } from '../components/ProfileFields';
const editable = ({
  name,
  bio = '',
  location = '',
  avatar = '',
  skillsOffered = [],
  skillsWanted = [],
  availability = [],
}) => ({ name, bio, location, avatar, skillsOffered, skillsWanted, availability });

function Editor({ initial }) {
  const { updateUser } = useAuth();
  const [saved, setSaved] = useState(() => ({ ...initial, ...editable(initial) })),
    [draft, setDraft] = useState(() => editable(saved));
  const [tab, setTab] = useState('edit'),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState({});
  const dirty = Object.keys(draft).some((key) => draft[key] !== saved[key]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function change(key, value) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setNotice({});
  }
  async function save(e) {
    e.preventDefault();
    if (!draft.name.trim()) return setNotice({ error: 'Enter your name.' });
    setBusy(true);
    setNotice({});
    try {
      const profile = await updateMyProfileAPI({ ...draft, name: draft.name.trim() });
      const fields = editable(profile);
      setSaved({ ...profile, ...fields });
      setDraft(fields);
      updateUser(fields);
      setNotice({ children: 'Profile saved.' });
    } catch (err) {
      setNotice({ error: err.response?.data?.message || 'Unable to save your changes.' });
    } finally {
      setBusy(false);
    }
  }
  const missing = Object.entries({
    name: draft.name.trim(),
    bio: draft.bio.trim(),
    location: draft.location.trim(),
    photo: draft.avatar,
    'teaching skills': draft.skillsOffered.length,
    'learning goals': draft.skillsWanted.length,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  return (
    <div className="measure">
      <header className="between heading">
        <h1>Settings</h1>
        <Link to="/profile/view">View profile</Link>
      </header>
      <Tabs
        label="Settings"
        value={tab}
        onChange={setTab}
        items={{ edit: 'Edit profile', security: 'Security', stats: 'Stats & reviews' }}
      />
      <div className="settings">
        <div hidden={tab !== 'edit'}>
          <form onSubmit={save}>
            <fieldset disabled={busy} className="stack">
              <h2>Personal information</h2>
              <small>
                {Math.round(((6 - missing.length) * 100) / 6)}% complete
                {missing.length ? ' · Add ' + missing.join(', ') : ''}
              </small>
              <Picture value={draft} change={(v) => change('avatar', v)} />
              <div className="split">
                <label>
                  Full name
                  <input
                    autoComplete="name"
                    required
                    value={draft.name}
                    onChange={(e) => change('name', e.target.value)}
                  />
                </label>
                <label>
                  Location
                  <input value={draft.location} onChange={(e) => change('location', e.target.value)} />
                </label>
              </div>
              <label>
                About you
                <textarea value={draft.bio} onChange={(e) => change('bio', e.target.value)} />
              </label>
              <fieldset>
                <legend>Available to teach</legend>
                <div className="row days">
                  {weekdays.map((day) => (
                    <label key={day}>
                      <input
                        type="checkbox"
                        checked={draft.availability.some((a) => a.day === day)}
                        onChange={(e) =>
                          change(
                            'availability',
                            e.target.checked
                              ? [...draft.availability, { day, timeSlots: [] }]
                              : draft.availability.filter((a) => a.day !== day),
                          )
                        }
                      />
                      {day}
                    </label>
                  ))}
                </div>
              </fieldset>
              <h2>Skills</h2>
              <Skills teaching values={draft.skillsOffered} change={(v) => change('skillsOffered', v)} />
              <Skills values={draft.skillsWanted} change={(v) => change('skillsWanted', v)} />
            </fieldset>
            <div className="savebar between">
              <Notice {...notice} />
              {dirty && !notice.error && <small>Unsaved changes</small>}
              <div className="actions">
                <button
                  type="button"
                  disabled={busy || !dirty}
                  onClick={() => {
                    setDraft(editable(saved));
                    setNotice({});
                  }}
                >
                  Discard
                </button>
                <button className="primary" disabled={busy || !dirty}>
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
        {tab === 'security' && <Security profile={saved} />}
        {tab === 'stats' && <ProfileDetails profile={saved} />}
      </div>
    </div>
  );
}
export default function Profile() {
  const { user } = useAuth();
  const { data, error, loading, retry } = useResource(getUserProfileAPI, user._id);
  if (loading) return <p role="status">Loading settings…</p>;
  if (error) return <Notice error={error} retry={retry} />;
  return <Editor initial={data} />;
}
