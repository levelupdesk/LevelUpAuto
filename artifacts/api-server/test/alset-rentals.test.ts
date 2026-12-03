import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fakeDb, startApp, type TestServer } from "./helpers/app";

let server: TestServer;
let makeToken: typeof import("../src/lib/alset-auth").makeToken;

before(async () => {
  server = await startApp();
  ({ makeToken } = await import("../src/lib/alset-auth"));
});
after(() => server.close());
beforeEach(() => fakeDb.reset());

const RENTAL_COMPANY_ID = 30;

function rental(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    bookingNumber: "RNT-TEST",
    claimId: null,
    ownerId: 10,
    rentalCompanyId: null,
    vehicleType: "sedan",
    startDate: "2026-09-25",
    endDate: null,
    dailyRate: null,
    totalCost: null,
    status: "requested",
    notes: null,
    createdAt: new Date("2026-09-25T00:00:00Z"),
    ...overrides,
  };
}

async function patchRental(body: unknown) {
  return fetch(`${server.url}/api/alset/rentals/5`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${makeToken(RENTAL_COMPANY_ID, "rental")}`,
    },
    body: JSON.stringify(body),
  });
}

function updates() {
  return fakeDb.queries.filter((q) => q.op === "update").map((q) => q.set);
}

describe("57cd5e9: rental companies can claim unassigned rentals", () => {
  it("assigns an unassigned rental to the company that claims it", async () => {
    fakeDb.respond(
      [{ id: RENTAL_COMPANY_ID, role: "rental" }], // getRequestUser
      [rental()], // current rental
      [rental({ rentalCompanyId: RENTAL_COMPANY_ID })], // update ... returning
      [{ id: 10, name: "Owner" }], // rentalRow owner
      [{ id: RENTAL_COMPANY_ID, name: "Rental Co" }], // rentalRow company
    );
    const res = await patchRental({});
    assert.equal(res.status, 200);
    assert.deepEqual(updates(), [{ rentalCompanyId: RENTAL_COMPANY_ID }]);
  });
});

describe("e759c8c: claiming an unassigned rental cannot also change it", () => {
  it("rejects a status change on a rental the company has not claimed", async () => {
    fakeDb.respond(
      [{ id: RENTAL_COMPANY_ID, role: "rental" }],
      [rental()],
    );
    const res = await patchRental({ status: "confirmed" });
    assert.equal(res.status, 404);
    assert.deepEqual(updates(), [], "no update may be issued");
  });

  it("rejects a dailyRate change on a rental the company has not claimed", async () => {
    fakeDb.respond(
      [{ id: RENTAL_COMPANY_ID, role: "rental" }],
      [rental()],
    );
    const res = await patchRental({ dailyRate: 1 });
    assert.equal(res.status, 404);
    assert.deepEqual(updates(), []);
  });
});
