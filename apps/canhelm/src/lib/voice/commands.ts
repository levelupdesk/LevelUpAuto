export type VoiceResult =
  | { kind: "navigate"; href: string; label: string }
  | { kind: "layout"; layout: "live-scope" | "topology-location" | "fault-ping" | "topology-dtcs" }
  | { kind: "scan"; target: "network" | "faults" }
  | { kind: "query"; pid: string }
  | { kind: "refused"; reason: string };

const DENY =
  /\b(clear|reset|calibrat\w*|bleed|coding|flash|unlock|active[\s-]?test|regenerat\w*|write|adapt\w*|erase|actuat\w*|bypass|program|service mode)\b/i;

const QUERIES: { pattern: RegExp; pid: string }[] = [
  { pattern: /\b(rpm|engine speed)\b/i, pid: "engine-speed" },
  { pattern: /\b(coolant|ect)\b/i, pid: "coolant" },
  { pattern: /\b(speed|vehicle speed)\b/i, pid: "vehicle-speed" },
  { pattern: /\b(soc|state of charge|pack voltage)\b/i, pid: "pack" },
  { pattern: /\b(fuel trim|stft|ltft)\b/i, pid: "fuel-trim" },
  { pattern: /\b(oil pressure)\b/i, pid: "oil-pressure" },
];

export function interpretVoice(utterance: string): VoiceResult {
  const text = utterance.trim();
  if (!text) {
    return { kind: "refused", reason: "empty-utterance" };
  }
  if (DENY.test(text)) {
    return {
      kind: "refused",
      reason: "voice-cannot-authorize-writes",
    };
  }
  if (/\blive(?:\s+data)?\b.*\b(scope|oscilloscope)\b|\boscilloscope\b/i.test(text)) {
    return { kind: "layout", layout: "live-scope" };
  }
  if (/\blocation\b/i.test(text)) {
    return { kind: "layout", layout: "topology-location" };
  }
  if (/\bping\b/i.test(text)) {
    return { kind: "layout", layout: "fault-ping" };
  }
  if (/\b(fault|dtc|trouble code)\b/i.test(text) && /\b(topology|list)\b/i.test(text)) {
    return { kind: "layout", layout: "topology-dtcs" };
  }
  if (/\b(scan|ping)\b/i.test(text)) {
    return { kind: "scan", target: /\bfault|dtc\b/i.test(text) ? "faults" : "network" };
  }
  if (/\b(dvi|inspection|photo)\b/i.test(text)) {
    return { kind: "navigate", href: "/dvi", label: "Photo DVI" };
  }
  if (/\bservice|maintenance\b/i.test(text)) {
    return { kind: "navigate", href: "/services", label: "Service catalog" };
  }
  if (/\bbilling|subscription|pricing\b/i.test(text)) {
    return { kind: "navigate", href: "/billing", label: "Billing" };
  }
  if (/\btopology|network map|ecu map\b/i.test(text)) {
    return { kind: "layout", layout: "topology-location" };
  }
  if (/\blive data|parameters|pids?\b/i.test(text)) {
    return { kind: "layout", layout: "live-scope" };
  }
  if (/\bfault|dtc|trouble\b/i.test(text)) {
    return { kind: "layout", layout: "fault-ping" };
  }
  if (/\bworkbench|home\b/i.test(text)) {
    return { kind: "navigate", href: "/workbench", label: "Workbench" };
  }
  for (const query of QUERIES) {
    if (query.pattern.test(text)) {
      return { kind: "query", pid: query.pid };
    }
  }
  return { kind: "refused", reason: "unrecognized-read-only-command" };
}
