import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

import { deliverLocalAlerts, ensureLocalAlertsEnabled } from "@/modules/diagnostics/alerts/notify";
import { DEFAULT_THRESHOLDS, clampThresholds } from "@/modules/diagnostics/alerts/thresholds";
import { runAlertCycle, type AlertCycleState } from "@/modules/diagnostics/background/runAlertCycle";
import { track } from "@/modules/diagnostics/analytics";
import { errorMessage } from "@/modules/diagnostics/errors";
import { createLogger } from "@/modules/diagnostics/logging";
import { isVehicleMoving } from "@/modules/diagnostics/safety";
import { BleObdSource } from "@/modules/diagnostics/sources/bleObd";
import { DemoVehicleSource, type DemoPhase } from "@/modules/diagnostics/sources/demo";
import type { BleScanDevice } from "@/modules/diagnostics/sources/radio";
import { loadDiagnostics, saveDiagnostics } from "@/modules/diagnostics/storage";
import type { Thresholds, VehicleAlert, VehicleSample } from "@/modules/diagnostics/types";

const logger = createLogger("session");

const DEMO_FAULT_CODES = ["P0217", "P0562", "P0300"];

type DiagnosticsContextValue = {
  ready: boolean;
  sample: VehicleSample | null;
  history: VehicleAlert[];
  thresholds: Thresholds;
  moving: boolean;
  source: "demo" | "ble";
  demoPhase: DemoPhase;
  bleAvailable: boolean;
  devices: BleScanDevice[];
  scanning: boolean;
  message: string | null;
  alertsEnabled: boolean;
  setThresholds: (next: Thresholds) => void;
  previewDrive: () => void;
  showSampleFaults: () => void;
  clearSampleFaults: () => void;
  scan: () => void;
  connect: (deviceId: string) => void;
  useDemo: () => void;
  enableAlerts: () => void;
};

const DiagnosticsContext = createContext<DiagnosticsContextValue | null>(null);

