import { SERVICE_TASKS } from "@/lib/services/catalog";

export function GET() {
  return Response.json({
    count: SERVICE_TASKS.length,
    tasks: SERVICE_TASKS.map((task) => ({
      id: task.id,
      name: task.name,
      category: task.category,
      vehicles: task.vehicles,
      summary: task.summary,
      risk: task.risk,
      requiresHvIsolated: task.requiresHvIsolated,
      protocol: task.protocol,
      defaultMode: "dry-run",
    })),
  });
}
