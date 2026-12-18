import Link from "next/link";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { ADAPTER_DEPENDENT_FEATURES } from "@/lib/transport/capabilities";
import { VEHICLES } from "@/lib/simulator/vehicles";

export function HomePage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-12">
        <section>
          <p className="kicker">canhelm.com</p>
          <h1 className="mt-3 max-w-xl text-4xl leading-tight font-semibold tracking-tight md:text-5xl">
            A diagnostic workbench that stays read-only until you say otherwise.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
            Passenger, EV, and heavy-truck networks on a tablet. Scans, topology, live data, and the scope stay observational. Service writes wait for a technician, a safe vehicle state, and an audit entry.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/workbench?vehicle=ice-sedan" className="btn btn-amber">
              Open the sedan simulator
            </Link>
            <Link href="/services" className="btn">
              Service catalog
            </Link>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-3 text-sm">
            {[
              ["3", "vehicle classes"],
              ["4", "split layouts"],
              ["56", "gated services"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-xl border border-line bg-panel px-4 py-3">
                <dt className="font-mono text-2xl text-amber">{value}</dt>
                <dd className="text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="grid gap-3">
          {VEHICLES.map((vehicle) => (
            <Link key={vehicle.id} href={`/workbench?vehicle=${vehicle.id}`} className="panel block p-4 hover:border-amber">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{vehicle.name}</h2>
                <span className="font-mono text-xs text-muted">{vehicle.vin}</span>
              </div>
              <p className="mt-2 text-sm text-muted">{vehicle.buses.map((bus) => bus.label).join(" · ")}</p>
              <p className="mt-1 text-sm text-paper">{vehicle.ecus.reduce((sum, ecu) => sum + ecu.dtcs.length, 0)} stored faults in the simulator</p>
            </Link>
          ))}
        </section>
        <section className="panel p-5 lg:col-span-2">
          <h2 className="text-lg font-semibold">Adapter-dependent hardware</h2>
          <p className="mt-1 text-sm text-muted">These are labeled honestly. The simulator does not pretend to be a probe, a meter, or a pass-thru tool.</p>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {ADAPTER_DEPENDENT_FEATURES.map((feature) => (
              <li key={feature.id} className="rounded-lg border border-line bg-ink/40 p-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-medium">{feature.name}</h3>
                  <span className="text-[11px] tracking-wide text-amber uppercase">{feature.status}</span>
                </div>
                <p className="mt-2 text-sm text-muted">{feature.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
