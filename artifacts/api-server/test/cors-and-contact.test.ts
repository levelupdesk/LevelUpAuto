import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { isCorsOriginAllowed, parseCorsOrigins } from "../src/lib/cors";
import { fakeDb, startApp, type TestServer } from "./helpers/app";

const ALLOWED = "https://app.levelupauto.test";
let server: TestServer;

before(async () => {
  server = await startApp({
    CORS_ORIGINS: ALLOWED,
    CONTACT_RATE_LIMIT_MAX: undefined,
    CONTACT_RATE_LIMIT_WINDOW_MS: undefined,
  });
});
after(() => server.close());

// Regression tests for a1e9cd6 ("fix: close pre-release security and hygiene
// gaps"): CORS allowlist and contact-form rate limiting.
describe("a1e9cd6: CORS is restricted to an allowlist", () => {
  const hostname = fc.domain();
  const origin = fc
    .tuple(fc.constantFrom("http", "https"), hostname)
    .map(([scheme, host]) => `${scheme}://${host}`);

  it("never allows an origin outside the configured list (property)", () => {
    fc.assert(
      fc.property(fc.uniqueArray(origin, { maxLength: 4 }), origin, fc.constantFrom("production", "test", undefined), (configured, candidate, nodeEnv) => {
        fc.pre(!configured.includes(candidate));
        assert.equal(
          isCorsOriginAllowed(candidate, { nodeEnv, configuredOrigins: configured }),
          false,
        );
        if (configured.length > 0) {
          assert.equal(
            isCorsOriginAllowed(configured[0], { nodeEnv, configuredOrigins: configured }),
            true,
          );
        }
      }),
    );
  });

  it("allows loopback origins only in development", () => {
    const opts = (nodeEnv: string) => ({ nodeEnv, configuredOrigins: [] });
    assert.equal(isCorsOriginAllowed("http://localhost:5173", opts("development")), true);
    assert.equal(isCorsOriginAllowed("http://localhost:5173", opts("production")), false);
    assert.equal(isCorsOriginAllowed("http://localhost.evil.test", opts("development")), false);
  });

  it("rejects malformed CORS_ORIGINS entries", () => {
    assert.deepEqual(parseCorsOrigins(" https://a.test , https://b.test:8443 "), [
      "https://a.test",
      "https://b.test:8443",
    ]);
    assert.throws(() => parseCorsOrigins("*"), /Invalid CORS origin/);
    assert.throws(() => parseCorsOrigins("https://a.test/path"), /Invalid CORS origin/);
  });

  it("the running API does not echo a wildcard or foreign origin", async () => {
    const foreign = await fetch(`${server.url}/api/healthz`, {
      headers: { origin: "https://evil.test" },
    });
    assert.equal(foreign.headers.get("access-control-allow-origin"), null);

    const allowed = await fetch(`${server.url}/api/healthz`, {
      headers: { origin: ALLOWED },
    });
    assert.equal(allowed.headers.get("access-control-allow-origin"), ALLOWED);
  });
});

describe("a1e9cd6: the public contact endpoint is rate limited", () => {
  it("returns 429 after 5 submissions from one client", async () => {
    const submit = () =>
      fetch(`${server.url}/api/contact`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Test", email: "t@example.test", message: "hi" }),
      });

    for (let i = 1; i <= 5; i++) {
      fakeDb.reset();
      const res = await submit();
      assert.equal(res.status, 200, `submission ${i}`);
    }

    fakeDb.reset();
    const blocked = await submit();
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
    assert.equal(fakeDb.queries.length, 0, "blocked submissions must not be stored");
  });
});
