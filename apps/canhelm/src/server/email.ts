import "server-only";

export interface OutboundEmail {
  id: string;
  to: string;
  subject: string;
  text: string;
  mode: "dry-run";
}

const outbox: OutboundEmail[] = [];
let counter = 0;

export async function sendEmail(input: { to: string; subject: string; text: string }): Promise<OutboundEmail> {
  counter += 1;
  const message: OutboundEmail = {
    id: `mail-${counter}`,
    to: input.to,
    subject: input.subject,
    text: input.text,
    mode: "dry-run",
  };
  outbox.push(message);
  return message;
}

export function readOutbox(): OutboundEmail[] {
  return [...outbox];
}

export function resetEmailForTests(): void {
  outbox.length = 0;
  counter = 0;
}
