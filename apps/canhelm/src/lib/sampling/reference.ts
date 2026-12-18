export interface SampleStats {
  count: number;
  min: number;
  max: number;
  average: number;
}

export interface SampleDelta {
  min: number;
  max: number;
  average: number;
}

export function referenceStats(values: readonly number[]): SampleStats {
  if (values.length === 0) {
    throw new Error("Reference sample is empty");
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new Error("Reference sample contains a non-finite value");
    }
    if (value < min) {
      min = value;
    }
    if (value > max) {
      max = value;
    }
    sum += value;
  }
  return { count: values.length, min, max, average: sum / values.length };
}

export function referenceDelta(pre: SampleStats, post: SampleStats): SampleDelta {
  return {
    min: post.min - pre.min,
    max: post.max - pre.max,
    average: post.average - pre.average,
  };
}

export function decimate(values: readonly number[], maxPoints: number): number[] {
  if (maxPoints < 2) {
    throw new Error("Need at least two points");
  }
  if (values.length <= maxPoints) {
    return [...values];
  }
  const out: number[] = [];
  const step = (values.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    out.push(values[Math.round(i * step)] ?? 0);
  }
  return out;
}
