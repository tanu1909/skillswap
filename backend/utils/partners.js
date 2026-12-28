import { scorePartner } from './matching.js';
import mongoose from 'mongoose';
import User from '../models/User.model.js';
import { rankedHits } from './elastic.js';

const normalize = (value) => (value || '').trim().toLowerCase();
const literal = (value) => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const unique = (list) => [...new Set(list.map(normalize).filter(Boolean))].slice(0, 40);
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function optionsFor(user, query, matches) {
  const { skill = '', location = '', day = '', rating = '', page = '1' } = query;
  if (
    ![skill, location, day, rating, page].every((v) => typeof v === 'string' && v.length <= 100) ||
    (!matches && !skill.trim()) ||
    (day && !days.includes(day)) ||
    !['', '1', '2', '3', '4', '5'].includes(rating) ||
    !/^[1-9]\d{0,2}$/.test(page) ||
    Number(page) > 499
  )
    return null;
  return {
    self: user?._id,
    available: [...new Set((user?.availability || []).map((a) => a.day))],
    matches,
    terms: matches ? unique(user.skillsWanted || []) : [normalize(skill)],
    offered: unique((user?.skillsOffered || []).map((s) => s.skill)),
    location: normalize(location),
    day,
    rating: Number(rating),
    offset: (Number(page) - 1) * 20,
  };
}

function fallbackFilter({ self, terms, matches, location, day }) {
  const filter = { 'skillsOffered.0': { $exists: true } };
  if (self) filter._id = { $ne: self };
  if (location) filter.location = literal(location);
  if (day) filter['availability.day'] = day;
  filter.$or = [{ 'skillsOffered.skill': { $in: terms.map(literal) } }];
  if (!matches) filter.$or.push({ name: literal(terms[0]) });
  return filter;
}

export async function findPartners(options) {
  const hits = await rankedHits(options);
  const ids = hits?.map((hit) => hit._id);
  const { matches, rating, offset } = options;
  const pipeline = [
    {
      $match: ids
        ? { _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } }
        : fallbackFilter(options),
    },
  ];
  if (ids) {
    pipeline.push({ $set: { rank: { $indexOfArray: [{ $literal: ids }, { $toString: '$_id' }] } } });
  }
  pipeline.push(
    { $lookup: { from: 'reviews', localField: '_id', foreignField: 'reviewee', as: 'reviews' } },
    {
      $set: {
        averageRating: { $ifNull: [{ $avg: '$reviews.rating' }, 0] },
        reviewCount: { $size: '$reviews' },
      },
    },
    { $match: { averageRating: { $gte: rating } } },
    { $sort: ids ? { rank: 1 } : { averageRating: -1, _id: 1 } },
  );
  if (!ids && !matches) pipeline.push({ $skip: offset }, { $limit: 21 });
  pipeline.push({
    $project: {
      name: 1,
      bio: 1,
      location: 1,
      avatar: 1,
      skillsOffered: 1,
      skillsWanted: 1,
      availability: 1,
      averageRating: 1,
      reviewCount: 1,
      ...(!matches && {
        receivedReviewsData: {
          $map: {
            input: '$reviews',
            as: 'r',
            in: { rating: '$$r.rating', comment: '$$r.comment' },
          },
        },
      }),
    },
  });
  const profiles = await User.aggregate(pipeline);
  const highlights = new Map(hits?.map((h) => [h._id, h.highlight?.offered]));
  const partners = profiles.map((profile) =>
    scorePartner(profile, options, highlights.get(String(profile._id))),
  );
  if (matches) partners.sort((a, b) => b.matchScore - a.matchScore);
  return {
    engine: ids ? 'elasticsearch' : 'mongodb',
    partners: matches ? partners.slice(0, 100) : partners,
  };
}

export async function suggestPartners(options) {
  const hits = await rankedHits(options);
  const ids = hits?.map((hit) => hit._id);
  const pattern = literal(options.terms[0]);
  const filter = ids ? { _id: { $in: ids } } : fallbackFilter(options);
  const profiles = await User.find(filter).select('name skillsOffered.skill').limit(20).lean();
  const labels = profiles.flatMap((p) => [...p.skillsOffered.map((s) => s.skill), p.name]);
  return [...new Set(labels.filter((s) => pattern.test(s)))].slice(0, 8);
}
