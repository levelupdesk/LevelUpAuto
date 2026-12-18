import "server-only";
import { randomBytes } from "node:crypto";
import { AppError } from "@/server/errors";

let ephemeral: string | null = null;

export function permitSecret(): string {
  const configured = process.env.CANHELM_PERMIT_SECRET;
  if (typeof configured === "string" && configured.length > 0) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new AppError("secret-unavailable", "CANHELM_PERMIT_SECRET is required in production.", 503);
  }
  if (!ephemeral) {
    ephemeral = randomBytes(32).toString("hex");
  }
  return ephemeral;
}

export function resetEphemeralSecretForTests(): void {
  ephemeral = null;
}
