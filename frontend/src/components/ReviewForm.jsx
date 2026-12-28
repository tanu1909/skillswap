import React, { useState } from 'react';
import { createReviewAPI } from '../api/review.api.js';
import { Notice } from './UI';

function ReviewForm({ bookingId, onReviewSuccess, onCancel }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await createReviewAPI({
        bookingId,
        rating,
        comment: comment.trim(),
      });

      if (onReviewSuccess) onReviewSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit review.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <fieldset>
        <legend>Rating</legend>
        <div className="row stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
              />
              {n}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Review
        <textarea required value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <Notice error={error} />
      <div className="actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button className="primary" disabled={loading || !comment.trim()}>
          {loading ? 'Submitting…' : 'Submit review'}
        </button>
      </div>
    </form>
  );
}
export default ReviewForm;
