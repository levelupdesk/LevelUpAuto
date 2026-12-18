import { toHex } from "@/lib/bytes";
import { IsoTpReassembler } from "@/lib/protocols/isotp";
import { obdPayloadIsWrite } from "@/lib/protocols/obdii";
import { udsRequestIsWrite } from "@/lib/protocols/uds";

export interface ByteLink {
  transact(payload: Uint8Array): Promise<Uint8Array>;
}

export function elmInitCommands(): string[] {
  return ["ATZ", "ATE0", "ATL0", "ATS0", "ATH1", "ATSP6"];
}

export function chunkUtf8(text: string, size = 20): Uint8Array[] {
  if (size < 1) {
    throw new Error("Chunk size must be positive");
  }
  const encoded = new TextEncoder().encode(text);
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < encoded.length; offset += size) {
    chunks.push(encoded.slice(offset, offset + size));
  }
  return chunks;
}

export function commandText(command: string): string {
  return command.endsWith("\r") ? command : `${command}\r`;
}

export interface ElmParse {
  payload: Uint8Array;
  header?: number;
}

export function parseElmResponse(text: string): ElmParse | { error: string } {
  const lines = text
    .split(/\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== ">" && line !== "OK" && !/^ELM/i.test(line) && !/^SEARCHING/i.test(line));
  if (lines.length === 0) {
    return { error: "Empty ELM response" };
  }
  const joined = lines.join(" ");
  if (/NO DATA|UNABLE TO CONNECT|CAN ERROR|BUFFER FULL|STOPPED|\?/i.test(joined)) {
    return { error: joined };
  }
  const framed: Uint8Array[] = [];
  const bare: number[] = [];
  let header: number | undefined;
  let sawHeader = false;
  for (const line of lines) {
    const tokens = line.split(/\s+/);
    const values: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9A-Fa-f]{2,3}$/.test(token)) {
        return { error: `Unexpected ELM token ${token}` };
      }
      values.push(Number.parseInt(token, 16));
    }
    if (values.length === 0) {
      continue;
    }
    if (tokens[0] && tokens[0].length === 3) {
      sawHeader = true;
      header = values[0];
      framed.push(Uint8Array.from(values.slice(1)));
    } else {
      bare.push(...values);
    }
  }
  if (!sawHeader) {
    return { payload: Uint8Array.from(bare) };
  }
  const reassembler = new IsoTpReassembler();
  let payload: Uint8Array | null = null;
  for (const frame of framed) {
    payload = reassembler.push(frame);
  }
  if (!payload) {
    return { error: "Incomplete ELM ISO-TP response" };
  }
  return { payload, header };
}

export function payloadIsControlled(payload: Uint8Array): boolean {
  if (payload.length === 0) {
    return true;
  }
  const sid = payload[0] ?? 0;
  if (sid >= 0x01 && sid <= 0x0a) {
    return obdPayloadIsWrite(payload);
  }
  if (sid >= 0x10 && sid <= 0x3e) {
    return udsRequestIsWrite(payload);
  }
  return true;
}

export async function elmExchange(
  link: ByteLink,
  payload: Uint8Array,
  options: { allowControlled: boolean },
): Promise<Uint8Array> {
  if (!options.allowControlled && payloadIsControlled(payload)) {
    throw new Error("Refusing a write-class frame without a safety permit.");
  }
  const command = commandText(toHex(payload));
  const raw = await link.transact(new TextEncoder().encode(command));
  const text = new TextDecoder().decode(raw);
  const parsed = parseElmResponse(text);
  if ("error" in parsed) {
    throw new Error(parsed.error);
  }
  return parsed.payload;
}

export async function initializeElm(link: ByteLink): Promise<void> {
  for (const command of elmInitCommands()) {
    const raw = await link.transact(new TextEncoder().encode(commandText(command)));
    const text = new TextDecoder().decode(raw);
    if (command === "ATZ") {
      if (!/ELM|STN|OK/i.test(text)) {
        throw new Error("Adapter did not answer the reset banner.");
      }
      continue;
    }
    if (!/\bOK\b/i.test(text)) {
      throw new Error(`${command} was not acknowledged.`);
    }
  }
}
