import { before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import * as fakeDb from "./helpers/fake-db";
import { TEST_AUTH_SECRET } from "./helpers/app";

mock.module("@workspace/db", { namedExports: { db: fakeDb.db, pool: {} } });

const auth = await import("../src/lib/alset-auth");

// Regression tests for fb2620d ("fix: tighten alset auth and access checks").
describe("fb2620d: token signing and request authentication", () => {
  before(() => {
    fakeDb.reset();
  });

  it("refuses to sign tokens with DATABASE_URL when ALSET_AUTH_SECRET is unset", () => {
    const saved = { secret: process.env.ALSET_AUTH_SECRET, url: process.env.DATABASE_URL };
    delete process.env.ALSET_AUTH_SECRET;
    process.env.DATABASE_URL = "postgres://placeholder@localhost/levelupauto_test";
    try {
      assert.throws(() => auth.makeToken(1, "owner"), /ALSET_AUTH_SECRET/);
    } finally {
      process.env.ALSET_AUTH_SECRET = saved.secret;
      if (saved.url === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = saved.url;
    }
  });

  it("rejects a validly signed token whose user no longer exists", async () => {
    process.env.ALSET_AUTH_SECRET = TEST_AUTH_SECRET;
    const token = auth.makeToken(42, "admin");
    fakeDb.reset();
    fakeDb.respond([]); // user lookup: deleted
    const user = await auth.getRequestUser({
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(user, null);
    assert.equal(fakeDb.queries.length, 1, "getRequestUser must check the database");
  });

  it("accepts a token whose user still exists with the same role", async () => {
    process.env.ALSET_AUTH_SECRET = TEST_AUTH_SECRET;
    const token = auth.makeToken(7, "shop");
    fakeDb.reset();
    fakeDb.respond([{ id: 7, role: "shop" }]);
    assert.deepEqual(
      await auth.getRequestUser({ headers: { authorization: `Bearer ${token}` } }),
      { userId: 7, role: "shop" },
    );
  });
});
