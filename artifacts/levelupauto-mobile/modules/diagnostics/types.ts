export type Severity = "info" | "warning" | "critical";

export type DataSourceId = "demo" | "ble";

export type FaultStatus = "stored" | "pending";

export type FaultCode = {
  code: string;
  description: string;
  severity: Severity;
  status: FaultStatus;
};

export type VehicleSample = {
  capturedAt: string;
  sourceId: DataSourceId;
  rpm: number | null;
  speedKph: number | null;
  coolantTempC: number | null;
  batteryVoltageV: number | null;
  fuelLevelPercent: number | null;
  storedCodes: FaultCode[];
  pendingCodes: FaultCode[];
};

export type VehicleAlert = {
  id: string;
  at: string;
  kind: "coolant" | "battery" | "fault";
  severity: Severity;
  title: string;
  detail: string;
  code?: string;
};

export type Thresholds = {
  maxCoolantTempC: number;
  minBatteryVoltageV: number;
};
