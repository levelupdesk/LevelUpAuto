import { getJob } from "@/server/jobs";
import { toErrorResponse } from "@/server/errors";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = getJob(id);
    if (!job) {
      return Response.json({ error: { code: "not-found", message: "Job not found." } }, { status: 404 });
    }
    return Response.json({ job });
  } catch (error) {
    return toErrorResponse(error);
  }
}
