# ZYN Store Locator Pipeline

Production-ready data pipeline to scrape ZYN's store locator, deduplicate stores, classify them, assign campaign buckets, and store everything in Supabase Postgres.

## Features

- **Adaptive geo-sweep**: Captures full US footprint (CONUS by default) with coarse-to-fine grid refinement
- **Strong deduplication**: Fingerprint-based dedupe (`address1|zip|state`)
- **Rule-based + LLM classification**: Rules first, OpenRouter OSS20B fallback for low-confidence stores
- **Campaign bucketing**: A/B/C/D buckets based on business type and size tier
- **Rate limiting**: Polite 1.5–3.5s jitter between requests
- **Robust**: Retries, strict JSON parsing, idempotent upserts

## Prerequisites

- Node.js 20+
- npm, pnpm, or yarn
- Supabase project
- OpenRouter API key (optional, for LLM classification)

## Setup

1. **Clone and install**

```bash
npm install
# or: pnpm install
```

2. **Configure environment**

```bash
cp .env.example .env
```

Edit `.env`:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
OPENROUTER_API_KEY=your-openrouter-api-key
OPENROUTER_MODEL=openrouter/oss-20b
RATE_MIN_MS=1500
RATE_MAX_MS=3500
CONCURRENCY=1
ENABLE_PLAYWRIGHT=false
```

3. **Apply Supabase schema**

Run the SQL in `supabase/schema.sql` in your Supabase SQL editor (Dashboard → SQL Editor).

## Usage

| Command | Description |
|--------|-------------|
| `pnpm init-grid` | Generate initial CONUS query grid (0.5° spacing) |
| `pnpm dev` | Run one sweep iteration (fetch 1 point, upsert, classify) |
| `pnpm run-sweep` | Continuous sweep until no pending points, then sleep 60s |
| `pnpm backfill-size-tiers` | Recompute size_tier and campaign_bucket for all stores |
| `pnpm export` | Export stores to CSV (default: `stores.csv`) |

**Optional env for init-grid:**

- `GRID_SPACING` – Override default 0.5° spacing

**Optional env for export:**

- `EXPORT_PATH` – Output path (default: `stores.csv`)

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│  init-grid │────▶│ query_points │────▶│   runner    │
└─────────────┘     │  (pending)   │     │ fetch stores│
                    └──────────────┘     └──────┬──────┘
                                               │
                    ┌──────────────┐     ┌─────▼─────┐
                    │   stores     │◀────│ upsert +  │
                    │ (dedupe)    │     │ classify  │
                    └──────────────┘     └───────────┘
```

- **Fingerprint**: `UPPER(TRIM(address1))|UPPER(TRIM(zip))|UPPER(TRIM(state))`
- **Refinement**: When a point returns 50 stores and ≥15 are new, schedule a 3×3 sub-grid at `spacing/2.5` (min 0.05°)
- **LLM**: Only runs for `confidence < 0.6` or `business_type = other`

## Rate Limiting & Ethics

- **Rate limit**: 1 request every 1.5–3.5 seconds (configurable via `RATE_MIN_MS`, `RATE_MAX_MS`)
- **Retries**: 429/5xx → exponential backoff, up to 3 retries
- **ToS**: ZYN’s store locator is a public endpoint. Use responsibly. Do not overload servers. This tool is for data aggregation and analysis, not commercial abuse.
- **Playwright**: Disabled by default. Enable only if you hit 403/anti-bot. Uses headless Chromium to obtain cookies.

## Project Structure

```
src/
├── config.ts         # Env + defaults
├── supabase.ts       # Client + typed helpers
├── zynClient.ts      # Fetch stores (undici, zod)
├── fingerprint.ts    # Normalize + fingerprint
├── classifyRules.ts  # Rule-based classification
├── sizeTier.ts       # Size tier computation
├── campaign.ts       # Campaign bucket assignment
├── openrouter.ts     # LLM classification
├── grid.ts           # Grid + refinement
├── runner.ts         # Main loop
├── playwrightBootstrap.ts  # Optional cookie bootstrap
└── cli.ts            # CLI commands
```

## License

MIT
