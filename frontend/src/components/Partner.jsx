import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Rating, MessageLink, Dialog } from './UI';
import BookingPanel from './BookingPanel';
export default function Partner({ person: p, search }) {
  const [booking, setBooking] = useState(false);
  const skills = p.skillsOffered.map((s) => s.skill);
  const [skill, setSkill] = useState(
    () =>
      skills.find((s) => s.toLowerCase() === search?.toLowerCase()) ||
      skills.find((s) => s.toLowerCase().includes(search?.toLowerCase())) ||
      (skills.length === 1 ? skills[0] : ''),
  );
  const url = '/users/' + p._id;
  return (
    <article className="partner">
      <Avatar person={p} />
      <div className="details">
        <div className="row">
          <h3>
            <Link to={url}>{p.name}</Link>
          </h3>
          <Rating average={p.averageRating} count={p.reviewCount} />
        </div>
        {(p.location || p.availability?.length > 0) && (
          <small>
            {[p.location, p.availability?.map((a) => a.day).join(', ')].filter(Boolean).join(' · ')}
          </small>
        )}
        {p.bio && <p className={search ? '' : 'excerpt'}>{p.bio}</p>}
        <dl className="facts">
          <dt>Teaches</dt>
          <dd>
            {search
              ? p.skillsOffered.map((s) => s.skill + ' (' + s.level + ')').join(', ')
              : (p.matchingSkills?.length ? p.matchingSkills : skills).join(', ')}
          </dd>
          {p.mutualMatches?.length > 0 ? (
            <>
              <dt>Can learn from you</dt>
              <dd className="accent">{p.mutualMatches.join(', ')}</dd>
            </>
          ) : (
            p.skillsWanted?.length > 0 && (
              <>
                <dt>Learning</dt>
                <dd>{p.skillsWanted.join(', ')}</dd>
              </>
            )
          )}
        </dl>
        {!search && p.points && (
          <details>
            <summary>{p.matchScore}% match · Why this partner?</summary>
            <dl className="facts">
              <dt>Skills you want</dt>
              <dd>{p.points.skills}/40</dd>
              <dt>Mutual exchange</dt>
              <dd>{p.points.exchange}/25</dd>
              <dt>Shared days</dt>
              <dd>
                {p.points.availability}/15 {p.commonDays.join(', ')}
              </dd>
              <dt>Review rating</dt>
              <dd>{p.points.rating}/10</dd>
              <dt>Teaching level</dt>
              <dd>{p.points.experience}/10</dd>
            </dl>
          </details>
        )}
        {p.receivedReviewsData?.length > 0 && (
          <details>
            <summary>Read reviews</summary>
            {p.receivedReviewsData.map((r, i) => (
              <p key={i}>
                {r.rating}/5 · {r.comment}
              </p>
            ))}
          </details>
        )}
      </div>
      <div className="actions">
        <Link className="btn" to={url}>
          View profile
        </Link>
        {search ? (
          <button className="primary" onClick={() => setBooking(true)}>
            Request session
          </button>
        ) : (
          <MessageLink person={p} />
        )}
      </div>
      {booking && (
        <Dialog title={'Learn with ' + p.name} close={() => setBooking(false)}>
          <label>
            Skill
            <select value={skill} onChange={(e) => setSkill(e.target.value)}>
              <option value="">Choose a skill</option>
              {skills.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {skill && (
            <BookingPanel
              key={skill}
              teacherId={p._id}
              skillTitle={skill}
              close={() => setBooking(false)}
            />
          )}
        </Dialog>
      )}
    </article>
  );
}
