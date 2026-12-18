import { readAudit } from "@/server/audit";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ entries: readAudit() });
}
