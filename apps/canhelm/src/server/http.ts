import "server-only";
import { assertJsonSize } from "@/lib/uploads/policy";
import { AppError } from "@/server/errors";

export async function readJson(request: Request, limit = 256_000): Promise<unknown> {
  const header = request.headers.get("content-length");
  if (header) {
    const declared = Number(header);
    if (Number.isFinite(declared)) {
      try {
        assertJsonSize(declared, limit);
      } catch (error) {
        throw new AppError("payload-too-large", error instanceof Error ? error.message : "Payload too large", 413);
      }
    }
  }
  const text = await request.text();
  try {
    assertJsonSize(text.length, limit);
  } catch (error) {
    throw new AppError("payload-too-large", error instanceof Error ? error.message : "Payload too large", 413);
  }
  if (!text) {
    return {};
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("invalid-json", "Body must be JSON.", 400);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
