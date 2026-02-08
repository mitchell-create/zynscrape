import { request } from "undici";
import { z } from "zod";
import { config } from "./config.js";

const StoreSchema = z.object({
  Name: z.string().optional().nullable(),
  Address1: z.string().optional().nullable(),
  Address2: z.string().optional().nullable(),
  Zip: z.string().optional().nullable(),
  City: z.string().optional().nullable(),
  State: z.string().optional().nullable(),
  Phone: z.string().optional().nullable(),
  Distance: z.number().optional().nullable(),
  Latitude: z.number().optional().nullable(),
  Longitude: z.number().optional().nullable(),
  Tobacconist: z.number().optional().nullable(),
});

const ResponseSchema = z.object({
  Data: z.array(StoreSchema),
  Code: z.number(),
  Message: z.string().optional(),
});

export type ZynStore = z.infer<typeof StoreSchema>;
export type ZynResponse = z.infer<typeof ResponseSchema>;

const ZYN_BASE = "https://us.zyn.com/find-a-store/GetStores";

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function randomDelay(): number {
  const { minMs, maxMs } = config.rate;
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

export async function fetchStores(
  lat: number,
  lng: number,
  opts?: { cookieHeader?: string; retries?: number }
): Promise<ZynStore[]> {
  const url = `${ZYN_BASE}/?lat=${lat}&lng=${lng}&flavors=&packings=`;
  const retries = opts?.retries ?? 3;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      await sleep(randomDelay());

      const headers: Record<string, string> = {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json",
      };
      if (opts?.cookieHeader) headers["Cookie"] = opts.cookieHeader;

      const { statusCode, body } = await request(url, {
        method: "GET",
        headers,
        maxRedirections: 3,
      });

      const text = await body.text();
      const json = JSON.parse(text) as unknown;

      if (statusCode === 429 || statusCode >= 500) {
        const backoff = Math.pow(2, attempt) * 1000;
        console.warn(
          JSON.stringify({
            msg: "Retry after HTTP error",
            statusCode,
            attempt,
            backoffMs: backoff,
          })
        );
        await sleep(backoff);
        continue;
      }

      if (statusCode !== 200) {
        throw new Error(`HTTP ${statusCode}: ${text.slice(0, 200)}`);
      }

      const parsed = ResponseSchema.parse(json);
      return parsed.Data;
    } catch (err) {
      if (err instanceof z.ZodError) {
        throw new Error(`Invalid ZYN response: ${JSON.stringify(err.errors)}`);
      }
      if (attempt === retries) throw err;
      const backoff = Math.pow(2, attempt) * 1000;
      console.warn(
        JSON.stringify({
          msg: "Retry after error",
          error: err instanceof Error ? err.message : String(err),
          attempt,
          backoffMs: backoff,
        })
      );
      await sleep(backoff);
    }
  }

  throw new Error("Max retries exceeded");
}
