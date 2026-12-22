import "server-only";
import { dviPoints, type DviRating } from "@/lib/dvi/points";
import { readOnlyScan } from "@/lib/simulator/respond";
import { vehicleById } from "@/lib/simulator/vehicles";
import { sendEmail } from "@/server/email";
import { AppError } from "@/server/errors";
import { assertProcessStore } from "@/server/store";

export type JobStatus = "queued" | "running" | "succeeded" | "failed";

export interface Job {
  id: string;
  kind: "vehicle-scan" | "dvi-report";
  status: JobStatus;
  history: JobStatus[];
  result?: unknown;
  error?: string;
}

const MAX_JOBS = 200;
const jobs: Job[] = [];
let counter = 0;

export async function enqueue(kind: Job["kind"], payload: Record<string, unknown>): Promise<Job> {
  assertProcessStore();
  counter += 1;
  const job: Job = { id: `job-${counter}`, kind, status: "queued", history: ["queued"] };
  jobs.push(job);
  if (jobs.length > MAX_JOBS) {
    jobs.shift();
  }
  await processJob(job, payload);
  return job;
}

async function processJob(job: Job, payload: Record<string, unknown>): Promise<void> {
  job.status = "running";
  job.history.push("running");
  try {
    if (job.kind === "vehicle-scan") {
      const vehicleId = typeof payload.vehicleId === "string" ? payload.vehicleId : "";
      const vehicle = vehicleById(vehicleId);
      if (!vehicle) {
        throw new AppError("unknown-vehicle", "Unknown vehicle.", 404);
      }
      const scan = readOnlyScan(vehicle, 0);
      job.result = scan;
    } else {
      const vehicleId = typeof payload.vehicleId === "string" ? payload.vehicleId : "ice-sedan";
      const vehicle = vehicleById(vehicleId);
      const points = dviPoints(vehicle?.vehicleClass ?? "ice");
      const ratings = payload.ratings && typeof payload.ratings === "object" ? (payload.ratings as Record<string, DviRating>) : {};
      const damaged = points.filter((point) => ratings[point.id] === "damaged").map((point) => point.label);
      const summary = damaged.length > 0 ? `Noted damage: ${damaged.join(", ")}.` : "No damaged points were marked.";
      job.result = { readOnly: true, summary, pointCount: points.length };
      const to = typeof payload.email === "string" ? payload.email : "";
      if (to.includes("@")) {
        await sendEmail({ to, subject: "CanHelm DVI report", text: summary });
      }
    }
    job.status = "succeeded";
    job.history.push("succeeded");
  } catch (error) {
    job.status = "failed";
    job.history.push("failed");
    job.error = error instanceof Error ? error.message : "Job failed";
  }
}

export function getJob(id: string): Job | undefined {
  assertProcessStore();
  return jobs.find((job) => job.id === id);
}

export function jobSummary(): { queued: number; running: number } {
  return {
    queued: jobs.filter((job) => job.status === "queued").length,
    running: jobs.filter((job) => job.status === "running").length,
  };
}

export function resetJobsForTests(): void {
  jobs.length = 0;
  counter = 0;
}
