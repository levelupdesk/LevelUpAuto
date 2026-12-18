import { createUploadGrant } from "@/server/uploads";
import { AppError, toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";
import type { UploadPurpose } from "@/lib/uploads/policy";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body)) {
      throw new AppError("invalid-body", "Expected a JSON object.", 400);
    }
    const purpose: UploadPurpose | null = body.purpose === "dvi-photo" || body.purpose === "waveform" ? body.purpose : null;
    if (!purpose || typeof body.filename !== "string" || typeof body.contentType !== "string" || typeof body.byteLength !== "number") {
      throw new AppError("invalid-upload", "Upload intent is incomplete.", 400);
    }
    const grant = createUploadGrant({
      filename: body.filename,
      contentType: body.contentType,
      byteLength: body.byteLength,
      purpose,
    });
    return Response.json({ grant });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload rejected";
    if (message.includes("limit") || message.includes("must be")) {
      return toErrorResponse(new AppError("invalid-upload", message, 400));
    }
    return toErrorResponse(error);
  }
}
