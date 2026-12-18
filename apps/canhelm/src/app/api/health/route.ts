import { healthReport } from "@/server/health";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(healthReport());
}
