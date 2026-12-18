import { beforeEach, describe, expect, it } from "vitest";
import { POST as challenge } from "@/app/api/safety/challenge/route";
import { POST as safety } from "@/app/api/safety/commit/route";
import { POST as verify } from "@/app/api/safety/verify/route";
import { verifySingleFramePermit } from "@/components/safety/InstallPermitGate";
import { confirmationPhrase, SAFE_12V } from "@/lib/safety/gate";
import { resetPermitReplayForTests } from "@/lib/safety/permit";
import { clientAddress, MAX_RATE_BUCKETS, rateLimit, rateLimitBucketCount, rateLimitResponse, resetRateLimitForTests } from "@/server/rate-limit";
import { resetChallengesForTests } from "@/server/safety-flow";

const SECRET = "unit-permit-secret-unit-permit-secret";

beforeEach(() => {
  resetChallengesForTests();
  resetPermitReplayForTests();
  resetRateLimitForTests();
  process.env.CANHELM_PERMIT_SECRET = SECRET;
  setNodeEnv("test");
});

describe("final QA", () => {
  it("M1 signs the session cookie and adds Secure on production or HTTPS", async () => {
    const unsigned = `canhelm_session=${"ab".repeat(16)}`;
    const rejected = await challenge(
      jsonRequest("http://canhelm.test/api/safety/challenge", { actionId: "oil-service-reset" }, { cookie: unsigned }),
    );
    const minted = rejected.headers.get("set-cookie") ?? "";
    expect(minted).toMatch(/canhelm_session=[a-f0-9]{32}\.[a-f0-9]{64}/);
    expect(minted).not.toContain(unsigned);
    expect(minted).not.toContain("; Secure");
    const commit = await safety(
      jsonRequest(
        "http://canhelm.test/api/safety/commit",
        {
          source: "technician-ui",
          actionId: "oil-service-reset",
          dryRun: false,
          technicianConfirmed: true,
          challenge: ((await rejected.json()) as { challenge: string }).challenge,
          vehicleState: SAFE_12V,
          confirmation: confirmationBody("oil-service-reset"),
        },
        { cookie: unsigned },
      ),
    );
    expect(commit.status).toBe(403);

    const opened = await challenge(jsonRequest("http://canhelm.test/api/safety/challenge", { actionId: "oil-service-reset" }));
    const real = opened.headers.get("set-cookie")?.split(";")[0] ?? "";
    const flipped = real.replace(/[a-f0-9]$/, (char) => (char === "a" ? "b" : "a"));
    const broken = await safety(
      jsonRequest(
        "http://canhelm.test/api/safety/commit",
        {
          source: "technician-ui",
          actionId: "oil-service-reset",
          dryRun: false,
          technicianConfirmed: true,
          challenge: ((await opened.json()) as { challenge: string }).challenge,
          vehicleState: SAFE_12V,
          confirmation: confirmationBody("oil-service-reset"),
        },
        { cookie: flipped },
      ),
    );
    expect(flipped).not.toBe(real);
    expect(broken.status).toBe(403);

    setNodeEnv("production");
    const production = await challenge(jsonRequest("http://canhelm.test/api/safety/challenge", { actionId: "oil-service-reset" }));
    expect(production.headers.get("set-cookie")).toContain("; Secure");
    setNodeEnv("test");
    const https = await challenge(jsonRequest("https://canhelm.com/api/safety/challenge", { actionId: "oil-service-reset" }));
    expect(https.headers.get("set-cookie")).toContain("; Secure");
    const forwarded = await challenge(
      jsonRequest("http://canhelm.test/api/safety/challenge", { actionId: "oil-service-reset" }, { "x-forwarded-proto": "https, http" }),
    );
    expect(forwarded.headers.get("set-cookie")).toContain("; Secure");
  });

  it("M2 binds permit verification to the caller session and a single bus", async () => {
    expect(await verifySingleFramePermit("permit", [])).toBe(false);
    expect(
      await verifySingleFramePermit("permit", [
        { bus: "uds", bytes: Uint8Array.of(1) },
        { bus: "uds", bytes: Uint8Array.of(2) },
      ]),
    ).toBe(false);

    const opened = await challenge(jsonRequest("https://canhelm.com/api/safety/challenge", { actionId: "oil-service-reset" }));
    const issued = (await opened.json()) as { challenge: string; frameDigest: string };
    const cookie = opened.headers.get("set-cookie")?.split(";")[0] ?? "";
    const committed = await safety(
      jsonRequest(
        "https://canhelm.com/api/safety/commit",
        {
          source: "technician-ui",
          actionId: "oil-service-reset",
          dryRun: false,
          technicianConfirmed: true,
          challenge: issued.challenge,
          frameDigest: issued.frameDigest,
          vehicleState: SAFE_12V,
          confirmation: confirmationBody("oil-service-reset"),
        },
        { cookie },
      ),
    );
    const body = (await committed.json()) as { permit: string; frames: { hex: string; bus: string }[] };
    const frame = body.frames[0];
    const missing = await verify(jsonRequest("https://canhelm.com/api/safety/verify", { permit: body.permit, bytesHex: frame?.hex, bus: frame?.bus }));
    expect(missing.status).toBe(401);
    const other = await challenge(jsonRequest("https://canhelm.com/api/safety/challenge", { actionId: "oil-service-reset" }));
    const otherCookie = other.headers.get("set-cookie")?.split(";")[0] ?? "";
    const mismatch = await verify(
      jsonRequest("https://canhelm.com/api/safety/verify", { permit: body.permit, bytesHex: frame?.hex, bus: frame?.bus }, { cookie: otherCookie }),
    );
    expect(mismatch.status).toBe(403);
    const wrongBus = await verify(
      jsonRequest("https://canhelm.com/api/safety/verify", { permit: body.permit, bytesHex: frame?.hex, bus: "j1939" }, { cookie }),
    );
    expect(wrongBus.status).toBe(403);
    const accepted = await verify(
      jsonRequest("https://canhelm.com/api/safety/verify", { permit: body.permit, bytesHex: frame?.hex, bus: frame?.bus }, { cookie }),
    );
    expect(accepted.status).toBe(200);
  });

  it("L1 returns a structured 503 when production has no permit secret", async () => {
    const previous = process.env.CANHELM_PERMIT_SECRET;
    delete process.env.CANHELM_PERMIT_SECRET;
    setNodeEnv("production");
    try {
      const response = await challenge(jsonRequest("http://canhelm.test/api/safety/challenge", { actionId: "oil-service-reset" }));
      const body = (await response.json()) as { error: { code: string } };
      expect(response.status).toBe(503);
      expect(body.error.code).toBe("secret-unavailable");
    } finally {
      setNodeEnv("test");
      if (previous) {
        process.env.CANHELM_PERMIT_SECRET = previous;
      }
    }
  });

  it("M3 caps rate-limit buckets and prefers x-real-ip", () => {
    const now = 1_700_000_000_000;
    for (let index = 0; index < MAX_RATE_BUCKETS + 25; index += 1) {
      rateLimit(`burst:${index}`, 5, 60_000, now);
    }
    expect(rateLimitBucketCount()).toBeLessThanOrEqual(MAX_RATE_BUCKETS);

    const first = new Request("http://canhelm.test/api/diagnostics", { headers: { "x-real-ip": "203.0.113.8", "x-forwarded-for": "198.51.100.4" } });
    const sameReal = new Request("http://canhelm.test/api/diagnostics", { headers: { "x-real-ip": "203.0.113.8", "x-forwarded-for": "198.51.100.9" } });
    const forwardedOnly = new Request("http://canhelm.test/api/diagnostics", { headers: { "x-real-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.4" } });
    expect(clientAddress(first)).toBe("203.0.113.8");
    expect(rateLimitResponse(first, "precedence", 1)).toBeNull();
    expect(rateLimitResponse(sameReal, "precedence", 1)?.status).toBe(429);
    expect(rateLimitResponse(forwardedOnly, "precedence", 1)).toBeNull();
  });
});

function jsonRequest(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function confirmationBody(actionId: string) {
  return {
    technicianName: "Avery Quinn",
    actionId,
    phrase: confirmationPhrase(actionId),
    acknowledgedRisk: true,
  };
}

function setNodeEnv(value: string): void {
  Reflect.set(process.env, "NODE_ENV", value);
}
