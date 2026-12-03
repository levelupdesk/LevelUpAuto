import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import type {
  AlsetClaim,
  AlsetRental,
  AlsetTowing,
  AlsetVehicle,
} from "@workspace/db/schema";
import type { AlsetRole, AlsetSession } from "../src/lib/alset-auth";
import {
  canUpdateClaim,
  canUpdateRental,
  canUpdateTowingJob,
  canViewClaim,
  canViewRental,
  canViewTowingJob,
  canViewVehicle,
} from "../src/lib/alset-access";

const roles: AlsetRole[] = ["owner", "shop", "insurer", "towing", "rental", "admin"];
const id = fc.integer({ min: 1, max: 50 });
const maybeId = fc.option(id, { nil: null });
const session = (role: AlsetRole) =>
  id.map((userId): AlsetSession => ({ userId, role }));

// Regression tests for fb2620d ("fix: tighten alset auth and access checks")
// and 57cd5e9 ("fix: restore rental and towing visibility semantics").
describe("fb2620d: access checks require an explicit assignment", () => {
  it("insurers can view/update a claim only when it is assigned to them", () => {
    fc.assert(
      fc.property(session("insurer"), maybeId, id, (user, insurerId, ownerId) => {
        const claim = { insurerId, ownerId } as AlsetClaim;
        const assigned = insurerId === user.userId;
        assert.equal(canViewClaim(user, claim), assigned);
        assert.equal(canUpdateClaim(user, claim), assigned);
      }),
    );
  });

  it("shops can view a vehicle only with an assigned work order", () => {
    fc.assert(
      fc.property(
        session("shop"),
        id,
        fc.option(fc.boolean(), { nil: undefined }),
        (user, ownerId, hasAssignedWorkOrder) => {
          const vehicle = { ownerId } as AlsetVehicle;
          assert.equal(
            canViewVehicle(user, vehicle, { hasAssignedWorkOrder }),
            hasAssignedWorkOrder === true,
          );
        },
      ),
    );
  });

  it("towing and rental companies can update only jobs assigned to them", () => {
    fc.assert(
      fc.property(id, maybeId, (userId, companyId) => {
        const assigned = companyId === userId;
        assert.equal(
          canUpdateTowingJob(
            { userId, role: "towing" },
            { assignedCompanyId: companyId } as AlsetTowing,
          ),
          assigned,
        );
        assert.equal(
          canUpdateRental(
            { userId, role: "rental" },
            { rentalCompanyId: companyId } as AlsetRental,
          ),
          assigned,
        );
      }),
    );
  });

  it("non-admin roles never gain access to records they are not party to", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...roles.filter((r) => r !== "admin")),
        id,
        (role, userId) => {
          const other = userId + 1;
          const user = { userId, role };
          assert.equal(
            canViewClaim(user, { ownerId: other, insurerId: other } as AlsetClaim),
            false,
          );
          assert.equal(
            canUpdateClaim(user, { ownerId: other, insurerId: other } as AlsetClaim),
            false,
          );
        },
      ),
    );
  });
});

describe("57cd5e9: towing/rental companies still see the unassigned queue", () => {
  it("towing companies see unassigned jobs and their own, never another company's", () => {
    fc.assert(
      fc.property(session("towing"), maybeId, id, (user, assignedCompanyId, requestedById) => {
        const job = { assignedCompanyId, requestedById } as AlsetTowing;
        assert.equal(
          canViewTowingJob(user, job),
          assignedCompanyId === null || assignedCompanyId === user.userId,
        );
      }),
    );
  });

  it("rental companies see unassigned rentals and their own, never another company's", () => {
    fc.assert(
      fc.property(session("rental"), maybeId, id, (user, rentalCompanyId, ownerId) => {
        const rental = { rentalCompanyId, ownerId } as AlsetRental;
        assert.equal(
          canViewRental(user, rental),
          rentalCompanyId === null || rentalCompanyId === user.userId,
        );
      }),
    );
  });
});
