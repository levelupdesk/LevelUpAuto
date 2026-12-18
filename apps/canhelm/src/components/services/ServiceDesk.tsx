"use client";

import { useMemo, useState } from "react";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { bytesFrom } from "@/lib/bytes";
import { confirmationPhrase, SAFE_12V, SAFE_24V, writeBlockers, type DiagnosticFrame, type VehicleState } from "@/lib/safety/gate";
import { emitAuthorized } from "@/lib/safety/emit";
import { SERVICE_TASKS, type ServiceTask } from "@/lib/services/catalog";
import { VEHICLES } from "@/lib/simulator/vehicles";

export function ServiceDesk() {
  const [query, setQuery] = useState("");
  const [vehicleId, setVehicleId] = useState("all");
  const vehicle = VEHICLES.find((item) => item.id === vehicleId);
  const [task, setTask] = useState<ServiceTask | null>(null);
  const [state, setState] = useState<VehicleState>(SAFE_12V);
  const [name, setName] = useState("");
  const [phrase, setPhrase] = useState("");
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<string>("");

  const tasks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return SERVICE_TASKS.filter((item) => {
      const matchesVehicle = !vehicle || item.vehicles.includes(vehicle.vehicleClass);
      const matchesQuery = !needle || `${item.name} ${item.summary} ${item.category}`.toLowerCase().includes(needle);
      return matchesVehicle && matchesQuery;
    });
  }, [query, vehicle]);

  function open(next: ServiceTask) {
    setTask(next);
    const truckOnly = next.vehicles.length === 1 && next.vehicles[0] === "truck";
    setState(truckOnly || vehicle?.vehicleClass === "truck" ? SAFE_24V : { ...SAFE_12V, hvContactorsClosed: false });
    setPhrase("");
    setArmed(false);
    setResult("");
  }

  async function submit() {
    if (!task) {
      return;
    }
    const challengeResponse = await fetch("/api/safety/challenge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actionId: task.id }),
    });
    const challenge = (await challengeResponse.json()) as { challenge?: string; frameDigest?: string; error?: { message: string } };
    if (!challengeResponse.ok || !challenge.challenge || !challenge.frameDigest) {
      setResult(challenge.error?.message ?? "Safety challenge was refused.");
      return;
    }
    const response = await fetch("/api/safety/commit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: "technician-ui",
        actionId: task.id,
        dryRun: !armed,
        technicianConfirmed: true,
        challenge: challenge.challenge,
        frameDigest: challenge.frameDigest,
        vehicleState: state,
        confirmation: {
          technicianName: name,
          actionId: task.id,
          phrase,
          acknowledgedRisk: true,
        },
      }),
    });
    const body = (await response.json()) as {
      emit?: boolean;
      permit?: string | null;
      reasons?: string[];
      auditId?: string;
      error?: { message: string };
      frames?: { bus: string; description: string; hex: string }[];
    };
    if (!response.ok || !body.emit || !body.permit) {
      setResult(body.error?.message ?? `Blocked: ${(body.reasons ?? []).join(", ") || "dry-run"}. Audit ${body.auditId ?? "n/a"}.`);
      return;
    }
    const frames: DiagnosticFrame[] = (body.frames ?? []).map((frame) => ({
      bus: frame.bus,
      description: frame.description,
      bytes: bytesFrom(frame.hex),
    }));
    const log: { frames: DiagnosticFrame[] } = { frames: [] };
    const emission = await emitAuthorized(
      {
        source: "technician-ui",
        actionId: task.id,
        dryRun: false,
        vehicleState: state,
        confirmation: { technicianName: name, actionId: task.id, phrase, acknowledgedRisk: true },
        frames,
        requiresHvIsolated: task.requiresHvIsolated,
      },
      body.permit,
      log,
    );
    setResult(`Simulator logged ${emission.emitted} frame(s). No physical module was programmed. Audit ${body.auditId ?? ""}.`);
  }

  const blockers = task
    ? writeBlockers({
        source: "technician-ui",
        actionId: task.id,
        dryRun: !armed,
        vehicleState: state,
        confirmation: name ? { technicianName: name, actionId: task.id, phrase, acknowledgedRisk: true } : null,
        frames: [{ bus: "uds", description: task.name, bytes: Uint8Array.of(0x31, 0x01) }],
        requiresHvIsolated: task.requiresHvIsolated,
      })
    : [];

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section>
          <p className="kicker">{SERVICE_TASKS.length} gated procedures</p>
          <h1 className="mt-2 text-3xl font-semibold">Service and maintenance</h1>
          <p className="mt-2 text-sm text-muted">Every task defaults to a dry run. Voice and AI cannot submit this form.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <input className="field max-w-md" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search oil, DPF, resolver, ABS…" aria-label="Search services" />
            <select className="field w-auto" value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} aria-label="Filter by vehicle">
              <option value="all">All vehicles</option>
              {VEHICLES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {tasks.map((item) => (
              <li key={item.id}>
                <button type="button" className="w-full px-4 py-3 text-left hover:bg-panel" onClick={() => open(item)}>
                  <span className="font-medium">{item.name}</span>
                  <span className="mt-1 block text-sm text-muted">{item.summary}</span>
                </button>
              </li>
            ))}
            {tasks.length === 0 ? <li className="px-4 py-6 text-sm text-muted">No procedures match that search.</li> : null}
          </ul>
        </section>
        <aside className="panel h-fit p-4">
          {task ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <p className="kicker">{task.risk} risk</p>
              <h2 className="mt-2 text-xl font-semibold">{task.name}</h2>
              <p className="mt-2 text-sm text-muted">{task.summary}</p>
              <StateEditor state={state} hv={task.requiresHvIsolated} onChange={setState} />
              <label className="mt-3 block text-sm">
                Technician name
                <input className="field mt-1" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="mt-3 block text-sm">
                Type {confirmationPhrase(task.id)}
                <input className="field mt-1 font-mono" value={phrase} onChange={(event) => setPhrase(event.target.value)} />
              </label>
              <label className="mt-3 flex items-start gap-2 text-sm">
                <input type="checkbox" checked={armed} onChange={(event) => setArmed(event.target.checked)} />
                Arm a real simulator write. Leave this off for a dry run.
              </label>
              <button className="btn btn-amber mt-4" type="submit">
                Submit to safety gate
              </button>
              {blockers.length > 0 ? <p className="mt-3 text-xs text-amber">Current blockers: {blockers.join(", ")}</p> : <p className="mt-3 text-xs text-teal">Gate would allow this request.</p>}
              {result ? <p className="mt-3 text-sm">{result}</p> : null}
            </form>
          ) : (
            <p className="text-sm text-muted">Select a procedure. Nothing runs until you submit it.</p>
          )}
        </aside>
      </main>
    </div>
  );
}

