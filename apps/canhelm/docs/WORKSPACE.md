# CanHelm workspace and Node boundary

## Decision

`apps/canhelm` stays **intentionally isolated** from the pnpm workspace.

Next/React versions do **not** block integration: CanHelm pins `next@16.5.3` and `react@19.3.1` (`apps/canhelm/package.json` 19–21), and the workspace catalog already pins `react` / `react-dom` to `19.3.1` (`pnpm-workspace.yaml` 23–24). Isolation is a toolchain and deploy boundary, not a React mismatch.

## Why it is not folded into pnpm in this dry-run

1. **Workspace membership.** `pnpm-workspace.yaml` 1–5 lists `artifacts/*`, `lib/*`, `lib/integrations/*`, and `scripts`. `apps/canhelm` is absent, so root `pnpm install` does not install CanHelm.
2. **Lockfile and package manager.** CanHelm has its own npm lockfile `apps/canhelm/package-lock.json` and version `0.1.0` (`apps/canhelm/package.json` 2–3). Root `preinstall` deletes `package-lock.json` and refuses non-pnpm installs (`package.json` 6). Those two install paths cannot share one lockfile without a migration.
3. **Vercel deploy root.** CanHelm README and `apps/canhelm/vercel.json` 1–3 deploy with Root Directory `apps/canhelm`. That project currently installs from the local npm lockfile. Moving to the pnpm workspace requires a Vercel install-command and root-directory change that is outside this dry-run.
4. **CI split.** `.github/workflows/canhelm.yml` 21–35 runs `npm ci` in `apps/canhelm`. `.github/workflows/ci.yml` installs with pnpm and does not typecheck or build CanHelm (`package.json` 9 filters `./artifacts/**` and `./scripts` only).
5. **Catalog drift if merged carelessly.** CanHelm pins `@types/react@19.2.7`, `@types/node@22.19.7`, and `typescript@5.9.3`. The workspace catalog uses `@types/react@^19.3.3`, `@types/node@^25.9.12`, and root `typescript@~5.9.2`. Integration needs an explicit pin pass, not an automatic hoist.

## Upgrade cadence

- CanHelm upgrades land in `apps/canhelm/package.json` + `apps/canhelm/package-lock.json` and are verified by `.github/workflows/canhelm.yml`.
- Workspace upgrades land in `pnpm-workspace.yaml` catalog / `pnpm-lock.yaml` and are verified by `.github/workflows/ci.yml`.
- React runtime versions should stay aligned (`19.3.1`) even while the lockfiles stay separate.
- Revisit workspace integration only with a Vercel + CI migration that removes `apps/canhelm/package-lock.json` and adds `apps/*` to `pnpm-workspace.yaml`.

## Node engines vs root preinstall

| Surface | Constraint | Where |
|---|---|---|
| Root README | “Requires Node 24” | `README.md` 19 |
| Root `preinstall` | Enforces **pnpm only**. It does **not** check the Node version. | `package.json` 6 |
| Root GitHub CI | Node **22** on typecheck/mobile/build/audit; Node **24** on the Test job | `.github/workflows/ci.yml` 23, 41, 58, 73, 116 |
| GitLab CI | `node:20` | `.gitlab-ci.yml` 1 |
| CanHelm `engines` | `>=20.9.0` | `apps/canhelm/package.json` 15–17 |
| CanHelm GitHub CI | Node **22** | `.github/workflows/canhelm.yml` 26 |

There is no Node 24 check inside root `preinstall`. Adding one would fail the Node 22 workspace jobs and would not run for CanHelm’s isolated `npm ci`.

**Alignment used here:** CanHelm keeps `engines.node: ">=20.9.0"` so Next 16’s floor stays valid. CanHelm CI stays on Node 22, which satisfies that engine and matches the majority of workspace CI. Root `preinstall` continues to enforce pnpm only. Node 24 remains the documented workspace preference in `README.md`, not an install-time gate, until every CI job moves to 24 together.

CanHelm `npm ci` never executes the root `preinstall`, so the pnpm-only root hook and CanHelm’s npm lockfile do not collide.
