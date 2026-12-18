import "server-only";

export interface SessionSnapshot {
  id: string;
  vehicleId: string;
  savedAt: string;
  pids: { id: string; samples: number[] }[];
  note: string;
}

const MAX_SNAPSHOTS = 200;
const snapshots: SessionSnapshot[] = [];
let counter = 0;

export function databaseStatus(): "unconfigured" | "configured" {
  return process.env.DATABASE_URL ? "configured" : "unconfigured";
}

export function saveSnapshot(input: Omit<SessionSnapshot, "id" | "savedAt">): SessionSnapshot {
  counter += 1;
  const snapshot: SessionSnapshot = {
    ...input,
    id: `snap-${counter}`,
    savedAt: new Date().toISOString(),
    pids: input.pids.map((pid) => ({ id: pid.id, samples: pid.samples.slice(0, 2000) })),
  };
  snapshots.push(snapshot);
  if (snapshots.length > MAX_SNAPSHOTS) {
    snapshots.shift();
  }
  return snapshot;
}

export function listSnapshots(): SessionSnapshot[] {
  return [...snapshots];
}

export function resetStoreForTests(): void {
  snapshots.length = 0;
  counter = 0;
}
