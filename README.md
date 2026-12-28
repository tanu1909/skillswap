

## Running and testing SkillSwap

Use Node 24 and run `npm ci` from the repository root. Run `npm test -w backend` for Jest and Supertest with mocked database calls, and `npm run build` for the frontend.

The backend waits for MongoDB indexes before listening. Before rollout, check for duplicate confirmed bookings with the same teacher, sessionDate and timeSlot, and duplicate reviews with the same booking and reviewer. Resolve any conflicts before restarting. MongoDB rejects unique index creation while duplicates exist. No records are automatically removed.

### Scaling beyond one server

A single backend uses local rate limits and Socket.IO rooms by default. For multiple processes, set the same MONGO_URI, JWT_SECRET and REDIS_URL on each process and use distinct PORT values. Redis shares Socket.IO broadcasts and rate limits. Configure a private Redis service and protect its credentials.

The example in backend/nginx.conf.example distributes requests across ports 5000 and 5001. Enable WebSocket upgrades and TLS for production. The client uses WebSocket transport only. Set VITE_API_URL and VITE_SOCKET_URL to the public proxy origin before building. Set TRUST_PROXY_HOPS=1 only when the backend is reachable exclusively through one trusted proxy that overwrites X-Forwarded-For. Leave it unset for direct connections.

Each IP gets 150 API requests per minute, with a combined limit of 15 login and registration requests per 15 minutes.

## Partner search

Browse accepts a skill or partner name and filters for location, weekday and minimum rating. Set teaching days in Profile. These days describe preferences, not guaranteed open booking slots. Results are paged in groups of 20. Dashboard recommendations use wanted skills and boost reciprocal exchanges.

### Enable Elasticsearch locally

1. With Docker Compose installed, add these lines to `backend/.env`, replacing the example password with a unique local password. Keep the file private.

   ```dotenv
   ELASTICSEARCH_URL=http://127.0.0.1:9200
   ELASTIC_PASSWORD=replace-with-a-local-password
   ```

2. From the project root run `docker compose --env-file backend/.env -f compose.search.yaml up -d` and restart the backend with `npm run start:backend`. The Compose service binds only to localhost and uses HTTP for local development. Use the same password when restarting its persistent volume.
3. Wait for `Elasticsearch partner search ready`. Start the frontend with `npm run dev`, open Browse and search for a skill offered by another user. For example, try `Javscript` if a partner offers JavaScript.
4. To check the active engine in PowerShell, run `(Invoke-WebRequest -UseBasicParsing 'http://localhost:5000/api/users/search?skill=JavaScript').Headers['X-Search-Engine']`. Expect `elasticsearch` once ready or `mongodb` during fallback.

For a hosted cluster, set the HTTPS endpoint in `ELASTICSEARCH_URL` and its encoded API key in `ELASTICSEARCH_API_KEY` instead of the local password. Grant access to create, inspect, write, refresh and search the dedicated `skillswap-partners-v1` index. Use separate clusters for separate environments. Keep credentials on the backend.

### How it works

The backend uses Node's HTTP client. It upserts existing profiles in batches of 200 on startup, then checks MongoDB for changed users and reviews every 10 seconds. Elasticsearch stores partner IDs, names, offered and wanted skills, locations, weekdays and average ratings. Each backend instance runs its own sync. Changes may take a few seconds to appear. Direct deletions outside the app require separate index cleanup.

Elasticsearch ranks exact, prefix and fuzzy matches and returns IDs. MongoDB supplies the current profile cards and reviews. Without a configured endpoint, during startup or after a failed request, MongoDB handles literal case-insensitive search and filters. Typo tolerance and Elasticsearch relevance ranking require a live cluster. Failed syncs retry after 30 seconds.

## Release and account setup

See [Deployment and testing](DEPLOYMENT.md) for Vercel, Render, CI, email settings and smoke tests.

Dashboard compatibility is a rules-based score. Requested skills contribute 40 points by coverage, mutual exchange 25, shared weekdays 15 by coverage, average rating 10 and the strongest relevant teaching level up to 10. Missing data scores zero. Elasticsearch optionally shortlists up to 100 candidates before scoring. This is a ranking heuristic, not a predicted success probability.
