import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { randomUUID } from 'node:crypto';
const db = await MongoMemoryServer.create();
Object.assign(process.env, {
  MONGO_URI: db.getUri(),
  JWT_SECRET: randomUUID(),
  NODE_ENV: 'test',
  DOTENV_CONFIG_PATH: './.no-env',
  FRONTEND_URL: 'http://127.0.0.1:4173',
  PORT: '5101',
  SMTP_URL: '',
  REDIS_URL: '',
  ELASTICSEARCH_URL: '',
  TRUST_PROXY_HOPS: '',
});
await import('./server.js');
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, async () => {
    await db.stop();
    process.exit(0);
  });
