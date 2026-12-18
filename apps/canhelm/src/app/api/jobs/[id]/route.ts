import { getJob } from "@/server/jobs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const job = getJob(id);
  if (!job) {
    return Response.json({ error: { code: "not-found", message: "Job not found." } }, { status: 404 });
  }
  return Response.json({ job });
}
