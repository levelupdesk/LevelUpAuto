"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/shell/SiteHeader";
import type { ReadOnlyReport } from "@/lib/ai/isolate";
import { referenceDelta, referenceStats, type SampleStats } from "@/lib/sampling/reference";
import { sampleScope, SCOPE_PRESETS, type ScopePresetId } from "@/lib/simulator/scope";
import { pingNetwork, samplePids } from "@/lib/simulator/sample";
import { vehicleById, vehicleDtcs, VEHICLES } from "@/lib/simulator/vehicles";
import type { LivePid, ModuleStatus, VehicleProfile } from "@/lib/simulator/types";
import { createWebBluetoothTransport } from "@/lib/transport/web-bluetooth";
import type { BluetoothLike } from "@/lib/transport/vci";
import { createWebSerialTransport, type SerialLike } from "@/lib/transport/web-serial";
import { assertLoopbackBridgeUrl, createLocalBridgeTransport } from "@/lib/transport/local-bridge";
import { interpretVoice, type VoiceResult } from "@/lib/voice/commands";

const LAYOUTS = [
  { id: "live-scope", label: "Live Data + Oscilloscope" },
  { id: "topology-location", label: "Topology + Component Location" },
  { id: "fault-ping", label: "Fault Scan + Ping Network" },
  { id: "topology-dtcs", label: "Topology/List + DTCs" },
] as const;

type LayoutId = (typeof LAYOUTS)[number]["id"];

const STATUS_COLOR: Record<ModuleStatus, string> = {
  online: "#3cbfa0",
  degraded: "#e6a23c",
  fault: "#ff6b6b",
  offline: "#8ea3ae",
};

