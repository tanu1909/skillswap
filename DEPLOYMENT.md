# SkillSwap release checklist

Use the existing Vercel frontend and Render web service. The hostnames below come from the repository. Confirm they are still the assigned project domains before deploying. Use one database per environment.

## Local verification

Use Node 24, run `npm ci` at the repository root, and fill the two workspace .env files from their examples. Keep the existing JWT secret when upgrading. Start with `npm run start:backend` and `npm run dev` in separate terminals.

- `npm test` runs the isolated Jest suite.
- `npm run test:integration` runs Supertest against an ephemeral MongoDB server and captures email locally.
- `npx playwright install chromium` and `npm run test:e2e` run browser tests on ports 4173 and 5101. Set CHROME_CHANNEL=chrome to use an installed Chrome. These tests also use an ephemeral MongoDB database. The first run downloads MongoDB and caches it locally.
- `npm run build` creates the Vercel frontend. The classroom loads Monaco separately.
- .github/workflows/checks.yml runs these checks on pushes and pull requests. Require the checks on the deployment branch in GitHub before merging.

## Render

Keep the existing service. Treat render.yaml as a settings reference for that service. Creating a second Blueprint service can change its URL. Root directory backend, Node 24, build `npm ci --omit=dev --workspaces=false`, start `node server.js`, health endpoint /health. Set NODE_ENV=production. See README for duplicate checks before MongoDB index creation.

- Set MONGO_URI and a private JWT_SECRET on Render. Set FRONTEND_URL to the exact HTTPS Vercel origin, currently https://skillswap-frontend-9tok-kappa.vercel.app. No trailing slash. The first origin is used for email links and calendar invitations. For additional trusted origins, separate them with commas.
- Set BACKEND_URL=https://skillswap-3-r5yn.onrender.com. Use that origin plus /api/auth/google/callback for GOOGLE_REDIRECT_URI in Render and Google OAuth settings. Retain GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
- Configure SMTP_URL with an authenticated SMTP transport and MAIL_FROM with a verified sender. Without these, existing sign-ins and registration work, but email verification and password recovery are unavailable.
- Set TRUST_PROXY_HOPS according to the trusted proxy path. The sample assumes one trusted hop. Check client IP attribution through Vercel before release. Keep Render running continuously for reminder polling. Alerts are retained for 30 days. Redis is needed for shared limits and Socket.IO when scaling beyond one process.
- Retain the existing optional Redis and Elasticsearch settings. Validate /health returns HTTP 200 before promoting the frontend.

## Vercel

Use the frontend project root, Vite preset, output dist and the workspace install. Set VITE_API_URL=/api and VITE_SOCKET_URL=https://skillswap-3-r5yn.onrender.com. Redeploy when either changes. frontend/vercel.json forwards /api to Render so HTTP-only cookies remain first-party and serves the SPA for deep links. The repository-root vercel.json covers projects built from the workspace root. Vercel builds use the relative API proxy and the existing Render WebSocket endpoint. If a hostname changes, update both rewrites, backend/config/origins.js and frontend/src/api/socket.js together with your provider settings. Do not put server credentials in VITE variables.

## Release smoke test

Use two dedicated test accounts. Verify email, sign in, refresh after 15 minutes, reload a deep link, check reciprocal matches and submit a booking. Confirm that the second account receives the alert and can accept. Check the reminder within 15 minutes of the India-time slot, reconnect chat, sign out and verify that the refresh cookie clears. Test reset emails with an inbox you control. If the release fails, roll both services back to their previous releases without deleting database records.

## Classroom video

Participants join with video or audio only. WebRTC negotiates over the authenticated classroom socket. The default STUN service helps with direct connections. For networks that require a relay, set TURN_URLS to comma-separated TURN addresses and TURN_SECRET to the matching TURN REST shared secret in Render. The server issues two-hour credentials to confirmed participants. Keep the secret out of Vercel. Both participants can use the same external Jitsi room instead by choosing Open Jitsi in a new tab. The public Jitsi host may require sign-in to start a meeting.
