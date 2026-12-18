"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { dviPoints, type DviRating } from "@/lib/dvi/points";
import type { ReadOnlyReport } from "@/lib/ai/isolate";
import { VEHICLES } from "@/lib/simulator/vehicles";

export function DviBoard() {
  const [vehicleId, setVehicleId] = useState(VEHICLES[0]?.id ?? "ice-sedan");
  const vehicle = VEHICLES.find((item) => item.id === vehicleId) ?? VEHICLES[0];
  const points = dviPoints(vehicle?.vehicleClass ?? "ice");
  const [ratings, setRatings] = useState<Record<string, DviRating>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [report, setReport] = useState<ReadOnlyReport | null>(null);

  async function upload(pointId: string, file: File) {
    setMessage("");
    const intent = await fetch("/api/uploads/intent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type || "image/jpeg",
        byteLength: file.size,
        purpose: "dvi-photo",
      }),
    });
    const planned = (await intent.json()) as { grant?: { url: string; headers: Record<string, string> }; error?: { message: string } };
    if (!intent.ok || !planned.grant) {
      setMessage(planned.error?.message ?? "Upload was not granted.");
      return;
    }
    const saved = await fetch(planned.grant.url, { method: "PUT", headers: planned.grant.headers, body: file });
    const body = (await saved.json()) as { id?: string; error?: { message: string } };
    if (!saved.ok || !body.id) {
      setMessage(body.error?.message ?? "Direct upload failed.");
      return;
    }
    setPhotos((current) => ({ ...current, [pointId]: body.id ?? "" }));
  }

  async function review() {
    const dvi = points
      .map((point) => `${point.label}: ${ratings[point.id] ?? "unchecked"} ${notes[point.id] ?? ""}`)
      .join("\n");
    const response = await fetch("/api/dvi", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vin: vehicle?.vin ?? "", dtcs: [], pids: "", notes: "", dvi }),
    });
    const body = (await response.json()) as { report?: ReadOnlyReport };
    if (body.report) {
      setReport(body.report);
    }
  }

  async function queueReport() {
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "dvi-report", payload: { vehicleId, ratings, email: "" } }),
    });
    const body = (await response.json()) as { job?: { id: string; status: string } };
    setMessage(body.job ? `Report job ${body.job.id} ${body.job.status}.` : "Job was not queued.");
  }

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="kicker">Multi-point photo DVI</p>
            <h1 className="mt-2 text-3xl font-semibold">Inspection</h1>
          </div>
          <select className="field w-auto" value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} aria-label="Inspection vehicle">
            {VEHICLES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-muted">Photos go out as a direct upload. They are never packed into a base64 JSON body. Ratings are technician input, not a voice command.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {points.map((point) => (
            <article key={point.id} className="panel p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-medium">{point.label}</h2>
                <span className="text-xs text-muted uppercase">{point.kind}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["ok", "noted", "damaged"] as const).map((rating) => (
                  <button key={rating} type="button" className={`btn ${ratings[point.id] === rating ? "btn-amber" : ""}`} onClick={() => setRatings((current) => ({ ...current, [point.id]: rating }))}>
                    {rating}
                  </button>
                ))}
              </div>
              <input className="field mt-2" value={notes[point.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [point.id]: event.target.value }))} placeholder="Dent, scratch, tread depth, or component note" aria-label={`${point.label} note`} />
              <input className="mt-2 block text-sm" type="file" accept="image/*" aria-label={`${point.label} photo`} onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void upload(point.id, file);
                }
              }} />
              {photos[point.id] ? <p className="mt-1 font-mono text-xs text-teal">Stored {photos[point.id]}</p> : null}
            </article>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-amber" type="button" onClick={() => void review()}>
            Read-only AI review
          </button>
          <button className="btn" type="button" onClick={() => void queueReport()}>
            Queue DVI report
          </button>
        </div>
        {message ? <p className="mt-3 text-sm">{message}</p> : null}
        {report ? (
          <article className="panel mt-4 p-4">
            <h2 className="font-semibold">Advisory</h2>
            <p className="mt-2 text-sm">{report.summary}</p>
            {report.warnings.map((warning) => (
              <p key={warning} className="mt-2 text-xs text-amber">
                {warning}
              </p>
            ))}
          </article>
        ) : null}
      </main>
    </div>
  );
}
