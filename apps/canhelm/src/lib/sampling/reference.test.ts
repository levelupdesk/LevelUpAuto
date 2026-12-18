import { describe, expect, it } from "vitest";
import { decimate, referenceDelta, referenceStats } from "@/lib/sampling/reference";
import { samplePids } from "@/lib/simulator/sample";
import { sampleScope } from "@/lib/simulator/scope";
import { VEHICLES } from "@/lib/simulator/vehicles";

describe("reference sampling", () => {
  it("computes min, max, and average", () => {
    expect(referenceStats([2, 4, 6, 8])).toEqual({ count: 4, min: 2, max: 8, average: 5 });
    expect(referenceStats([3])).toEqual({ count: 1, min: 3, max: 3, average: 3 });
    expect(() => referenceStats([])).toThrow(/empty/);
    expect(() => referenceStats([1, Number.NaN])).toThrow(/non-finite/);
  });

  it("subtracts pre-repair stats from post-repair stats", () => {
    const delta = referenceDelta(referenceStats([2, 4, 6]), referenceStats([4, 6, 8]));
    expect(delta).toEqual({ min: 2, max: 2, average: 2 });
  });

  it("keeps a simulator series inside its own min and max", () => {
    const vehicle = VEHICLES[0];
    expect(vehicle).toBeDefined();
    if (!vehicle) {
      return;
    }
    const samples = Array.from({ length: 10 }, (_, tick) => samplePids(vehicle, tick).find((pid) => pid.id === "engine-speed")?.value ?? 0);
    const stats = referenceStats(samples);
    expect(stats.min).toBeLessThanOrEqual(stats.average);
    expect(stats.average).toBeLessThanOrEqual(stats.max);
    expect(decimate(samples, 4)).toHaveLength(4);
  });
});

describe("oscilloscope references", () => {
  it("keeps resolver sine and cosine nearly orthogonal", () => {
    let dot = 0;
    let left = 0;
    let right = 0;
    for (let index = 0; index < 800; index += 1) {
      const time = index / 80000;
      const sine = sampleScope("resolver", 0, time);
      const cosine = sampleScope("resolver", 1, time);
      dot += sine * cosine;
      left += sine * sine;
      right += cosine * cosine;
    }
    expect(Math.abs(dot / Math.sqrt(left * right))).toBeLessThan(0.05);
  });

  it("is deterministic and produces a 1 kHz control-pilot edge rate", () => {
    expect(sampleScope("ac-charge", 0, 0.00125)).toBe(sampleScope("ac-charge", 0, 0.00125));
    let edges = 0;
    let previous = sampleScope("ac-charge", 0, 0);
    for (let index = 1; index <= 1000; index += 1) {
      const value = sampleScope("ac-charge", 0, index / 10000);
      if (value > 0 && previous < 0) {
        edges += 1;
      }
      previous = value;
    }
    expect(edges).toBeGreaterThan(90);
    expect(edges).toBeLessThan(110);
  });
});
