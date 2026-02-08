import "dotenv/config";

const toNum = (v: string | undefined, def: number): number => {
  const n = v ? parseInt(v, 10) : def;
  return Number.isNaN(n) ? def : n;
};

const toBool = (v: string | undefined): boolean => v === "true" || v === "1";

export const config = {
  supabase: {
    url: process.env.SUPABASE_URL ?? "",
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  },
  openrouter: {
    apiKey: process.env.OPENROUTER_API_KEY ?? "",
    model: process.env.OPENROUTER_MODEL ?? "openai/gpt-oss-20b",
  },
  rate: {
    minMs: toNum(process.env.RATE_MIN_MS, 1500),
    maxMs: toNum(process.env.RATE_MAX_MS, 3500),
  },
  concurrency: toNum(process.env.CONCURRENCY, 1),
  enablePlaywright: toBool(process.env.ENABLE_PLAYWRIGHT),

  // CONUS bounds
  geo: {
    latMin: 24.5,
    latMax: 49.5,
    lngMin: -124.8,
    lngMax: -66.9,
  },
  defaultSpacing: 0.5,
  minSpacing: 0.05,
  refinementDivisor: 2.5,
} as const;

export function validateConfig(): void {
  const missing: string[] = [];
  if (!config.supabase.url) missing.push("SUPABASE_URL");
  if (!config.supabase.serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(", ")}`);
  }
}
