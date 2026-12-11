export type DiagnosticsErrorCode =
  | "ble_unavailable"
  | "bluetooth_off"
  | "ble_timeout"
  | "ble_connect_failed"
  | "obd_no_data"
  | "permission_denied"
  | "not_connected";

export class DiagnosticsError extends Error {
  readonly code: DiagnosticsErrorCode;

  constructor(message: string, code: DiagnosticsErrorCode, options?: { cause?: unknown }) {
    super(message);
    this.name = "DiagnosticsError";
    this.code = code;
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof DiagnosticsError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong while reading the vehicle.";
}
