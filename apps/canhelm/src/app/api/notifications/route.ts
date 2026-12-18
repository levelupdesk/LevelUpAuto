import { sendEmail } from "@/server/email";
import { AppError, toErrorResponse } from "@/server/errors";
import { isRecord, readJson } from "@/server/http";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.to !== "string" || typeof body.subject !== "string" || typeof body.text !== "string") {
      throw new AppError("invalid-body", "Email needs to, subject, and text.", 400);
    }
    if (!body.to.includes("@") || body.to.length > 120) {
      throw new AppError("invalid-email", "Recipient is not usable.", 400);
    }
    const message = await sendEmail({ to: body.to, subject: body.subject.slice(0, 140), text: body.text.slice(0, 4000) });
    return Response.json({ message });
  } catch (error) {
    return toErrorResponse(error);
  }
}