export function Workbench() {
  const params = useSearchParams();
  const requested = params.get("vehicle");
  const initial = vehicleById(requested ?? "") ?? VEHICLES[0];
  const [vehicleId, setVehicleId] = useState(initial?.id ?? "ice-sedan");
  const vehicle = vehicleById(vehicleId) ?? VEHICLES[0];
  const [layout, setLayout] = useState<LayoutId>("live-scope");
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState(vehicle?.ecus[0]?.id ?? "");
  const [listMode, setListMode] = useState(false);
  const [preset, setPreset] = useState<ScopePresetId>("resolver");
  const [scopeOn, setScopeOn] = useState(true);
  const [pre, setPre] = useState<Record<string, SampleStats> | null>(null);
  const [post, setPost] = useState<Record<string, SampleStats> | null>(null);
  const [report, setReport] = useState<ReadOnlyReport | null>(null);
  const [voiceText, setVoiceText] = useState("");
  const [voiceResult, setVoiceResult] = useState<VoiceResult | null>(null);
  const [linkNote, setLinkNote] = useState("Simulator connected. This is not a physical VCI.");
  const [bridgeUrl, setBridgeUrl] = useState("http://127.0.0.1:27110");
  const [history, setHistory] = useState<Record<string, number[]>>({});

  useEffect(() => {
    if (!vehicle) {
      return;
    }
    const timer = window.setInterval(() => {
      setTick((value) => {
        const nextTick = value + 1;
        const samples = samplePids(vehicle, nextTick);
        setHistory((current) => {
          const next: Record<string, number[]> = { ...current };
          for (const pid of samples) {
            const series = [...(next[pid.id] ?? []), pid.value];
            if (series.length > 80) {
              series.shift();
            }
            next[pid.id] = series;
          }
          return next;
        });
        return nextTick;
      });
    }, 400);
    return () => window.clearInterval(timer);
  }, [vehicle]);

  const pids = useMemo(() => (vehicle ? samplePids(vehicle, tick) : []), [vehicle, tick]);

  if (!vehicle) {
    return null;
  }

  function capture(which: "pre" | "post") {
    const stats: Record<string, SampleStats> = {};
    for (const pid of pids) {
      const series = history[pid.id] ?? [pid.value];
      stats[pid.id] = referenceStats(series);
    }
    if (which === "pre") {
      setPre(stats);
      setPost(null);
    } else {
      setPost(stats);
    }
  }

  async function triage() {
    const response = await fetch("/api/diagnostics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        vin: vehicle?.vin ?? "",
        dtcs: vehicle ? vehicleDtcs(vehicle) : [],
        pids: pids.map((pid) => `${pid.name}=${pid.value}${pid.unit}`).join(", "),
        notes: "",
        dvi: "",
      }),
    });
    const body = (await response.json()) as { report?: ReadOnlyReport };
    if (body.report) {
      setReport(body.report);
    }
  }

  function applyVoice(result: VoiceResult) {
    setVoiceResult(result);
    if (result.kind === "layout") {
      setLayout(result.layout);
    }
    if (result.kind === "navigate") {
      window.location.assign(result.href);
    }
    if (result.kind === "scan") {
      setLayout(result.target === "faults" ? "fault-ping" : "topology-location");
    }
  }

  async function submitVoice(utterance: string) {
    const local = interpretVoice(utterance);
    applyVoice(local);
    await fetch("/api/voice", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ utterance }),
    });
  }

  function startSpeech() {
    const speech = (window as Window & { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!speech) {
      setVoiceResult({ kind: "refused", reason: "speech-recognition-unavailable" });
      return;
    }
    const recognition = new speech();
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? "";
      setVoiceText(text);
      void submitVoice(text);
    };
    recognition.start();
  }

  async function connectBluetooth() {
    try {
      const transport = createWebBluetoothTransport(() => (navigator as Navigator & { bluetooth?: BluetoothLike }).bluetooth);
      await transport.connect();
      setLinkNote("BLE adapter connected.");
    } catch (error) {
      setLinkNote(error instanceof Error ? error.message : "Bluetooth connection failed.");
    }
  }

  async function connectSerial() {
    try {
      const transport = createWebSerialTransport(() => (navigator as Navigator & { serial?: SerialLike }).serial);
      await transport.connect();
      setLinkNote("USB serial adapter connected.");
    } catch (error) {
      setLinkNote(error instanceof Error ? error.message : "Serial connection failed.");
    }
  }

  async function connectBridge() {
    try {
      const url = assertLoopbackBridgeUrl(bridgeUrl);
      const transport = createLocalBridgeTransport(url.toString());
      await transport.connect();
      setLinkNote("Local bridge answered. Security-gateway unlock stays unavailable.");
    } catch (error) {
      setLinkNote(error instanceof Error ? error.message : "Bridge connection failed.");
    }
  }

  const left = layout === "live-scope" ? "live" : layout === "fault-ping" ? "dtc" : "topology";
  const right = layout === "live-scope" ? "scope" : layout === "topology-location" ? "location" : layout === "fault-ping" ? "ping" : "dtc";

  return (
    <div className="flex h-dvh min-h-[720px] flex-col">
      <SiteHeader />
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <label className="text-sm text-muted">
          Vehicle
          <select
            className="field ml-2 w-auto"
            value={vehicle.id}
            onChange={(event) => {
              const next = vehicleById(event.target.value);
              setVehicleId(event.target.value);
              setSelected(next?.ecus[0]?.id ?? "");
              setHistory({});
              setTick(0);
              setPre(null);
              setPost(null);
              setReport(null);
            }}
          >
            {VEHICLES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {LAYOUTS.map((item) => (
            <button key={item.id} type="button" className={`btn ${layout === item.id ? "btn-amber" : ""}`} onClick={() => setLayout(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 min-[1100px]:grid-cols-2">
        <section className="panel flex min-h-0 flex-col">
          {left === "live" ? (
            <LivePane pids={pids} history={history} pre={pre} post={post} onPre={() => capture("pre")} onPost={() => capture("post")} onScope={() => setLayout("live-scope")} />
          ) : left === "dtc" ? (
            <DtcPane vehicle={vehicle} report={report} onTriage={() => void triage()} />
          ) : (
            <TopologyPane vehicle={vehicle} selected={selected} listMode={listMode} onSelect={setSelected} onToggleList={() => setListMode((value) => !value)} />
          )}
        </section>
        <section className="panel flex min-h-0 flex-col">
          {right === "scope" ? (
            <ScopePane preset={preset} running={scopeOn} onPreset={setPreset} onToggle={() => setScopeOn((value) => !value)} />
          ) : right === "location" ? (
            <LocationPane vehicle={vehicle} selected={selected} />
          ) : right === "ping" ? (
            <PingPane vehicle={vehicle} tick={tick} />
          ) : (
            <DtcPane vehicle={vehicle} report={report} onTriage={() => void triage()} />
          )}
        </section>
      </div>
      <footer className="grid gap-2 border-t border-line px-4 py-3 md:grid-cols-[1.4fr_1fr]">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitVoice(voiceText);
          }}
        >
          <span className="kicker">CanHelm Voice</span>
          <input className="field max-w-md" value={voiceText} onChange={(event) => setVoiceText(event.target.value)} placeholder="show topology, query rpm, scan network" aria-label="Voice command" />
          <button className="btn" type="submit">
            Run command
          </button>
          <button className="btn" type="button" onClick={startSpeech}>
            Listen
          </button>
          {voiceResult ? <span className="text-sm text-muted">{voiceMessage(voiceResult)}</span> : null}
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" type="button" onClick={() => void connectBluetooth()}>
            Web Bluetooth
          </button>
          <button className="btn" type="button" onClick={() => void connectSerial()}>
            Web Serial
          </button>
          <input className="field max-w-[220px]" value={bridgeUrl} onChange={(event) => setBridgeUrl(event.target.value)} aria-label="Local bridge URL" />
          <button className="btn" type="button" onClick={() => void connectBridge()}>
            Bridge
          </button>
          <p className="text-xs text-muted">{linkNote}</p>
        </div>
      </footer>
    </div>
  );
}

function voiceMessage(result: VoiceResult): string {
  if (result.kind === "refused") {
    return result.reason === "voice-cannot-authorize-writes" ? "Voice cannot authorize a write." : result.reason;
  }
  if (result.kind === "query") {
    return `Query ${result.pid}. Read-only.`;
  }
  if (result.kind === "scan") {
    return "Read-only network scan.";
  }
  return result.kind === "navigate" ? result.label : "Layout updated.";
}

function LivePane({
  pids,
  history,
  pre,
  post,
  onPre,
  onPost,
  onScope,
}: {
  pids: LivePid[];
  history: Record<string, number[]>;
  pre: Record<string, SampleStats> | null;
  post: Record<string, SampleStats> | null;
  onPre: () => void;
  onPost: () => void;
  onScope: () => void;
}) {
  const groups = [...new Set(pids.map((pid) => pid.group))];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="font-semibold">Live data</h2>
        <button className="btn" type="button" onClick={onPre}>
          Capture pre-repair
        </button>
        <button className="btn" type="button" onClick={onPost}>
          Capture post-repair
        </button>
        <button className="btn" type="button" onClick={onScope}>
          Launch oscilloscope
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {groups.map((group) => (
          <section key={group} className="mb-4">
            <h3 className="kicker">{group}</h3>
            <div className="mt-2 grid gap-2">
              {pids
                .filter((pid) => pid.group === group)
                .map((pid) => {
                  const before = pre?.[pid.id];
                  const after = post?.[pid.id];
                  const delta = before && after ? referenceDelta(before, after) : null;
                  return (
                    <div key={pid.id} className="grid grid-cols-[1.2fr_0.8fr_1fr] items-center gap-3 rounded-lg bg-panel-2 px-3 py-2">
                      <div>
                        <div className="text-sm">{pid.name}</div>
                        <div className="font-mono text-lg">
                          {pid.value} <span className="text-xs text-muted">{pid.unit}</span>
                        </div>
                      </div>
                      <Sparkline values={history[pid.id] ?? [pid.value]} />
                      <div className="font-mono text-xs text-muted">
                        {before ? `pre ${before.min.toFixed(2)} / ${before.average.toFixed(2)} / ${before.max.toFixed(2)}` : "no reference"}
                        {delta ? <div className="text-amber">Δ avg {delta.average.toFixed(2)}</div> : null}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(values.length - 1, 1)) * 100;
      const y = 28 - ((value - min) / span) * 24;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 100 32" className="h-8 w-full" aria-hidden="true">
      <polyline fill="none" stroke="#3cbfa0" strokeWidth="1.6" points={points} />
    </svg>
  );
}

function ScopePane({
  preset,
  running,
  onPreset,
  onToggle,
}: {
  preset: ScopePresetId;
  running: boolean;
  onPreset: (preset: ScopePresetId) => void;
  onToggle: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const note = SCOPE_PRESETS.find((item) => item.id === preset)?.note ?? "";
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    let frame = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#0c1014";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "#314049";
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
      const colors = ["#e6a23c", "#3cbfa0", "#8eb7ff", "#ff6b6b"];
      const elapsed = running ? (now - start) / 1000 : 0;
      const columns = Math.max(2, Math.floor(width / 2));
      const series: number[][] = [[], [], [], []];
      for (let index = 0; index < columns; index += 1) {
        const time = elapsed + index / 200;
        for (let channel = 0; channel < 4; channel += 1) {
          series[channel]?.push(sampleScope(preset, channel as 0 | 1 | 2 | 3, time));
        }
      }
      const lane = height / 4;
      series.forEach((values, channel) => {
        const min = Math.min(...values);
        const max = Math.max(...values);
        const span = max - min || 1;
        ctx.beginPath();
        ctx.strokeStyle = colors[channel] ?? "#e6a23c";
        ctx.lineWidth = 1.6;
        values.forEach((value, index) => {
          const x = (index / Math.max(values.length - 1, 1)) * width;
          const y = lane * channel + lane * 0.85 - ((value - min) / span) * lane * 0.65;
          if (index === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        });
        ctx.stroke();
      });
      if (running) {
        frame = requestAnimationFrame(draw);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [preset, running]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="font-semibold">4-channel oscilloscope</h2>
        <button className="btn" type="button" onClick={onToggle}>
          {running ? "Freeze" : "Run"}
        </button>
        <select className="field w-auto" value={preset} onChange={(event) => onPreset(event.target.value as ScopePresetId)} aria-label="Scope preset">
          {SCOPE_PRESETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </header>
      <canvas ref={canvasRef} className="min-h-0 w-full flex-1" />
      <p className="border-t border-line px-4 py-2 text-xs text-muted">{note}</p>
    </div>
  );
}

function TopologyPane({
  vehicle,
  selected,
  listMode,
  onSelect,
  onToggleList,
}: {
  vehicle: VehicleProfile;
  selected: string;
  listMode: boolean;
  onSelect: (id: string) => void;
  onToggleList: () => void;
}) {
  const buses = vehicle.buses;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="font-semibold">ECU topology</h2>
        <button className="btn" type="button" onClick={onToggleList}>
          {listMode ? "Graph" : "List"}
        </button>
      </header>
      {listMode ? (
        <ul className="min-h-0 flex-1 overflow-auto p-3">
          {vehicle.ecus.map((ecu) => (
            <li key={ecu.id}>
              <button type="button" className="flex w-full items-center justify-between py-2 text-left" onClick={() => onSelect(ecu.id)}>
                <span>
                  {ecu.name} <span className="text-muted">{ecu.address}</span>
                </span>
                <span style={{ color: STATUS_COLOR[ecu.status] }}>{ecu.status}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <svg viewBox="0 0 100 100" className="min-h-0 w-full flex-1 p-3">
          {buses.map((bus) => {
            const y = busRow(bus.id);
            return (
              <g key={bus.id}>
                <line x1="6" y1={y} x2="94" y2={y} stroke="#314049" strokeWidth="0.6" />
                <text x="6" y={y - 3} fill="#8ea3ae" fontSize="3">
                  {bus.label} · {bus.loadPercent}% load · {bus.errorFramesPerSec}/s errors
                </text>
              </g>
            );
          })}
          {vehicle.ecus.map((ecu) => (
            <g key={ecu.id} onClick={() => onSelect(ecu.id)} style={{ cursor: "pointer" }}>
              <rect x={ecu.graph.x} y={ecu.graph.y - 6} width="16" height="10" rx="1.5" fill={selected === ecu.id ? "#1d272f" : "#151c22"} stroke={STATUS_COLOR[ecu.status]} strokeWidth={selected === ecu.id ? 0.8 : 0.4} />
              <text x={ecu.graph.x + 1.2} y={ecu.graph.y} fill="#e7eef2" fontSize="2.4">
                {ecu.name.split(" ")[0]}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

function busRow(bus: string): number {
  if (bus === "hs-can" || bus === "j1939" || bus === "can-fd") return 30;
  if (bus === "ms-can" || bus === "j1708" || bus === "doip") return 62;
  return 86;
}

function LocationPane({ vehicle, selected }: { vehicle: VehicleProfile; selected: string }) {
  const ecu = vehicle.ecus.find((item) => item.id === selected) ?? vehicle.ecus[0];
  if (!ecu) {
    return null;
  }
  return (
    <div className="grid min-h-0 flex-1 gap-3 p-4 md:grid-cols-[180px_1fr]">
      <svg viewBox="0 0 100 130" className="h-64 w-full text-line">
        <rect x="24" y="8" width="52" height="112" rx="18" fill="none" stroke="currentColor" strokeWidth="2" />
        <rect x="32" y="30" width="36" height="34" rx="4" fill="none" stroke="currentColor" strokeWidth="1" />
        {vehicle.ecus.map((node) => (
          <circle key={node.id} cx={node.location.x} cy={node.location.y} r={node.id === ecu.id ? 3.4 : 2} fill={STATUS_COLOR[node.status]} />
        ))}
      </svg>
      <div>
        <p className="kicker">Component location</p>
        <h2 className="mt-2 text-2xl font-semibold">{ecu.name}</h2>
        <p className="mt-2 text-sm text-muted">{ecu.location.zone}</p>
        <p className="mt-1 text-sm">{ecu.location.detail}</p>
        <p className="mt-3 font-mono text-sm text-amber">
          {ecu.bus} · {ecu.address} · {ecu.dtcs.length} DTC
        </p>
      </div>
    </div>
  );
}

function PingPane({ vehicle, tick }: { vehicle: VehicleProfile; tick: number }) {
  const rows = pingNetwork(vehicle, tick);
  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <h2 className="font-semibold">Ping network</h2>
      <p className="mt-1 text-sm text-muted">Read-only round trip and bus health. Nothing is written.</p>
      <table className="mt-3 w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1">Module</th>
            <th>RTT</th>
            <th>Bus load</th>
            <th>Errors/s</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const ecu = vehicle.ecus.find((item) => item.id === row.ecuId);
            return (
              <tr key={row.ecuId} className="border-t border-line">
                <td className="py-2">{ecu?.name}</td>
                <td className="font-mono">{row.ok ? `${row.rttMs} ms` : "timeout"}</td>
                <td className="font-mono">{row.busLoadPercent}%</td>
                <td className="font-mono">{row.errorFramesPerSec}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DtcPane({ vehicle, report, onTriage }: { vehicle: VehicleProfile; report: ReadOnlyReport | null; onTriage: () => void }) {
  const rows = vehicle.ecus.flatMap((ecu) => ecu.dtcs.map((code) => ({ code, ecu })));
  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Fault scan</h2>
        <button className="btn" type="button" onClick={onTriage}>
          AI triage
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">Guidance stays read-only. AI output cannot clear codes or start a test.</p>
      <ul className="mt-3 space-y-2">
        {rows.map((row) => (
          <li key={`${row.ecu.id}-${row.code}`} className="rounded-lg bg-panel-2 px-3 py-2">
            <span className="font-mono text-fault">{row.code}</span>
            <span className="ml-2 text-sm text-muted">{row.ecu.name}</span>
          </li>
        ))}
      </ul>
      {report ? (
        <article className="mt-4 rounded-lg border border-line p-3">
          <p className="text-sm">{report.summary}</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-muted">
            {report.likelyCauses.map((cause) => (
              <li key={cause.title}>
                {cause.title} ({cause.confidence}): {cause.rationale}
              </li>
            ))}
          </ul>
          {report.warnings.map((warning) => (
            <p key={warning} className="mt-2 text-xs text-amber">
              {warning}
            </p>
          ))}
        </article>
      ) : null}
    </div>
  );
}

interface SpeechRecognitionLike {
  start(): void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
}
