import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fakeDb, startApp, type TestServer } from "./helpers/app";

let server: TestServer;
let storedHash: string;

before(async () => {
  server = await startApp();
  const { hashPassword } = await import("../src/lib/alset-auth");
  // Random test-only password; never used outside this process.
  storedHash = hashPassword(`correct-${Math.random()}`);
});
after(() => server.close());

const login = (email: string, password: string) =>
  fetch(`${server.url}/api/alset/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

// Regression test for cc568b5 ("fix: rate limit login ...").
describe("cc568b5: login attempts are rate limited per IP and email", () => {
  it("returns 429 after 5 failed attempts and stops checking passwords", async () => {
    const user = { id: 1, email: "owner@example.test", role: "owner", passwordHash: storedHash };
    for (let attempt = 1; attempt <= 5; attempt++) {
      fakeDb.reset();
      fakeDb.respond([user]);
      const res = await login("owner@example.test", `wrong-${attempt}`);
      assert.equal(res.status, 401, `attempt ${attempt}`);
    }

    fakeDb.reset();
    const blocked = await login("Owner@Example.test ", "wrong-6");
    assert.equal(blocked.status, 429);
    assert.equal(fakeDb.queries.length, 0, "rate-limited logins must not hit the database");
  });

  it("tracks each email separately", async () => {
    fakeDb.reset();
    fakeDb.respond([]);
    const res = await login("someone-else@example.test", "wrong");
    assert.equal(res.status, 401);
  });
});
