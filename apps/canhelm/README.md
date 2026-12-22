# CanHelm

Tablet-first diagnostic workbench for passenger vehicles, electric vehicles, and heavy-duty trucks. The product name is CanHelm (`https://canhelm.com`).

This app is self-contained. It is not part of the pnpm workspace and does not share a build with `artifacts/levelupauto-mobile`. Point the Vercel project at Root Directory `apps/canhelm`, framework Next.js, region `pdx1`. Workspace isolation, upgrade cadence, and the Node engine split are recorded in [`docs/WORKSPACE.md`](docs/WORKSPACE.md). The API completion audit is [`docs/API_AUDIT.md`](docs/API_AUDIT.md).

## Safety

Scans, topology, live data, the oscilloscope, photo DVI, and AI triage are read-only. Service procedures, active tests, coding, and pass-thru writes default to a dry run. A write can be armed only from the technician form after a safe-state check (park or neutral, stationary, ignition on, parking brake set, battery voltage in range, high-voltage contactors open when the procedure requires it) and an immutable audit entry.

CanHelm Voice and model output cannot authorize a write. Physical scope probes, multimeters, J2534 flashing, RP1210 pass-thru, and OEM security-gateway unlocks are labeled as adapter-dependent or not offered. The simulator does not pretend to be that hardware.

## Environment

Copy `.env.example`. Leave `DATABASE_URL`, `STRIPE_SECRET_KEY`, and `CANHELM_MAIL_WEBHOOK` unset for `next build` and tests. A live Stripe secret is refused at runtime. If `DATABASE_URL` is set, persistence routes return 503 because CanHelm has no schema or driver yet. `XAI_API_KEY` is read only on the server; when it is unset, diagnostics use the deterministic offline plan. When it is set, a failed Grok call returns 503 instead of substituting that offline plan. The model call is `POST https://api.x.ai/v1/responses` with `grok-4.7`. Notifications POST to `CANHELM_MAIL_WEBHOOK` and return 503 when that URL is unset.

AI diagnostic and DVI routes set `export const maxDuration = 60` in the route module. Live data and the oscilloscope render in the browser. Photos and waveform captures use a presigned PUT, not a base64 JSON body.

## Checks

```bash
npm ci
npx tsc --noEmit
npx eslint . --max-warnings 0
npx vitest run
env -u DATABASE_URL -u STRIPE_SECRET_KEY npx next build
npm audit
```
