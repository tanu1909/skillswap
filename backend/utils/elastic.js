import User from '../models/User.model.js';
import Review from '../models/Review.model.js';

const index = 'skillswap-partners-v1';
const text = { type: 'text', analyzer: 'skill_words', fields: {
  exact: { type: 'keyword', normalizer: 'lowercase', ignore_above: 512 }
} };
const schema = {
  settings: { analysis: { analyzer: {
    skill_words: { type: 'custom', tokenizer: 'whitespace', filter: ['lowercase'] }
  } } },
  mappings: { dynamic: 'strict', properties: {
    name: text, offered: text, wanted: text, location: text,
    days: { type: 'keyword' }, rating: { type: 'float' },
    partnerId: { type: 'keyword' }
  } }
};

async function elastic(method, path, data, timeout = 5000) {
  const url = process.env.ELASTICSEARCH_URL.replace(/\/+$/, '');
  const key = process.env.ELASTICSEARCH_API_KEY;
  const password = process.env.ELASTIC_PASSWORD;
  const authorization = key ? 'ApiKey ' + key :
    password && 'Basic ' + Buffer.from('elastic:' + password).toString('base64');
  const bulk = typeof data === 'string';
  const response = await fetch(url + '/' + index + path, {
    method, signal: AbortSignal.timeout(timeout), redirect: 'error',
    headers: {
      'Content-Type': bulk ? 'application/x-ndjson' : 'application/json',
      ...(authorization && { Authorization: authorization })
    },
    body: bulk ? data : JSON.stringify(data)
  });
  if (method === 'HEAD' && response.status === 404) return false;
  if (!response.ok) throw new Error('Elasticsearch HTTP ' + response.status);
  return method === 'HEAD' ? true : response.json();
}

export function searchDocument(user, rating = 0) {
  return {
    partnerId: String(user._id), name: user.name,
    offered: user.skillsOffered.map(s => s.skill.trim()).filter(Boolean),
    wanted: user.skillsWanted, location: user.location,
    days: user.availability.map(a => a.day), rating
  };
}

async function upload(users) {
  const ratings = await Review.aggregate([
    { $match: { reviewee: { $in: users.map(u => u._id) } } },
    { $group: { _id: '$reviewee', rating: { $avg: '$rating' } } }
  ]);
  const byId = new Map(ratings.map(r => [String(r._id), r.rating]));
  const lines = users.flatMap(user => [
    JSON.stringify({ index: { _id: String(user._id) } }),
    JSON.stringify(searchDocument(user, byId.get(String(user._id))))
  ]);
  const result = await elastic('POST', '/_bulk', lines.join('\n') + '\n', 30000);
  if (result.errors) throw new Error('Some partner documents failed to index');
}

// Rebuild on startup. Only advance the watermark after every batch succeeds.
let ready = false;
let since;
export async function syncPartners() {
  const next = new Date(Date.now() - 2000);
  if (!await elastic('HEAD', '')) {
    since = undefined;
    await elastic('PUT', '', schema, 30000);
  }
  const changed = since && await Review.distinct('reviewee', { updatedAt: { $gte: since } });
  const filter = since ? { $or: [{ updatedAt: { $gte: since } }, { _id: { $in: changed } }] } : {};
  const cursor = User.find(filter).select('name skillsOffered skillsWanted location availability').lean().cursor();
  let batch = [];
  for await (const user of cursor) {
    batch.push(user);
    if (batch.length === 200) {
      await upload(batch);
      batch = [];
    }
  }
  if (batch.length) await upload(batch);
  if (!since) await elastic('POST', '/_refresh');
  since = next;
  if (!ready) console.log('Elasticsearch partner search ready');
  ready = true;
}

export function startSearchSync() {
  if (!process.env.ELASTICSEARCH_URL) return;
  async function tick() {
    try {
      await syncPartners();
    } catch (error) {
      if (ready || !since) console.warn('Search sync unavailable, using MongoDB:', error.message);
      ready = false;
    }
    setTimeout(tick, ready ? 10000 : 30000).unref();
  }
  void tick();
}

function clause(field, term) {
  return { dis_max: { queries: [
    { term: { [field + '.exact']: { value: term, boost: 8 } } },
    { match_phrase_prefix: { [field]: { query: term, boost: 3 } } },
    { match: { [field]: { query: term, operator: 'and', fuzziness: 'AUTO', prefix_length: 1 } } }
  ] } };
}

export function buildQuery({ terms, offered, self, location, day, rating, offset, matches }) {
  const filter = [{ exists: { field: 'offered' } }];
  if (location) filter.push({ match_phrase_prefix: { location } });
  if (day) filter.push({ term: { days: day } });
  if (rating) filter.push({ range: { rating: { gte: rating } } });
  const should = terms.map(t => clause('offered', t));
  if (!matches) should.push(clause('name', terms[0]));
  return {
    ...(matches && { highlight: {
      pre_tags: [''], post_tags: [''], fields: { offered: { number_of_fragments: 0 } }
    } }),
    _source: false, from: offset, size: matches ? 100 : 21,
    query: { bool: {
      filter, must_not: self ? [{ ids: { values: [String(self)] } }] : [],
      must: [{ bool: { should, minimum_should_match: 1 } }],
      should: offered.map(t => clause('wanted', t))
    } },
    sort: ['_score', { rating: 'desc' }, { partnerId: 'asc' }]
  };
}

export async function rankedHits(options) {
  if (!ready) return null;
  try {
    const result = await elastic('POST', '/_search', buildQuery(options), 1500);
    if (result.timed_out || result._shards?.failed) return null;
    return result.hits.hits;
  } catch (error) {
    console.warn('Partner search falling back to MongoDB:', error.message);
    ready = false;
    return null;
  }
}
