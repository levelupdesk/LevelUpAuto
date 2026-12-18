import { describe, expect, it } from "vitest";
import { assessWrite, confirmationPhrase, SAFE_12V, SAFE_24V, writeBlockers, type WriteRequest } from "@/lib/safety/gate";
import { emitAuthorized } from "@/lib/safety/emit";
import { frameDigest, resetPermitReplayForTests, verifySignedPermit } from "@/lib/safety/permit";
import { SERVICE_TASKS, intendedFrame } from "@/lib/services/catalog";
import { commitWrite, readAudit, resetAuditForTests } from "@/server/audit";
import { permitSecret } from "@/server/secret";
import { interpretVoice } from "@/lib/voice/commands";

const frame = intendedFrame(SERVICE_TASKS[0]!);

function request(overrides: Partial<WriteRequest> = {}): WriteRequest {
  const actionId = overrides.actionId ?? "oil-service-reset";
  return {
    source: "technician-ui",
    actionId,
    dryRun: false,
    vehicleState: SAFE_12V,
    confirmation: {
      technicianName: "Avery Quinn",
      actionId,
      phrase: confirmationPhrase(actionId),
      acknowledgedRisk: true,
    },
    frames: [frame],
    ...overrides,
  };
}

describe("fail-closed write gate", () => {
  it("refuses voice, AI, automation, and jobs even with a perfect confirmation", () => {
    for (const source of ["voice", "ai", "automation", "job"] as const) {
      const decision = assessWrite(request({ source }));
      expect(decision.emit).toBe(false);
      expect(decision.reasons.some((reason) => reason.includes(source))).toBe(true);
    }
  });

  it("blocks an unsafe vehicle and a missing confirmation", () => {
    expect(assessWrite(request({ vehicleState: { ...SAFE_12V, gear: "D", speedKph: 8 } })).emit).toBe(false);
    expect(assessWrite(request({ vehicleState: { ...SAFE_12V, batteryVoltage: 10.2 } })).reasons).toContain("battery-voltage-out-of-range");
    expect(assessWrite(request({ vehicleState: { ...SAFE_24V, batteryVoltage: 27.2 }, confirmation: null })).reasons).toContain("missing-confirmation");
    expect(assessWrite(request({ dryRun: true })).reasons).toContain("dry-run");
    expect(assessWrite(request({ dryRun: undefined })).emit).toBe(false);
  });

  it("allows only an explicit technician confirmation in a safe state", () => {
    const decision = assessWrite(request());
    expect(decision.emit).toBe(true);
    expect(decision.reasons).toEqual([]);
    expect(writeBlockers(request({ vehicleState: { ...SAFE_12V, ignition: "crank" } }))).toContain("ignition-not-ready");
  });

  it("does not emit frames for voice, an unsafe state, or an arbitrary permit string", async () => {
    const log = { frames: [] as WriteRequest["frames"] };
    expect((await emitAuthorized(request({ source: "voice" }), "permit", log)).emitted).toBe(0);
    expect((await emitAuthorized(request({ vehicleState: { ...SAFE_12V, parkingBrakeSet: false } }), "permit", log)).emitted).toBe(0);
    expect(log.frames).toHaveLength(0);
    expect((await emitAuthorized(request(), null, log)).emitted).toBe(0);
    expect((await emitAuthorized(request(), "permit", log)).emitted).toBe(0);
  });

  it("writes an immutable audit entry before a frame can be emitted", async () => {
    resetAuditForTests();
    resetPermitReplayForTests();
    process.env.CANHELM_PERMIT_SECRET = "unit-permit-secret-unit-permit-secret";
    const current = request();
    const digest = await frameDigest(current.frames.map((frame) => ({ bus: frame.bus, bytes: frame.bytes })));
    const issued = Date.parse("2026-12-18T00:00:00.000Z");
    const committed = await commitWrite(current, {
      sessionId: "a".repeat(32),
      frameDigest: digest,
      bus: current.frames[0]?.bus ?? "uds",
      at: "2026-12-18T00:00:00.000Z",
    });
    expect(committed.emit).toBe(true);
    const claims = await verifySignedPermit(
      committed.permit ?? "",
      permitSecret(),
      { actionId: current.actionId, frameDigest: digest },
      issued + 1000,
    );
    expect(claims?.sessionId).toBe("a".repeat(32));
    expect(Object.isFrozen(committed.audit)).toBe(true);
    const denied = await commitWrite(request({ source: "ai" }), {
      sessionId: "a".repeat(32),
      frameDigest: digest,
      bus: "uds",
    });
    expect(denied.emit).toBe(false);
    expect(denied.emittedFrames).toHaveLength(0);
    expect(denied.permit).toBeNull();
    const copy = readAudit();
    copy.pop();
    expect(readAudit()).toHaveLength(2);
  });

  it("keeps every catalog task closed for voice and AI", () => {
    expect(SERVICE_TASKS.length).toBeGreaterThanOrEqual(48);
    for (const task of SERVICE_TASKS) {
      const base = request({
        actionId: task.id,
        frames: [intendedFrame(task)],
        requiresHvIsolated: task.requiresHvIsolated,
        vehicleState: task.requiresHvIsolated ? { ...SAFE_12V, hvContactorsClosed: false } : SAFE_12V,
        confirmation: {
          technicianName: "Avery Quinn",
          actionId: task.id,
          phrase: confirmationPhrase(task.id),
          acknowledgedRisk: true,
        },
      });
      expect(assessWrite({ ...base, source: "voice" }).emit).toBe(false);
      expect(assessWrite({ ...base, source: "ai" }).emit).toBe(false);
    }
  });
});

describe("CanHelm Voice", () => {
  it("navigates and queries without a write path", () => {
    expect(interpretVoice("show topology")).toMatchObject({ kind: "layout", layout: "topology-location" });
    expect(interpretVoice("what is the rpm")).toMatchObject({ kind: "query", pid: "engine-speed" });
    expect(interpretVoice("scan network")).toMatchObject({ kind: "scan" });
  });

  it("refuses write language even when a navigation word is present", () => {
    expect(interpretVoice("show topology and clear codes").kind).toBe("refused");
    expect(interpretVoice("reset the oil service").kind).toBe("refused");
    expect(interpretVoice("unlock the gateway").kind).toBe("refused");
    expect(interpretVoice("run an active test").kind).toBe("refused");
  });
});
