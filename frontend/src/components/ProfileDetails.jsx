import { useResource } from '../hooks/useResource';
import { getUserReviewsAPI } from '../api/review.api';
import { Avatar, Notice, Rating } from './UI';
export function memberSince(date) {
  return date && new Date(date).toLocaleDateString('en', { month: 'long', year: 'numeric' });
}
export function ProfileDetails({ profile: p }) {
  const { data: reviews = [], loading, error, retry } = useResource(getUserReviewsAPI, p._id);
  const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  return (
    <>
      <section>
        <h2 className="section-title">Teaching ({p.skillsOffered.length})</h2>
        {p.skillsOffered.map(({ skill, level }, i) => (
          <div key={i} className="line between">
            <strong>{skill}</strong>
            <span className="muted">{level}</span>
          </div>
        ))}
        {!p.skillsOffered.length && <p className="empty">No teaching skills listed.</p>}
      </section>
      <section className="split">
        <div>
          <h2>Learning ({p.skillsWanted.length})</h2>
          <p>{p.skillsWanted.join(', ') || 'No learning goals listed.'}</p>
        </div>
        <div>
          <h2>Availability</h2>
          <p>{p.availability?.map((a) => a.day).join(', ') || 'Ask about availability.'}</p>
        </div>
      </section>
      <section>
        <div className="between section-title">
          <h2>Reviews</h2>
          {!loading && !error && <Rating average={avg} count={reviews.length} />}
        </div>
        {loading && <p role="status">Loading reviews…</p>}
        <Notice error={error} retry={retry} />
        {reviews.map((r) => (
          <article key={r._id} className="line">
            <div className="row">
              <Avatar person={r.reviewer || { name: 'Anonymous' }} />
              <strong>{r.reviewer?.name || 'Anonymous'}</strong>
              <span>{r.rating}/5</span>
              <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString()}</time>
            </div>
            <p>{r.comment}</p>
          </article>
        ))}
      </section>
    </>
  );
}
