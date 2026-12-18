import "server-only";

export interface AnalyticsEvent {
  name: string;
  at: string;
  props: Record<string, string | number | boolean>;
}

const events: AnalyticsEvent[] = [];

export function track(name: string, props: Record<string, string | number | boolean> = {}): AnalyticsEvent {
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    if (/key|secret|authorization|token/i.test(key)) {
      continue;
    }
    if (typeof value === "string" && /sk_|xai-/i.test(value)) {
      continue;
    }
    safe[key] = value;
  }
  const event = { name, at: new Date().toISOString(), props: safe };
  events.push(event);
  if (events.length > 200) {
    events.shift();
  }
  return event;
}

export function readEvents(): AnalyticsEvent[] {
  return [...events];
}

export function resetAnalyticsForTests(): void {
  events.length = 0;
}
