import { saveRawUpload } from "@/server/uploads";
import { toErrorResponse } from "@/server/errors";
import { AppError } from "@/server/errors";

export async function PUT(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      throw new AppError("json-not-allowed", "Direct uploads are raw bytes, not JSON.", 415);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > 20 * 1024 * 1024) {
      throw new AppError("payload-too-large", "Direct upload exceeds 20 MB.", 413);
    }
    const saved = saveRawUpload(token, bytes, contentType);
    return Response.json(saved);
  } catch (error) {
    return toErrorResponse(error);
  }
}
