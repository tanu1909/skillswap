const skillKey = (text) => text.trim().toLowerCase();
const levels = { Beginner: 3, Intermediate: 7, Expert: 10 };
const matches = (value, target) => skillKey(value).includes(target);

export function scorePartner(profile, options, highlighted = []) {
  const { terms, offered, available = [] } = options;
  const matchingSkills = terms.filter((term) =>
    profile.skillsOffered.some((s) => matches(s.skill, term)),
  );
  const mutualMatches = offered.filter((term) => profile.skillsWanted.some((s) => matches(s, term)));
  const commonDays = available.filter((day) => profile.availability?.some((a) => a.day === day));
  const relevant = profile.skillsOffered.filter(
    (s) => matchingSkills.some((term) => matches(s.skill, term)) || highlighted.includes(s.skill),
  );
  const points = {
    skills: Math.round((40 * matchingSkills.length) / Math.max(1, terms.length)),
    exchange: mutualMatches.length ? 25 : 0,
    availability: Math.round((15 * commonDays.length) / Math.max(1, available.length)),
    rating: Math.round(Math.min(5, profile.averageRating || 0) * 2),
    experience: Math.max(0, ...relevant.map((s) => levels[s.level] || 0)),
  };
  return {
    ...profile,
    matchingSkills: matchingSkills.length ? matchingSkills : highlighted,
    mutualMatches,
    commonDays,
    points,
    matchScore: Object.values(points).reduce((sum, n) => sum + n, 0),
  };
}
