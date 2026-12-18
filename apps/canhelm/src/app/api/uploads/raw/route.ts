import { RAW_ROUTE_LIMIT } from "@/lib/uploads/policy";
import { AppError, toErrorResponse } from "@/server/errors";
import { rateLimitResponse } from "@/server/rate-limit";
import { consumeUploadJti, declaredContentLength, readLimitedBody, saveVerifiedUpload, verifyUploadToken } from "@/server/uploads";

export async function PUT(request: Request) {
  const limited = rateLimitResponse(request, "uploads", 30);
  if (limited) {
    return limited;
  }
  try {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      throw new AppError("json-not-allowed", "Direct uploads are raw bytes, not JSON.", 415);
    }
    const grant = verifyUploadToken(token);
    const contentLength = declaredContentLength(request);
    if (contentLength > grant.byteLength || contentLength > RAW_ROUTE_LIMIT) {
      throw new AppError("payload-too-large", "Content-Length exceeds the upload grant.", 413);
    }
    consumeUploadJti(grant.jti, grant.exp);
    const bytes = await readLimitedBody(request, contentLength);
    if (bytes.byteLength !== contentLength) {
      throw new AppError("size-mismatch", "Body size does not match Content-Length.", 400);
    }
    return Response.json(saveVerifiedUpload(grant, bytes, contentType));
  } catch (error) {
    return toErrorResponse(error);
  }
}
