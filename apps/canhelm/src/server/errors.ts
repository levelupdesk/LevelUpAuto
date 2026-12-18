import "server-only";

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function toErrorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "unknown";
  console.error(JSON.stringify({ level: "error", code: "unhandled", message: redact(message) }));
  return Response.json({ error: { code: "internal", message: "Internal error" } }, { status: 500 });
}

export function redact(value: string): string {
  return value.replace(/sk_(?:live|test)_[A-Za-z0-9]+/g, "[redacted]").replace(/xai-[A-Za-z0-9_-]+/g, "[redacted]");
}
