import { track } from "@/server/analytics";
import { AppError, toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.name !== "string" || !/^[a-z0-9.-]{2,40}$/.test(body.name)) {
      throw new AppError("invalid-event", "Event name is invalid.", 400);
    }
    const props: Record<string, string | number | boolean> = {};
    if (isRecord(body.props)) {
      for (const [key, value] of Object.entries(body.props)) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          props[key.slice(0, 40)] = typeof value === "string" ? value.slice(0, 80) : value;
        }
      }
    }
    return Response.json({ event: track(body.name, props) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
