import { enqueue } from "@/server/jobs";
import { AppError, toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body) || (body.kind !== "vehicle-scan" && body.kind !== "dvi-report")) {
      throw new AppError("invalid-job", "Job kind must be vehicle-scan or dvi-report.", 400);
    }
    const payload = isRecord(body.payload) ? body.payload : {};
    const job = await enqueue(body.kind, payload);
    return Response.json({ job });
  } catch (error) {
    return toErrorResponse(error);
  }
}
