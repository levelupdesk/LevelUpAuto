import "server-only";
import { AppError } from "@/server/errors";

export interface SessionSnapshot {
  id: string;
  vehicleId: string;
  savedAt: string;
  pids: { id: string; samples: number[] }[];
  note: string;
}

export type DatabaseStatus = "unconfigured" | "unwired";

const MAX_SNAPSHOTS = 200;
const snapshots: SessionSnapshot[] = [];
let counter = 0;

export function databaseStatus(): DatabaseStatus {
  return process.env.DATABASE_URL ? "unwired" : "unconfigured";
}

export function persistenceMode(): "memory" {
  return "memory";
}

export function assertProcessStore(): void {
  if (process.env.DATABASE_URL) {
    throw new AppError(
      "database-unwired",
      "DATABASE_URL is set, but CanHelm has no schema or driver. Persistence stays fail-closed until that wiring lands.",
      503,
    );
  }
}

export function saveSnapshot(input: Omit<SessionSnapshot, "id" | "savedAt">): SessionSnapshot {
  assertProcessStore();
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
  assertProcessStore();
  return [...snapshots];
}

export function resetStoreForTests(): void {
  snapshots.length = 0;
  counter = 0;
}