function StateEditor({ state, hv, onChange }: { state: VehicleState; hv: boolean; onChange: (state: VehicleState) => void }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
      <label>
        Gear
        <select className="field" value={state.gear} onChange={(event) => onChange({ ...state, gear: event.target.value as VehicleState["gear"] })}>
          {["P", "N", "R", "D"].map((gear) => (
            <option key={gear}>{gear}</option>
          ))}
        </select>
      </label>
      <label>
        Ignition
        <select className="field" value={state.ignition} onChange={(event) => onChange({ ...state, ignition: event.target.value as VehicleState["ignition"] })}>
          {["off", "accessory", "on", "run", "crank"].map((ignition) => (
            <option key={ignition}>{ignition}</option>
          ))}
        </select>
      </label>
      <label>
        Speed km/h
        <input className="field" type="number" value={state.speedKph} onChange={(event) => onChange({ ...state, speedKph: Number(event.target.value) })} />
      </label>
      <label>
        Battery V
        <input className="field" type="number" step="0.1" value={state.batteryVoltage} onChange={(event) => onChange({ ...state, batteryVoltage: Number(event.target.value) })} />
      </label>
      <label className="col-span-2 flex items-center gap-2">
        <input type="checkbox" checked={state.parkingBrakeSet} onChange={(event) => onChange({ ...state, parkingBrakeSet: event.target.checked })} />
        Parking brake set
      </label>
      {hv ? (
        <label className="col-span-2 flex items-center gap-2">
          <input type="checkbox" checked={state.hvContactorsClosed === true} onChange={(event) => onChange({ ...state, hvContactorsClosed: event.target.checked })} />
          HV contactors closed
        </label>
      ) : null}
    </div>
  );
}
