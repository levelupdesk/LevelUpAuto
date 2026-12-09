export type LogFields = Record<string, string | number | boolean | null>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

function write(level: "debug" | "info" | "warn" | "error", scope: string, message: string, fields?: LogFields) {
  const line = `[diagnostics:${scope}] ${message}`;
  const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.info;
  if (fields && Object.keys(fields).length > 0) {
    sink(line, fields);
    return;
  }
  sink(line);
}

export function createLogger(scope: string): Logger {
  return {
    debug: (message, fields) => write("debug", scope, message, fields),
    info: (message, fields) => write("info", scope, message, fields),
    warn: (message, fields) => write("warn", scope, message, fields),
    error: (message, fields) => write("error", scope, message, fields),
  };
}
