import { scorePartner } from './utils/matching.js';
const goals = { terms: ['python', 'css'], offered: ['guitar'], available: ['Monday', 'Thursday'] };
const candidate = {
  skillsOffered: [
    { skill: 'Python', level: 'Expert' },
    { skill: 'CSS', level: 'Beginner' },
  ],
  skillsWanted: ['Guitar'],
  availability: [{ day: 'Monday' }, { day: 'Thursday' }],
  averageRating: 5,
};

test('explains all five matching factors', () => {
  const result = scorePartner(candidate, goals);
  expect(result.points).toEqual({
    skills: 40,
    exchange: 25,
    availability: 15,
    rating: 10,
    experience: 10,
  });
  expect(result.matchScore).toBe(100);
});
test('partial matches earn points only for the relevant skill', () => {
  const partial = scorePartner(
    { ...candidate, skillsWanted: [], availability: [], averageRating: 0 },
    { ...goals, terms: ['css', 'react'] },
  );
  expect(partial.matchScore).toBe(23);
  expect(partial.matchingSkills).toEqual(['css']);
});
test('missing preferences do not invent a reciprocal match', () => {
  const score = scorePartner(candidate, { terms: ['design'], offered: [] });
  expect(score.points.exchange).toBe(0);
  expect(score.points.availability).toBe(0);
  expect(score.points.experience).toBe(0);
});
