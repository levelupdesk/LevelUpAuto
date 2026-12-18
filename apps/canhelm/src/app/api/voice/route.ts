import { interpretVoice } from "@/lib/voice/commands";
import { track } from "@/server/analytics";
import { toErrorResponse } from "@/server/errors";
import { AppError } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.utterance !== "string") {
      throw new AppError("invalid-body", "Utterance is required.", 400);
    }
    const result = interpretVoice(body.utterance);
    track("voice.command", { kind: result.kind });
    return Response.json({ result, executedWrites: [] });
  } catch (error) {
    return toErrorResponse(error);
  }
}
