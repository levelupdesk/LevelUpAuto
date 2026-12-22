# Vercel Project Mapping (Dry-Run Plan)

This document records the current Vercel mapping and a dry-run plan. **Zero live Vercel changes have been made.** No projects were created, renamed, relinked, or redeployed.

## Current verified state

| Item | Value |
|---|---|
| Team | `adtoplate` |
| Existing project | `levelupauto` |
| Project ID | `prj_yaQMjLZWipZv7BZymbcmBMUsgNxR` |
| Latest production deploy | `main@704087b` (Oct 21) |
| Relation to current `main` | Behind current `main` |
| Separate project `levelupauto-web` | Does not exist |
| Separate project `alset-web` | Does not exist |
| Separate project for `apps/canhelm` | Does not exist |

The single `levelupauto` project is the only Vercel project under team `adtoplate` for this repository. `artifacts/levelupauto-web`, `artifacts/alset-web`, and `apps/canhelm` do not have their own Vercel projects today.

## Dry-run options

### Option A — keep a single Vercel project

Keep `levelupauto` (`prj_yaQMjLZWipZv7BZymbcmBMUsgNxR`) as the only project.

- Lowest operational change.
- One production deploy, one set of env vars, one domain mapping.
- `levelupauto-web`, `alset-web`, the API, and CanHelm would continue to share that project unless routing is split later.
- Current production is already behind `main` (`704087b` vs later `main` commits). Catching production up is a separate deploy decision.

### Option B — create three separate Vercel projects

Create these projects only after an explicit go-ahead. This PR does not create them.

| Proposed project | Root directory | Notes |
|---|---|---|
| `levelupauto-web` | `artifacts/levelupauto-web` | LevelUpAuto website (React + Vite) |
| `alset-web` | `artifacts/alset-web` | Alset web platform (React + Vite) |
| `canhelm` | `apps/canhelm` | CanHelm tablet workbench. Separate npm lockfile; not part of the pnpm workspace. |

Dry-run checklist before any live create:

1. Confirm team `adtoplate` still has only `levelupauto`.
2. Confirm Git integration, production branch (`main`), and Node version per project.
3. Map env vars per app. Do not copy secrets into git.
4. Decide whether the existing `levelupauto` project stays as the API / combined host, or is retired after the split.
5. Create the three projects, then verify preview deploys before any production cutover.

Until that go-ahead, leave the live Vercel account unchanged.
