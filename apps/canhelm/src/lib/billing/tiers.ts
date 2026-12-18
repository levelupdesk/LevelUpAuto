export const TIERS = [
  { id: "free", name: "Free", priceMonthly: 0, detail: "Simulator, read-only scans, topology, and the service catalog." },
  { id: "pro", name: "Pro", priceMonthly: 49, detail: "Live data, scope reference library, AI triage, and photo DVI." },
  { id: "shop", name: "Shop Team", priceMonthly: 149, detail: "Shared shop workflows, team seats, and DVI report jobs." },
] as const;

export type TierId = (typeof TIERS)[number]["id"];
