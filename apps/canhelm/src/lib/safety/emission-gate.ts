import type { DigestFrame } from "@/lib/safety/permit";
import { frameDigest } from "@/lib/safety/permit";

export type EmissionVerifier = (permit: string, frames: readonly DigestFrame[]) => Promise<boolean>;

let verifier: EmissionVerifier = async () => false;

export function registerEmissionVerifier(next: EmissionVerifier): void {
  verifier = next;
}

export function resetEmissionVerifierForTests(): void {
  verifier = async () => false;
}

export async function emissionAllowed(permit: string | null, frames: readonly DigestFrame[]): Promise<boolean> {
  if (!permit) {
    return false;
  }
  const digest = await frameDigest(frames);
  if (!digest) {
    return false;
  }
  return verifier(permit, frames);
}
