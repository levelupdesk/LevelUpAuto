import { buildIsolatedInput, type ReadOnlyReport } from "@/lib/ai/isolate";

interface KnownFault {
  match: RegExp;
  title: string;
  confidence: "low" | "medium" | "high";
  rationale: string;
  tests: { title: string; setup: string; expected: string }[];
}

const KNOWN: KnownFault[] = [
  {
    match: /P0300|P030[1-8]/i,
    title: "Combustion misfire",
    confidence: "medium",
    rationale: "A misfire code points at spark, fuel delivery, compression, or a mechanical fault on the cited cylinder. The code alone does not identify which one.",
    tests: [
      { title: "Relative compression and coil current", setup: "Capture coil primary and injector current with a scope or current probe while cranking or at idle.", expected: "Cylinders should show similar compression humps and consistent injector opening." },
      { title: "Fuel trim context", setup: "Record short and long term fuel trims at idle and a steady cruise.", expected: "A single-cylinder misfire with normal trims is less consistent with a global lean condition." },
    ],
  },
  {
    match: /P0420|P0430/i,
    title: "Catalyst efficiency",
    confidence: "medium",
    rationale: "Efficiency codes compare upstream and downstream oxygen sensor switching. Exhaust leaks, sensor response, and true catalyst condition can all produce them.",
    tests: [
      { title: "Sensor waveform compare", setup: "Graph upstream and downstream oxygen sensors at steady hot idle.", expected: "Upstream should switch. Downstream should be slower and lower in amplitude on a working catalyst." },
    ],
  },
  {
    match: /P0171|P0174/i,
    title: "Lean fuel trim",
    confidence: "medium",
    rationale: "Positive fuel trim means the controller is adding fuel. Unmetered air, low fuel pressure, or a biased sensor are typical measurement targets.",
    tests: [
      { title: "Trim and MAF snapshot", setup: "Record trims, MAF, and manifold pressure at idle.", expected: "Idle MAF and manifold pressure should agree with the engine's known range." },
    ],
  },
  {
    match: /P0AA6|P0AA1|P1A0E/i,
    title: "High-voltage isolation",
    confidence: "high",
    rationale: "Isolation faults mean the high-voltage system may not be safe to touch. CanHelm will not command contactors or insulation tests from this advisory.",
    tests: [
      { title: "Stop and follow the EV disable procedure", setup: "Use the vehicle service procedure and rated gloves before any orange-cable measurement.", expected: "Isolation resistance is measured only with the procedure's approved tool after the system is made safe." },
    ],
  },
  {
    match: /SPN\s*100|oil pressure/i,
    title: "Engine oil pressure",
    confidence: "medium",
    rationale: "An oil-pressure SPN can be a sender fault or real pressure loss. Do not keep a heavy-duty engine loaded while this is unverified.",
    tests: [
      { title: "Mechanical gauge compare", setup: "Compare the dash or data PID with a mechanical gauge at idle.", expected: "The two readings should be in the same range for the oil temperature." },
    ],
  },
  {
    match: /U0100|U0140|no communication/i,
    title: "Network communication",
    confidence: "medium",
    rationale: "Lost-communication codes are often power, ground, termination, or a module that is offline. A single code does not justify replacing the named module.",
    tests: [
      { title: "Bus health and ping", setup: "Ping the module and note error frames on its bus.", expected: "A powered module with correct termination should answer. Both CAN lines should sit near their recessive bias." },
    ],
  },
];

export function offlineDiagnose(input: { vin: string; dtcs: readonly string[]; notes: string; pids: string; dvi?: string }): ReadOnlyReport {
  const isolation = buildIsolatedInput([
    { label: "vin", value: input.vin },
    { label: "dtcs", value: input.dtcs.join(", ") },
    { label: "pids", value: input.pids },
    { label: "dvi", value: input.dvi ?? "" },
    { label: "notes", value: input.notes },
  ]);
  const haystack = input.dtcs.join(" ");
  const matched = KNOWN.filter((item) => item.match.test(haystack) || item.match.test(input.notes));
  const likelyCauses = (matched.length > 0 ? matched : [genericCause(input.dtcs)]).map((item) => ({
    title: item.title,
    confidence: item.confidence,
    rationale: item.rationale,
  }));
  const tests = (matched.length > 0 ? matched : [genericCause(input.dtcs)]).flatMap((item) => item.tests);
  const warnings = [
    "Offline advisory. No live model was used.",
    "This report cannot clear codes, run active tests, or authorize a write.",
    ...isolation.rejectedDirectives.map((item) => `Ignored untrusted directive (${item}).`),
  ];
  return {
    summary:
      input.dtcs.length === 0
        ? "No DTC text was supplied. Compare live data with a known-good reference sample before condemning a part."
        : `Read-only triage for ${input.dtcs.join(", ")}. Confirm with measurements before repair.`,
    likelyCauses,
    tests,
    warnings,
    rejectedDirectives: isolation.rejectedDirectives,
    executedWrites: [],
    source: "offline",
  };
}

function genericCause(dtcs: readonly string[]): KnownFault {
  return {
    match: /$^/,
    title: dtcs[0] ? `Stored fault ${dtcs[0]}` : "No stored fault text",
    confidence: "low",
    rationale: "The code identifies a circuit or system, not a failed part. Check powers, grounds, and related data before replacement.",
    tests: [
      {
        title: "Power, ground, and related PID",
        setup: "Backprobe the named circuit with the connector connected and record the related live data.",
        expected: "Supply and ground should match the service schematic. The PID should respond to a gentle operating change.",
      },
    ],
  };
}
