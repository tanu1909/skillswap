import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getUserProfileAPI } from '../api/user.api';
import { useResource } from '../hooks/useResource';
import { Avatar, Notice, MessageLink } from '../components/UI';
import { ProfileDetails, memberSince } from '../components/ProfileDetails';
export default function ViewProfile() {
  const { user } = useAuth(),
    { id } = useParams();
  const { data: p, error, loading, retry } = useResource(getUserProfileAPI, id || user._id);
  if (loading) return <p role="status">Loading profile…</p>;
  if (error) return <Notice error={error} retry={retry} />;
  return (
    <div className="measure">
      <header className="between heading">
        <div className="row">
          <Avatar large person={p} />
          <div>
            <h1>{p.name}</h1>
            <p>
              {[
                p.location,
                p.isVerified && 'Verified',
                p.createdAt && 'Member since ' + memberSince(p.createdAt),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <small>{p.email}</small>
          </div>
        </div>
        {p._id === user._id ? (
          <Link className="btn primary" to="/profile">
            Edit profile
          </Link>
        ) : (
          <MessageLink person={p} />
        )}
      </header>
      {p.bio && (
        <section>
          <h2>About</h2>
          <p className="bio">{p.bio}</p>
        </section>
      )}
      <ProfileDetails key={p._id} profile={p} />
    </div>
  );
}