export function DiagnosticsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [sample, setSample] = useState<VehicleSample | null>(null);
  const [history, setHistory] = useState<VehicleAlert[]>([]);
  const [thresholds, setThresholdsState] = useState<Thresholds>(DEFAULT_THRESHOLDS);
  const [source, setSource] = useState<"demo" | "ble">("demo");
  const [demoPhase, setDemoPhase] = useState<DemoPhase>("parked");
  const [devices, setDevices] = useState<BleScanDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  const demoRef = useRef<DemoVehicleSource | null>(null);
  const bleRef = useRef<BleObdSource | null>(null);
  const stateRef = useRef<AlertCycleState>({
    thresholds: DEFAULT_THRESHOLDS,
    previous: null,
    knownCodes: [],
    history: [],
  });
  const alertsEnabledRef = useRef(false);
  const sourceRef = useRef<"demo" | "ble">("demo");

  useEffect(() => {
    const demo = new DemoVehicleSource();
    const ble = new BleObdSource();
    demoRef.current = demo;
    bleRef.current = ble;
    let cancelled = false;

    void (async () => {
      const stored = await loadDiagnostics();
      if (cancelled) return;
      stateRef.current = {
        thresholds: stored.thresholds,
        previous: stored.previous,
        knownCodes: stored.knownCodes,
        history: stored.history,
      };
      alertsEnabledRef.current = stored.alertsEnabled;
      setThresholdsState(stored.thresholds);
      setHistory(stored.history);
      setAlertsEnabled(stored.alertsEnabled);
      setReady(true);
      await demo.start((next) => {
        if (sourceRef.current !== "demo") return;
        applySample(next);
        setDemoPhase(demo.phase);
      });
    })();

    return () => {
      cancelled = true;
      void demo.stop();
      void ble.disconnect();
    };
    // The session lives for the app lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applySample(next: VehicleSample) {
    const cycle = runAlertCycle(stateRef.current, next);
    stateRef.current = cycle.state;
    setSample(next);
    if (cycle.alerts.length > 0) {
      setHistory(cycle.state.history);
      track({ name: "alert_raised", properties: { count: cycle.alerts.length } });
      logger.info("alerts raised", { count: cycle.alerts.length });
      void deliverLocalAlerts(cycle.alerts, alertsEnabledRef.current);
      void persist();
    }
  }

  function persist() {
    const current = stateRef.current;
    void saveDiagnostics({
      thresholds: current.thresholds,
      knownCodes: current.knownCodes,
      history: current.history,
      previous: current.previous,
      alertsEnabled: alertsEnabledRef.current,
    });
  }

  const value = useMemo<DiagnosticsContextValue>(() => {
    const moving = isVehicleMoving(sample?.speedKph ?? null);
    return {
      ready,
      sample,
      history,
      thresholds,
      moving,
      source,
      demoPhase,
      bleAvailable: bleRef.current?.available ?? false,
      devices,
      scanning,
      message,
      alertsEnabled,
      setThresholds: (next) => {
        if (moving) return;
        const clamped = clampThresholds(next);
        stateRef.current = { ...stateRef.current, thresholds: clamped };
        setThresholdsState(clamped);
        persist();
      },
      previewDrive: () => {
        if (sourceRef.current !== "demo" || isVehicleMoving(sample?.speedKph ?? null)) return;
        demoRef.current?.setPhase("driving");
        setDemoPhase("driving");
      },
      showSampleFaults: () => {
        if (sourceRef.current !== "demo" || isVehicleMoving(sample?.speedKph ?? null)) return;
        for (const code of DEMO_FAULT_CODES) {
          stateRef.current.knownCodes = stateRef.current.knownCodes.filter((item) => item !== code);
        }
        demoRef.current?.setPhase("fault");
        setDemoPhase("fault");
      },
      clearSampleFaults: () => {
        if (isVehicleMoving(sample?.speedKph ?? null)) return;
        demoRef.current?.setPhase("parked");
        setDemoPhase("parked");
      },
      scan: () => {
        if (moving) return;
        void runScan();
      },
      connect: (deviceId) => {
        if (moving) return;
        void runConnect(deviceId);
      },
      useDemo: () => {
        if (moving) return;
        void runDemo();
      },
      enableAlerts: () => {
        if (moving) return;
        void runEnableAlerts();
      },
    };
    // Functions close over the latest parked/moving flag from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertsEnabled, demoPhase, devices, history, message, ready, sample, scanning, source, thresholds]);

  async function runScan() {
    const ble = bleRef.current;
    if (!ble) return;
    setMessage(null);
    setDevices([]);
    setScanning(true);
    try {
      await ble.scan((device) => {
        setDevices((current) => (current.some((item) => item.id === device.id) ? current : [...current, device]));
      });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setScanning(false);
    }
  }

  async function runConnect(deviceId: string) {
    const ble = bleRef.current;
    const demo = demoRef.current;
    if (!ble) return;
    setMessage(null);
    try {
      await demo?.stop();
      sourceRef.current = "ble";
      setSource("ble");
      track({ name: "source_selected", properties: { source: "ble" } });
      await ble.connect(deviceId, (next) => {
        if (sourceRef.current !== "ble") return;
        applySample(next);
      });
    } catch (error) {
      sourceRef.current = "demo";
      setSource("demo");
      setMessage(errorMessage(error));
      await demo?.start((next) => {
        if (sourceRef.current !== "demo") return;
        applySample(next);
        setDemoPhase(demo.phase);
      });
    }
  }

  async function runDemo() {
    const ble = bleRef.current;
    const demo = demoRef.current;
    await ble?.disconnect();
    sourceRef.current = "demo";
    setSource("demo");
    setDevices([]);
    setMessage(null);
    track({ name: "source_selected", properties: { source: "demo" } });
    if (demo && demoRef.current) {
      await demo.start((next) => {
        if (sourceRef.current !== "demo") return;
        applySample(next);
        setDemoPhase(demo.phase);
      });
    }
  }

  async function runEnableAlerts() {
    const granted = await ensureLocalAlertsEnabled();
    alertsEnabledRef.current = granted;
    setAlertsEnabled(granted);
    setMessage(
      granted
        ? "On-device alerts are on. Nothing is sent to a server."
        : "Alerts stay in the history on this phone. System notifications are off.",
    );
    persist();
  }

  return <DiagnosticsContext.Provider value={value}>{children}</DiagnosticsContext.Provider>;
}

export function useDiagnostics(): DiagnosticsContextValue {
  const value = useContext(DiagnosticsContext);
  if (!value) {
    throw new Error("useDiagnostics must be used inside DiagnosticsProvider");
  }
  return value;
}
