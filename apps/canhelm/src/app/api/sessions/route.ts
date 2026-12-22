import { listSnapshots, saveSnapshot } from "@/server/store";
import { AppError, toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";

export async function GET() {
  try {
    return Response.json({ snapshots: listSnapshots() });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request, 1_000_000);
    assertNoEmbeddedMedia(body);
    if (!isRecord(body) || typeof body.vehicleId !== "string" || !Array.isArray(body.pids)) {
      throw new AppError("invalid-session", "Snapshot needs a vehicle and PID samples.", 400);
    }
    const pids = body.pids.slice(0, 32).map((item) => {
      if (!isRecord(item) || typeof item.id !== "string" || !Array.isArray(item.samples)) {
        throw new AppError("invalid-session", "PID sample is invalid.", 400);
      }
      const samples = item.samples.filter((value): value is number => typeof value === "number" && Number.isFinite(value)).slice(0, 2000);
      return { id: item.id.slice(0, 40), samples };
    });
    const snapshot = saveSnapshot({
      vehicleId: body.vehicleId.slice(0, 40),
      pids,
      note: typeof body.note === "string" ? body.note.slice(0, 400) : "",
    });
    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

function assertNoEmbeddedMedia(value: unknown): void {
  if (typeof value === "string") {
    if (value.length > 8000 || value.startsWith("data:")) {
      throw new AppError("payload-too-large", "Session JSON cannot carry photos or waveforms. Use the direct upload.", 413);
    }
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 4000) {
      throw new AppError("payload-too-large", "Snapshot is too large. Decimate it or use the direct upload.", 413);
    }
    for (const item of value) {
      assertNoEmbeddedMedia(item);
    }
    return;
  }
  if (isRecord(value)) {
    for (const item of Object.values(value)) {
      assertNoEmbeddedMedia(item);
    }
  }
}
