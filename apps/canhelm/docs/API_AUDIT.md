# CanHelm API completion audit

Dry-run audit of every CanHelm App Router handler under `apps/canhelm/src/app/api`. Silent mock or fake success responses are not allowed. Routes that need an external credential, schema, or durable store either call a real implementation or fail closed with HTTP 503 and a structured error code.

Entity: Level Up World LLC. Model calls stay Grok-native (`POST https://api.x.ai/v1/responses`, `grok-4.7`).

## Route-by-route table

| Route | Handler | Backing implementation | Status |
|---|---|---|---|
| `POST /api/jobs` | `apps/canhelm/src/app/api/jobs/route.ts` 5–16 | `enqueue` in `apps/canhelm/src/server/jobs.ts` 24–34 runs a read-only simulator scan or DVI summary | Real process-local queue. Fail-closed if `DATABASE_URL` is set (`jobs.ts` 25, `store.ts` 26–34). Durable queue: **CANHELM-JOBS-001**. |
| `GET /api/jobs/[id]` | `apps/canhelm/src/app/api/jobs/[id]/route.ts` 4–14 | `getJob` in `jobs.ts` 70–73 | Real lookup. Same `DATABASE_URL` fail-closed. |
| `GET /api/vehicles` | `apps/canhelm/src/app/api/vehicles/route.ts` 3–15 | Simulator catalog `VEHICLES` in `apps/canhelm/src/lib/simulator/vehicles.ts` 74 | Real domain catalog for the tablet workbench. Not a live fleet database. |
| `POST /api/billing/checkout` | `apps/canhelm/src/app/api/billing/checkout/route.ts` 9–24 | `createCheckout` in `apps/canhelm/src/server/stripe.ts` 40–73 calls Stripe test Checkout | Real Stripe test-mode HTTP. Unset key → 409. Live key → 403. |
| `POST /api/dvi` | `apps/canhelm/src/app/api/dvi/route.ts` 10–22 | `diagnose` in `apps/canhelm/src/server/grok.ts` 61–99 | Offline plan when `XAI_API_KEY` is unset (`grok.ts` 69–71). Live key + failed call → 503 `grok-unavailable` (`grok.ts` 89–98). |
| `POST /api/diagnostics` | `apps/canhelm/src/app/api/diagnostics/route.ts` 10–22 | Same `diagnose` path | Same Grok / offline rules as DVI. |
| `POST /api/safety/challenge` | `apps/canhelm/src/app/api/safety/challenge/route.ts` 10–24 | `beginChallenge` in `apps/canhelm/src/server/safety-flow.ts` 32–59 | Real HMAC session + challenge. Production without `CANHELM_PERMIT_SECRET` → 503. |
| `POST /api/safety/commit` | `apps/canhelm/src/app/api/safety/commit/route.ts` 9–27 | `finishCommit` in `safety-flow.ts` 61–101 | Real challenge-commit. Writes stay gated. |
| `POST /api/safety/verify` | `apps/canhelm/src/app/api/safety/verify/route.ts` 8–18 | `verifyPresentedPermit` in `safety-flow.ts` 103–129 | Real single-use permit verify. |
| `POST /api/voice` | `apps/canhelm/src/app/api/voice/route.ts` 7–19 | `interpretVoice` in `apps/canhelm/src/lib/voice/commands.ts` 20–73 | Real command parser. Writes refused. |
| `POST /api/uploads/intent` | `apps/canhelm/src/app/api/uploads/intent/route.ts` 7–34 | `createUploadGrant` in `apps/canhelm/src/server/uploads.ts` 25–51 | Real HMAC grant. `DATABASE_URL` set → 503. Durable object storage: **CANHELM-BLOB-001**. |
| `PUT /api/uploads/raw` | `apps/canhelm/src/app/api/uploads/raw/route.ts` 6–31 | Token verify, magic-byte check, process-local blob map in `uploads.ts` 92–114 | Real local PUT. Same DB fail-closed. |
| `GET/POST /api/sessions` | `apps/canhelm/src/app/api/sessions/route.ts` 5–35 | `listSnapshots` / `saveSnapshot` in `store.ts` 36–55 | Real process-local snapshots. `DATABASE_URL` set → 503 `database-unwired`. Postgres schema: **CANHELM-DB-001**. |
| `POST /api/notifications` | `apps/canhelm/src/app/api/notifications/route.ts` 5–18 | `sendEmail` in `apps/canhelm/src/server/email.ts` 26–60 | Real webhook POST when `CANHELM_MAIL_WEBHOOK` is set. Unset → 503 `email-unconfigured` (`email.ts` 30–36). Provider mailbox: **CANHELM-NOTIFY-001**. |
| `POST /api/analytics` | `apps/canhelm/src/app/api/analytics/route.ts` 5–22 | `track` in `apps/canhelm/src/server/analytics.ts` 11–28 | Real process-local event buffer with secret redaction. Durable sink: **CANHELM-ANALYTICS-001**. |
| `GET /api/health` | `apps/canhelm/src/app/api/health/route.ts` 5–7 | `healthReport` in `apps/canhelm/src/server/health.ts` 7–23 | Real status. Reports `store: memory`, `database: unconfigured\|unwired`, `email: unconfigured\|webhook\|invalid`. |
| `GET /api/services` | `apps/canhelm/src/app/api/services/route.ts` 3–18 | `SERVICE_TASKS` in `apps/canhelm/src/lib/services/catalog.ts` 88 | Real service catalog. `defaultMode: "dry-run"` is the safety default, not a fake endpoint. |
| `GET /api/audit` | `apps/canhelm/src/app/api/audit/route.ts` 5–12 | `readAudit` in `apps/canhelm/src/server/audit.ts` 87–90 | Real process-local audit log. `DATABASE_URL` set → 503. |

