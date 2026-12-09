export function formatSpeed(speedKph: number | null): string {
  if (speedKph == null) return "—";
  return `${Math.round(speedKph * 0.621371)} mph`;
}

export function formatCoolant(celsius: number | null): string {
  if (celsius == null) return "—";
  return `${Math.round((celsius * 9) / 5 + 32)}°F`;
}

export function formatRpm(rpm: number | null): string {
  if (rpm == null) return "—";
  return `${Math.round(rpm)}`;
}

export function formatVoltage(volts: number | null): string {
  if (volts == null) return "—";
  return `${volts.toFixed(1)} V`;
}

export function formatFuel(percent: number | null): string {
  if (percent == null) return "—";
  return `${Math.round(percent)}%`;
}

export function celsiusToFahrenheit(celsius: number): number {
  return Math.round((celsius * 9) / 5 + 32);
}

export function fahrenheitToCelsius(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}
