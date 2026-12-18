export const SCOPE_PRESETS = [
  { id: "ac-charge", label: "AC/DC charging", note: "J1772 control-pilot reference and a DC-bus ramp. Simulator trace, not a probe capture." },
  { id: "dc-charge", label: "DC charging", note: "CCS voltage and current references while a session is negotiated." },
  { id: "hv-component", label: "HV component", note: "Contactor coil and pack-voltage step. Does not close a contactor." },
  { id: "interlock", label: "Interlock loop signal", note: "Loop sense expected high while the connector is seated." },
  { id: "power-on", label: "Power-on control", note: "Wake line and 12 V rail coming up together." },
  { id: "resolver", label: "Resolver sensor", note: "Sine and cosine should stay about 90 degrees apart." },
  { id: "thermal", label: "Thermal management", note: "Slow coolant and valve-command references." },
  { id: "parasitic", label: "Parasitic current draw", note: "Milliamp-scale draw after modules sleep. A clamp meter is required on a real vehicle." },
  { id: "swing", label: "Swing test", note: "Injector and coil current shapes for comparison. Nothing is actuated." },
] as const;

export type ScopePresetId = (typeof SCOPE_PRESETS)[number]["id"];

export function sampleScope(preset: ScopePresetId, channel: 0 | 1 | 2 | 3, timeSec: number): number {
  const t = timeSec;
  if (preset === "ac-charge") {
    const duty = [0.2, 0.5, 0.16, 0.05][channel] ?? 0.2;
    const phase = ((t * 1000) % 1 + 1) % 1;
    if (channel === 0) {
      return phase < duty ? 9 : -12;
    }
    if (channel === 1) {
      return 320 + 40 * Math.sin(2 * Math.PI * 60 * t);
    }
    return phase < duty ? 5 : 0;
  }
  if (preset === "dc-charge") {
    if (channel === 0) return Math.min(400, t * 80);
    if (channel === 1) return t < 1 ? 0 : Math.min(120, (t - 1) * 30);
    if (channel === 2) return t > 0.4 ? 12 : 0;
    return 24;
  }
  if (preset === "hv-component") {
    if (channel === 0) return Math.sin(2 * Math.PI * 8 * t) > 0 ? 12 : 0;
    if (channel === 1) return 350 * (0.5 + 0.5 * Math.tanh((t - 0.5) * 8));
    if (channel === 2) return 0.2 * Math.sin(2 * Math.PI * 2000 * t);
    return 0;
  }
  if (preset === "interlock") {
    const high = channel === 0 || channel === 2;
    return high ? 12 : 0.2;
  }
  if (preset === "power-on") {
    if (channel === 0) return t > 0.05 ? 12 : 0;
    if (channel === 1) return t > 0.08 ? 12.4 : 11.6;
    if (channel === 2) return t > 0.2 ? 5 : 0;
    return t > 0.3 ? 3.3 : 0;
  }
  if (preset === "resolver") {
    const angle = 2 * Math.PI * 400 * t;
    if (channel === 0) return Math.sin(angle);
    if (channel === 1) return Math.cos(angle);
    if (channel === 2) return Math.sin(angle * 10) * 0.25;
    return 0;
  }
  if (preset === "thermal") {
    if (channel === 0) return 25 + 8 * Math.sin(2 * Math.PI * 0.2 * t);
    if (channel === 1) return 30 + 3 * Math.sin(2 * Math.PI * 0.2 * t + 0.4);
    if (channel === 2) return Math.sin(2 * Math.PI * 1 * t) > 0 ? 12 : 0;
    return 9;
  }
  if (preset === "parasitic") {
    const asleep = t > 2;
    const base = asleep ? 0.018 : 1.4;
    const ripple = [0, 0.004, 0.002, 0.001][channel] ?? 0;
    return base + ripple * Math.sin(2 * Math.PI * 2 * t);
  }
  const pulse = ((t * (channel === 0 ? 20 : 40)) % 1 + 1) % 1;
  if (channel === 0) return pulse < 0.08 ? 4 : 0;
  if (channel === 1) return pulse < 0.03 ? 8 : 0.4;
  if (channel === 2) return Math.sin(2 * Math.PI * 50 * t) * 0.5;
  return 0;
}
