import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { hashPassword } from "../src/seed-password";

// Regression tests for workspace/config fixes that shipped without tests:
// fde5eb9 7827a08 adf3448 74f3267 d8e4875 05b62ce 4d76808 9f4a247 a5c85e6

const root = path.resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
const unquote = (s: string) =>
  s
    .trim()
    .replace(/^'(.*)'$/, "$1")
    .replace(/^"(.*)"$/, "$1");

/** `key: value` pairs of a top-level YAML block (2-space indented scalars). */
export function yamlBlock(text: string, key: string): Map<string, string> {
  const out = new Map<string, string>();
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l === `${key}:`);
  if (start < 0) return out;
  for (const l of lines.slice(start + 1)) {
    if (l === "" || /^\S/.test(l)) break;
    const m = l.match(
      /^ {2}('[^']*'|"[^"]*"|[^\s:][^:]*?|[^\s'"][^\s]*?):\s+(.+)$/,
    );
    if (m && m[1] && m[2]) out.set(unquote(m[1]), unquote(m[2]));
  }
  return out;
}

const major = (v: string | undefined) =>
  v ? Number.parseInt(v.replace(/^\D+/, ""), 10) : NaN;

function pinnedPnpmMajor(pkg: { packageManager?: string }): number {
  return major(pkg.packageManager?.match(/^pnpm@(\d+)/)?.[1]);
}

function ciPnpmVersions(ci: string): string[] {
  return [
    ...ci.matchAll(/uses: pnpm\/action-setup@[^\n]*\n((?: {8}[^\n]*\n?)*)/g),
  ].map((m) => m[1]?.match(/version:\s*(\S+)/)?.[1] ?? "");
}

function cmp(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

describe("workspace config regressions", () => {
  const pkg = JSON.parse(read("package.json"));
  const workspace = read("pnpm-workspace.yaml");
  const lock = read("pnpm-lock.yaml");
  const ci = read(".github/workflows/ci.yml");

  it("pnpm is pinned to 10 and overrides live only in pnpm-workspace.yaml (covers 74f3267 d8e4875)", () => {
    assert.equal(pinnedPnpmMajor(pkg), 10);
    assert.equal(
      pkg.pnpm,
      undefined,
      "root package.json must not carry a second pnpm.overrides copy",
    );
  });

  it("the overrides the pinned pnpm reads equal the lockfile's (covers fde5eb9)", () => {
    const pinned = pinnedPnpmMajor(pkg);
    assert.ok(pinned >= 10, "pnpm < 10 reads overrides from package.json only");
    const configured = yamlBlock(workspace, "overrides");
    const locked = yamlBlock(lock, "overrides");
    assert.ok(locked.size > 0);
    assert.deepEqual(
      [...configured.entries()].sort(),
      [...locked.entries()].sort(),
    );
  });

  it("CI uses the pinned pnpm and builds lib/db before dependent libs (covers 7827a08)", () => {
    const versions = ciPnpmVersions(ci);
    assert.ok(versions.length > 0);
    for (const v of versions)
      assert.ok(v === "" || major(v) === pinnedPnpmMajor(pkg), `CI pnpm ${v}`);
    const db = ci.indexOf("cd lib/db && npx tsc");
    const zod = ci.indexOf("cd lib/api-zod && npx tsc");
    assert.ok(
      db >= 0 && (zod < 0 || db < zod),
      "lib/db must be built before lib/api-zod",
    );
  });

  it("pnpm-workspace.yaml has no placeholder values (covers 05b62ce)", () => {
    assert.doesNotMatch(workspace, /set this to/i);
    for (const [name, value] of yamlBlock(workspace, "allowBuilds")) {
      assert.match(value, /^(true|false)$/, `allowBuilds.${name}`);
    }
  });

  it("no locked cross-spawn in [7.0.0, 7.1.2) (covers 9f4a247)", () => {
    const bad = [...lock.matchAll(/^ {2}cross-spawn@(\d+\.\d+\.\d+):$/gm)]
      .map((m) => m[1] ?? "")
      .filter((v) => cmp(v, "7.0.0") >= 0 && cmp(v, "7.1.2") < 0);
    assert.deepEqual(bad, []);
  });

  it("seed script imports nothing outside scripts/src and hashes like the api-server (covers adf3448)", () => {
    const srcDir = path.join(root, "scripts/src");
    for (const f of readdirSync(srcDir).filter((n) => n.endsWith(".ts"))) {
      for (const m of readFileSync(path.join(srcDir, f), "utf8").matchAll(
        /from\s+["'](\.[^"']+)["']/g,
      )) {
        const target = path.resolve(srcDir, m[1] ?? "");
        assert.ok(
          target.startsWith(srcDir + path.sep),
          `${f} imports ${m[1]} outside scripts/src`,
        );
      }
    }
    const pw = "demo-Password-1";
    const stored = hashPassword(pw);
    const script = `
      const m = await import(${JSON.stringify(path.join(root, "artifacts/api-server/src/lib/alset-auth.ts"))});
      process.stdout.write(JSON.stringify([m.verifyPassword(${JSON.stringify(pw)}, ${JSON.stringify(stored)}),
        m.verifyPassword("wrong", ${JSON.stringify(stored)}), m.passwordNeedsRehash(${JSON.stringify(stored)})]));
      process.exit(0);`;
    const out = execFileSync(
      process.execPath,
      [
        "--import",
        import.meta.resolve("tsx"),
        "--input-type=module",
        "-e",
        script,
      ],
      {
        cwd: path.join(root, "scripts"),
        env: {
          ...process.env,
          DATABASE_URL:
            process.env.DATABASE_URL ?? "postgres://seed-test@127.0.0.1:1/none",
        },
        encoding: "utf8",
      },
    );
    assert.deepEqual(JSON.parse(out), [true, false, false]);
  });

  it("web uses @hookform/resolvers v5+ and BookAppointment typechecks (covers 4d76808 a5c85e6)", () => {
    const web = JSON.parse(read("artifacts/levelupauto-web/package.json"));
    const spec =
      web.devDependencies?.["@hookform/resolvers"] ??
      web.dependencies?.["@hookform/resolvers"];
    assert.ok(major(spec) >= 5, `@hookform/resolvers ${spec}`);
    const r = spawnSync(
      process.execPath,
      [
        path.join(root, "node_modules/typescript/bin/tsc"),
        "-p",
        "tsconfig.json",
        "--noEmit",
      ],
      {
        cwd: path.join(root, "artifacts/levelupauto-web"),
        encoding: "utf8",
      },
    );
    assert.equal(r.status, 0, r.stdout.slice(-2000));
  });

  it("helpers parse the pre-fix shapes", () => {
    assert.equal(pinnedPnpmMajor({}), NaN);
    assert.equal(pinnedPnpmMajor({ packageManager: "pnpm@9.15.0" }), 9);
    assert.deepEqual(
      ciPnpmVersions(
        "      - uses: pnpm/action-setup@v4\n        with:\n          version: 9\n",
      ),
      ["9"],
    );
    const y = "allowBuilds:\n  esbuild: set this to true or false\nnext: 1\n";
    assert.equal(
      yamlBlock(y, "allowBuilds").get("esbuild"),
      "set this to true or false",
    );
    assert.equal(
      yamlBlock("overrides:\n  'a>b': '-'\n  c@>=1 <2: 2.0.0\n", "overrides")
        .size,
      2,
    );
  });
});
