import { readAudit } from "@/server/audit";
import { toErrorResponse } from "@/server/errors";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json({ entries: readAudit() });
  } catch (error) {
    return toErrorResponse(error);
  }
}
