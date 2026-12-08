import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

/**
 * Loads a Vite config in a fresh Node process (so env changes apply and the
 * module is not cached) and returns the resolved base path and dev port.
 */
function loadViteConfig(
  app: string,
  env: Record<string, string | undefined>,
): { base: string; port: number } {
  const childEnv: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production" };
  delete childEnv.PORT;
  delete childEnv.BASE_PATH;
  delete childEnv.REPL_ID;
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) childEnv[key] = value;
  }

  const configPath = path.join(root, "artifacts", app, "vite.config.ts");
  const script = `
    const { default: config } = await import(${JSON.stringify(configPath)});
    process.stdout.write(JSON.stringify({ base: config.base, port: config.server.port }));
  `;
  const out = execFileSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), "--input-type=module", "-e", script],
    {
      cwd: path.join(root, "artifacts", app),
      env: childEnv,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  return JSON.parse(out);
}

// fe7e196: mockup-sandbox; 72f860d / d69b9a8: levelupauto-web and alset-web.
describe("fe7e196 / 72f860d / d69b9a8: web builds work without PORT and BASE_PATH", () => {
  const defaults: Record<string, number> = {
    "mockup-sandbox": 5173,
    "levelupauto-web": 3000,
    "alset-web": 3000,
  };

  for (const [app, port] of Object.entries(defaults)) {
    it(`${app} falls back to base "/" and port ${port}`, () => {
      assert.deepEqual(loadViteConfig(app, {}), { base: "/", port });
    });
  }

  for (const app of ["levelupauto-web", "alset-web"]) {
    it(`${app} strips trailing slashes from BASE_PATH (72f860d)`, () => {
      assert.equal(loadViteConfig(app, { BASE_PATH: "/portal//" }).base, "/portal");
      assert.equal(loadViteConfig(app, { BASE_PATH: "///" }).base, "/");
    });
  }

  it("still rejects an invalid PORT", () => {
    assert.throws(() => loadViteConfig("levelupauto-web", { PORT: "not-a-port" }));
  });
});

describe("982ba3d: Vercel SPA rewrites serve deep links", () => {
  const rewriteFor = (url: string) => {
    const config = JSON.parse(read("vercel.json")) as {
      rewrites?: { source: string; destination: string }[];
    };
    return (config.rewrites ?? []).find((r) => new RegExp(`^${r.source}$`).test(url));
  };

  for (const url of ["/", "/services", "/contact", "/book", "/testimonials", "/services/brakes"]) {
    it(`rewrites ${url} to /index.html`, () => {
      assert.equal(rewriteFor(url)?.destination, "/index.html");
    });
  }

  for (const url of ["/assets/index-abc.js", "/images/hero.jpg", "/api/healthz"]) {
    it(`does not rewrite ${url}`, () => {
      assert.ok(existsSync(path.join(root, "vercel.json")), "vercel.json present");
      assert.equal(rewriteFor(url), undefined);
    });
  }
});

describe("704087b: levelupauto-web site audit fixes", () => {
  const html = () => read("artifacts/levelupauto-web/index.html");

  it("allows pinch-zoom (no maximum-scale / user-scalable=no)", () => {
    const viewport = html().match(/<meta\s+name="viewport"\s+content="([^"]*)"/)?.[1];
    assert.ok(viewport, "viewport meta tag present");
    assert.doesNotMatch(viewport, /maximum-scale|user-scalable\s*=\s*(no|0)/);
  });

  it("has a non-empty meta description", () => {
    const description = html().match(/<meta\s+name="description"\s+content="([^"]*)"/)?.[1];
    assert.ok(description && description.trim().length > 20);
  });

  it("ships a robots.txt", () => {
    const robots = path.join(root, "artifacts/levelupauto-web/public/robots.txt");
    assert.ok(existsSync(robots));
    assert.match(readFileSync(robots, "utf8"), /User-agent:/i);
  });
});

describe("dependency security fixes stay in the lockfile", () => {
  const lockfile = () => read("pnpm-lock.yaml");
  // Only the resolved `packages:` section, not `overrides:` keys.
  const lock = () => lockfile().slice(lockfile().indexOf("\npackages:\n"));
  const versionsOf = (name: string) =>
    [...lock().matchAll(new RegExp(`^  ${name.replace("/", "\\/")}@(\\d+\\.\\d+\\.\\d+)[(:]`, "gm"))].map(
      (m) => m[1]!,
    );
  const atLeast = (v: string, min: string) => {
    const a = v.split(".").map(Number);
    const b = min.split(".").map(Number);
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
    return true;
  };

  it("6a3952e: no vulnerable postcss-selector-parser 6.0.10 is installed", () => {
    const versions = versionsOf("postcss-selector-parser");
    assert.ok(versions.length > 0);
    assert.ok(!versions.includes("6.0.10"), versions.join(", "));
  });

  it("cd68af3: image-size resolves to >= 2.0.3 and Metro carries the compatibility patch", () => {
    const versions = versionsOf("image-size");
    assert.ok(versions.length > 0);
    for (const v of versions) assert.ok(atLeast(v, "2.0.3"), `image-size@${v}`);
    assert.match(lockfile(), /^ {2}metro@0\.83\.3:\n {4}hash: \w+\n {4}path: patches\/metro@0\.83\.3\.patch$/m);
    assert.ok(existsSync(path.join(root, "patches/metro@0.83.3.patch")));
  });
});
