import { jest } from '@jest/globals';
import http from 'node:http';
import { once } from 'node:events';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import User from './models/User.model.js';
import Review from './models/Review.model.js';
import { buildQuery, syncPartners, rankedHits } from './utils/elastic.js';
import { optionsFor, findPartners } from './utils/partners.js';

process.env.REDIS_URL = '';
process.env.JWT_SECRET = 'test-only';
process.env.TRUST_PROXY_HOPS = '';
const { default: app } = await import('./app.js');
const id = '1'.repeat(24);
const teacher = {
  _id: id, name: 'Asha', skillsOffered: [{ skill: 'C++' }], skillsWanted: ['Python'],
  location: 'Pune', availability: [{ day: 'Saturday' }],
  email: 'private@example.org', passwordHash: 'private', googleTokens: { accessToken: 'secret' }
};
const learner = { _id: '2'.repeat(24), skillsWanted: ['C++'], skillsOffered: [{ skill: 'Python' }] };

afterEach(() => jest.restoreAllMocks());

test.each(['broken', jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: -1 })])(
  'stale credentials allow guest search but cannot access private matches', async token => {
    const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue([]);
    const auth = { Authorization: 'Bearer ' + token };
    await request(app).get('/api/users/search?skill=React').set(auth).expect(200);
    expect(aggregate.mock.calls[0][0][0].$match._id).toBeUndefined();
    await request(app).get('/api/users/matches').set(auth).expect(401);
  }
);

test('valid credentials still personalize public search', async () => {
  jest.spyOn(User, 'findById').mockReturnValue({ select: async () => learner });
  const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue([]);
  const token = jwt.sign({ id: learner._id }, process.env.JWT_SECRET);
  await request(app).get('/api/users/search?skill=React').set('Authorization', 'Bearer ' + token).expect(200);
  expect(aggregate.mock.calls[0][0][0].$match._id.$ne).toBe(learner._id);
});

test('invalid or oversized search parameters are rejected', async () => {
  for (const query of [{ skill: ' ' }, { skill: 'a'.repeat(101) }, { skill: 'Art', rating: 8 },
    { skill: 'Art', page: -1 }, { skill: 'Art', day: 'Never' }]) {
    await request(app).get('/api/users/search').query(query).expect(400);
  }
});

test('MongoDB fallback escapes punctuation and applies filters before paging', async () => {
  const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue(Array(21).fill(teacher));
  const res = await request(app).get('/api/users/search')
    .query({ skill: 'C++', day: 'Saturday', location: 'Pune', rating: 4, page: 2 }).expect(200);
  expect(res.headers['x-search-engine']).toBe('mongodb');
  expect(res.headers['x-has-more']).toBe('true');
  expect(res.body).toHaveLength(20);
  const pipeline = aggregate.mock.calls[0][0];
  const filter = pipeline[0].$match;
  expect(filter['availability.day']).toBe('Saturday');
  const pattern = filter.$or[0]['skillsOffered.skill'].$in[0];
  expect(pattern.test('C++')).toBe(true);
  expect(pattern.test('C')).toBe(false);
  expect(pipeline).toContainEqual({ $skip: 20 });
  expect(pipeline).toContainEqual({ $match: { averageRating: { $gte: 4 } } });
});

test('suggestions include distinct relevant labels only', async () => {
  jest.spyOn(User, 'find').mockReturnValue({ select: () => ({ limit: () => ({ lean: async () => [teacher, teacher] }) }) });
  const res = await request(app).get('/api/users/search').query({ skill: 'C+', suggest: 1 }).expect(200);
  expect(res.body).toEqual(['C++']);
});

test('recommendations exclude self and score reciprocal skills', async () => {
  const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue([teacher]);
  const options = optionsFor(learner, {}, true);
  const { partners } = await findPartners(options);
  expect(aggregate.mock.calls[0][0][0].$match._id.$ne).toBe(learner._id);
  expect(partners[0].mutualMatches).toEqual(['python']);
  const query = buildQuery(options).query.bool;
  expect(query.must_not[0].ids.values).toEqual([learner._id]);
  expect(query.should[0].dis_max.queries[0].term['wanted.exact'].value).toBe('python');
});

test('HTTP sync, privacy, incremental review updates, filtered search and outage fallback', async () => {
  const calls = [];
  let available = true;
  let exists = false;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    calls.push({ method: req.method, url: req.url, body, auth: req.headers.authorization });
    if (req.method === 'HEAD' && !exists) res.statusCode = 404;
    if (req.method === 'PUT') exists = true;
    if (!available) res.statusCode = 503;
    res.end(JSON.stringify(req.url.endsWith('_search') ? { hits: { hits: [{ _id: id }] } } : { errors: false }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  process.env.ELASTICSEARCH_URL = 'http://127.0.0.1:' + server.address().port;
  process.env.ELASTICSEARCH_API_KEY = 'test-key';
  try {
    const find = jest.spyOn(User, 'find').mockReturnValue({
      select: () => ({ lean: () => ({ cursor: () => [teacher] }) })
    });
    jest.spyOn(Review, 'aggregate').mockResolvedValue([{ _id: id, rating: 4.5 }]);
    jest.spyOn(Review, 'distinct').mockResolvedValue([id]);
    await syncPartners();
    expect(calls[1].method).toBe('PUT');
    const bulk = calls.find(c => c.url.endsWith('/_bulk'));
    expect(bulk.auth).toBe('ApiKey test-key');
    expect(JSON.parse(bulk.body.split('\n')[1])).toEqual({
      partnerId: id, name: 'Asha', offered: ['C++'], wanted: ['Python'],
      location: 'Pune', days: ['Saturday'], rating: 4.5
    });
    await syncPartners();
    expect(find.mock.calls[1][0].$or[1]._id.$in).toEqual([id]);
    const options = optionsFor(learner, { skill: 'Javscript', rating: '4', day: 'Saturday', location: 'Pune' }, false);
    expect(await rankedHits(options)).toEqual([{ _id: id }]);
    const query = JSON.parse(calls.at(-1).body).query.bool;
    expect(query.filter).toContainEqual({ range: { rating: { gte: 4 } } });
    expect(query.filter).toContainEqual({ term: { days: 'Saturday' } });
    expect(query.filter).toContainEqual({ match_phrase_prefix: { location: 'pune' } });
    expect(query.must[0].bool.should[0].dis_max.queries[2].match.offered.fuzziness).toBe('AUTO');
    const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue([teacher]);
    expect((await findPartners(options)).engine).toBe('elasticsearch');
    expect(String(aggregate.mock.calls[0][0][0].$match._id.$in[0])).toBe(id);
    available = false;
    expect((await findPartners(options)).engine).toBe('mongodb');
  } finally {
    server.closeAllConnections();
    server.close();
    delete process.env.ELASTICSEARCH_URL;
    delete process.env.ELASTICSEARCH_API_KEY;
  }
});
