import "server-only";
import { AppError } from "@/server/errors";

export interface OutboundEmail {
  id: string;
  to: string;
  subject: string;
  text: string;
  mode: "webhook";
}

export type EmailStatus = "unconfigured" | "webhook" | "invalid";

const MAX_OUTBOX = 200;
const outbox: OutboundEmail[] = [];
let counter = 0;

export function emailStatus(): EmailStatus {
  try {
    return readWebhookUrl() ? "webhook" : "unconfigured";
  } catch {
    return "invalid";
  }
}

export async function sendEmail(
  input: { to: string; subject: string; text: string },
  fetchImpl: typeof fetch = fetch,
): Promise<OutboundEmail> {
  const endpoint = readWebhookUrl();
  if (!endpoint) {
    throw new AppError(
      "email-unconfigured",
      "CANHELM_MAIL_WEBHOOK is unset. Notifications stay disabled until a mail webhook is configured.",
      503,
    );
  }
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ to: input.to, subject: input.subject, text: input.text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new AppError("email-rejected", "Mail webhook rejected the message.", 502);
  }
  counter += 1;
  const message: OutboundEmail = {
    id: `mail-${counter}`,
    to: input.to,
    subject: input.subject,
    text: input.text,
    mode: "webhook",
  };
  outbox.push(message);
  if (outbox.length > MAX_OUTBOX) {
    outbox.shift();
  }
  return message;
}

export function readOutbox(): OutboundEmail[] {
  return [...outbox];
}

export function resetEmailForTests(): void {
  outbox.length = 0;
  counter = 0;
}

function readWebhookUrl(): URL | null {
  const raw = process.env.CANHELM_MAIL_WEBHOOK?.trim();
  if (!raw) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AppError("email-unconfigured", "CANHELM_MAIL_WEBHOOK is not a valid URL.", 503);
  }
  const localHttp = parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  if (parsed.protocol !== "https:" && !localHttp) {
    throw new AppError("email-unconfigured", "CANHELM_MAIL_WEBHOOK must be an HTTPS URL.", 503);
  }
  return parsed;
}
