# LevelUpAuto

pnpm + TypeScript monorepo with two products, plus a separate CanHelm app:

- **LevelUpAuto**: auto repair shop website and Expo mobile companion app.
- **Alset**: multi-sided Tesla owner platform.
- **CanHelm** (`apps/canhelm`): tablet diagnostic workbench. It has its own `package.json` and npm lockfile and is not part of the pnpm workspace. Install and build it from `apps/canhelm`. Vercel Root Directory is `apps/canhelm`.

| Artifact | Path | What it is |
|---|---|---|
| `artifacts/api-server` | `/api` | Shared Express 5 API (PostgreSQL + Drizzle ORM) |
| `artifacts/levelupauto-web` | `/` | LevelUpAuto website (React + Vite) |
| `artifacts/levelupauto-mobile` | `/mobile/` | LevelUpAuto mobile app (Expo) |
| `artifacts/alset-web` | `/alset/` | Alset web platform (React + Vite) |
| `lib/*` | — | Shared `api-spec` (OpenAPI), generated `api-client-react` / `api-zod` (Orval), `db` |

## Quick start

Requires Node 24 and pnpm (npm and yarn are blocked by `preinstall`).

```bash
pnpm install
pnpm typecheck   # libs + all artifacts
pnpm build       # typecheck, then build every artifact
```

## Environment

See [`.env.example`](.env.example). Do not commit real secrets.

- `CORS_ORIGINS`: comma-separated browser origins for the API. Required in production. When `NODE_ENV=development` and this is unset, loopback origins are allowed.
- `SEED_DEMO_PASSWORD`: required by the Alset seed script. The script exits without writing if it is missing.
- `CONTACT_RATE_LIMIT_MAX` / `CONTACT_RATE_LIMIT_WINDOW_MS`: optional limits for `POST /api/contact` (default 5 requests per 15 minutes per IP).

## More docs

- [`ARCHITECTURE.md`](ARCHITECTURE.md): full architecture, API routes, and product notes.
- [`PUBLISHING.md`](PUBLISHING.md): publishing and mobile build notes. The **EAS Mobile Build** workflow builds `artifacts/levelupauto-mobile` and runs only on manual dispatch. Set the GitHub Actions variable `ENABLE_EAS_BUILD` to `true` and store the `EXPO_TOKEN` secret before dispatching a build. If the variable is unset or not `true`, the EAS jobs skip. If the variable is `true` and `EXPO_TOKEN` is empty, the gate fails with `EXPO_TOKEN is not set`.
- [`docs/VERCEL_MAPPING.md`](docs/VERCEL_MAPPING.md): Vercel project mapping dry-run plan. No live Vercel changes have been made.
- [`SECURITY.md`](SECURITY.md): security policy.
