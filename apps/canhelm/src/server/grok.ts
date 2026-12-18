import "server-only";
import { DIAGNOSTIC_SYSTEM_PROMPT, buildIsolatedInput, sanitizeModelReport, type ReadOnlyReport } from "@/lib/ai/isolate";
import { offlineDiagnose } from "@/lib/ai/offline";
import { AppError } from "@/server/errors";
import { isRecord } from "@/server/http";

export interface DiagnosticInput {
  vin: string;
  dtcs: string[];
  notes: string;
  pids: string;
  dvi: string;
}

const ENDPOINT = "https://api.x.ai/v1/responses";
const MODEL = "grok-4.7";

export function parseDiagnosticInput(value: unknown): DiagnosticInput {
  if (!isRecord(value)) {
    throw new AppError("invalid-body", "Expected a JSON object.", 400);
  }
  const body = value as Record<string, unknown>;
  return {
    vin: typeof body.vin === "string" ? body.vin.slice(0, 64) : "",
    dtcs: Array.isArray(body.dtcs) ? body.dtcs.filter((item): item is string => typeof item === "string").slice(0, 40) : [],
    notes: typeof body.notes === "string" ? body.notes.slice(0, 4000) : "",
    pids: typeof body.pids === "string" ? body.pids.slice(0, 4000) : "",
    dvi: typeof body.dvi === "string" ? body.dvi.slice(0, 4000) : "",
  };
}

export function extractResponseText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") {
    return record.output_text;
  }
  if (!Array.isArray(record.output)) {
    return "";
  }
  const texts: string[] = [];
  for (const item of record.output) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) {
      continue;
    }
    for (const part of content) {
      if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
        texts.push((part as { text: string }).text);
      }
    }
  }
  return texts.join("\n");
}

export async function diagnose(input: DiagnosticInput, fetchImpl: typeof fetch = fetch): Promise<ReadOnlyReport> {
  const isolation = buildIsolatedInput([
    { label: "vin", value: input.vin },
    { label: "dtcs", value: input.dtcs.join(", ") },
    { label: "pids", value: input.pids },
    { label: "dvi", value: input.dvi },
    { label: "notes", value: input.notes },
  ]);
  const key = process.env.XAI_API_KEY;
  if (!key) {
    return offlineDiagnose(input);
  }
  try {
    const response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        input: [
          { role: "system", content: DIAGNOSTIC_SYSTEM_PROMPT },
          { role: "user", content: isolation.prompt },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const fallback = offlineDiagnose(input);
      fallback.warnings.unshift("Live model unavailable. Showing the offline read-only plan.");
      return fallback;
    }
    const payload: unknown = await response.json();
    return sanitizeModelReport(extractResponseText(payload), isolation, "grok");
  } catch {
    const fallback = offlineDiagnose(input);
    fallback.warnings.unshift("Live model unavailable. Showing the offline read-only plan.");
    return fallback;
  }
}
