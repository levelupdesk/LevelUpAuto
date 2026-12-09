export type AnalyticsProperties = Record<string, string | number | boolean>;

export type AnalyticsEvent = {
  name: string;
  properties?: AnalyticsProperties;
};

/** No network and no identifiers. Callers can replace this later. */
export interface Analytics {
  track(event: AnalyticsEvent): void;
}

export const noopAnalytics: Analytics = {
  track() {},
};

let analytics: Analytics = noopAnalytics;

export function setAnalytics(next: Analytics): void {
  analytics = next;
}

export function track(event: AnalyticsEvent): void {
  analytics.track(event);
}