## Intentionally scaffolded (fail-closed)

These items cannot be completed in this dry-run without an external service, credential, or schema decision. They do not return silent fake success.

### CANHELM-NOTIFY-001 — outbound mailbox provider

- Tracking: choose and credential a mailbox provider, or keep the HTTPS webhook as the only transport.
- Current behavior: `sendEmail` posts JSON to `CANHELM_MAIL_WEBHOOK` (`email.ts` 38–46). Missing or invalid webhook → 503 (`email.ts` 30–36, 80–84).
- Files: `apps/canhelm/src/server/email.ts` 26–60, `apps/canhelm/src/app/api/notifications/route.ts` 14–15, `apps/canhelm/src/server/jobs.ts` 56–58.

### CANHELM-DB-001 — Postgres schema and driver

- Tracking: CanHelm has no Drizzle schema and does not import `@workspace/db`. Setting `DATABASE_URL` must not pretend the memory maps are Postgres.
- Current behavior: `assertProcessStore` throws 503 `database-unwired` (`store.ts` 26–34). Health reports `database: "unwired"` and `status: "degraded"` (`health.ts` 11–18).
- Files: `apps/canhelm/src/server/store.ts` 18–34, `apps/canhelm/src/server/jobs.ts` 25 and 71, `apps/canhelm/src/server/uploads.ts` 35 and 93, `apps/canhelm/src/server/audit.ts` 43 and 88, `apps/canhelm/src/app/api/sessions/route.ts` 5–10.

### CANHELM-BLOB-001 — durable upload storage

- Tracking: process-local blob map (`uploads.ts` 13–18, 92–114) is capped and process-scoped. Object storage needs a bucket credential and retention decision.
- Current behavior: HMAC grants and raw PUT are real. Bytes stay in memory. `CANHELM_UPLOAD_ENDPOINT` may retarget the grant URL (`uploads.ts` 41).

### CANHELM-JOBS-001 — durable job queue

- Tracking: jobs run inline in the request (`jobs.ts` 24–34) and live in a 200-entry process array (`jobs.ts` 20–21).
- Current behavior: scan results come from `readOnlyScan` (`apps/canhelm/src/lib/simulator/respond.ts` 179–192). That is the workbench simulator, labeled `readOnly: true`.

### CANHELM-ANALYTICS-001 — durable analytics sink

- Tracking: `track` stores up to 200 redacted events in process memory (`analytics.ts` 9–27). No third-party analytics SDK is present.
- Current behavior: `POST /api/analytics` returns the stored event. There is no silent export to an external collector.

## What changed from the previous handlers

- Notifications no longer return `mode: "dry-run"` success with no delivery (`email.ts` previously always queued a dry-run message).
- Health no longer reports `database: "configured"` when `DATABASE_URL` is set but unused (`store.ts` previously returned `"configured"` from env presence alone).
- Live Grok failures no longer substitute the offline plan while a key is configured (`grok.ts` 89–98). Unset key still uses the documented offline plan (`grok.ts` 69–71, `apps/canhelm/src/lib/ai/offline.ts` 69–101).

## Workspace and Node decision

See `apps/canhelm/docs/WORKSPACE.md`.
