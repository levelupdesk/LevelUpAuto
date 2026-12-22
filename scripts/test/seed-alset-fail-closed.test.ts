import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const scriptsDir = path.join(root, "scripts");
const seedScript = path.join(scriptsDir, "src/seed-alset.ts");

const REFUSAL = "Refusing to continue.";
const UNREACHABLE_DATABASE_URL =
  "postgres://fail-closed@127.0.0.1:1/seed-alset-should-not-connect";

function runSeed(password: string | undefined, databaseUrl: string | undefined) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.SEED_DEMO_PASSWORD;
  delete env.DATABASE_URL;
  if (password !== undefined) env.SEED_DEMO_PASSWORD = password;
  if (databaseUrl !== undefined) env.DATABASE_URL = databaseUrl;

  return spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), seedScript],
    {
      cwd: scriptsDir,
      env,
      encoding: "utf8",
      timeout: 15_000,
    },
  );
}

function combinedOutput(result: ReturnType<typeof runSeed>): string {
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

function assertRefusedBeforeDatabase(result: ReturnType<typeof runSeed>) {
  const output = combinedOutput(result);
  assert.notEqual(result.status, 0, output);
  assert.equal(result.status, 1, output);
  assert.match(output, new RegExp(REFUSAL.replace(".", "\\.")));
  assert.doesNotMatch(output, /Seeding Alset demo data/);
  assert.doesNotMatch(output, /TRUNCATE/i);
  assert.doesNotMatch(output, /DATABASE_URL must be set/);
  assert.doesNotMatch(output, /ECONNREFUSED|connect ECONNREFUSED|password authentication/i);
  assert.doesNotMatch(output, /Seed failed:/);
}

describe("Alset seed fail-closed SEED_DEMO_PASSWORD", () => {
  it("exits non-zero with Refusing to continue when SEED_DEMO_PASSWORD is unset and DATABASE_URL is unset", () => {
    assertRefusedBeforeDatabase(runSeed(undefined, undefined));
  });

  it("exits non-zero with Refusing to continue when SEED_DEMO_PASSWORD is whitespace-only", () => {
    assertRefusedBeforeDatabase(runSeed("   \t  ", undefined));
  });

  it("refuses before any database connection when DATABASE_URL points at an unreachable host", () => {
    assertRefusedBeforeDatabase(runSeed(undefined, UNREACHABLE_DATABASE_URL));
    assertRefusedBeforeDatabase(runSeed("  ", UNREACHABLE_DATABASE_URL));
  });
});
