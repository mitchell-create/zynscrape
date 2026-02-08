import { fileURLToPath } from "url";
import { config } from "./config.js";
import { fetchStores } from "./zynClient.js";
import { createFingerprint, normalizeName } from "./fingerprint.js";
import {
  getNextPendingQueryPoint,
  updateQueryPoint,
  upsertStore,
  insertStoreObservation,
  getStoresForClassification,
  updateStoreClassification,
} from "./supabase.js";
import { classifyByRules, needsLlmClassification } from "./classifyRules.js";
import { assignCampaignBucket } from "./campaign.js";
import { classifyWithLlm } from "./openrouter.js";
import { scheduleRefinement } from "./grid.js";
import type { ZynStore } from "./zynClient.js";
import type { StoreInsert, StoreUpdate } from "./supabase.js";

let cookieHeader: string | undefined;

async function ensureCookie(): Promise<string | undefined> {
  if (config.enablePlaywright && !cookieHeader) {
    try {
      const { getZynCookies } = await import("./playwrightBootstrap.js");
      cookieHeader = await getZynCookies();
      console.log(
        JSON.stringify({ msg: "Playwright cookies obtained", hasCookie: !!cookieHeader })
      );
    } catch (err) {
      console.warn(
        JSON.stringify({
          msg: "Playwright bootstrap failed",
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
  return cookieHeader;
}

function zynToInsert(s: ZynStore): StoreInsert {
  const fp = createFingerprint(s.Address1, s.Zip, s.State);
  const nameNorm = normalizeName(s.Name);
  return {
    source: "zyn",
    name: s.Name ?? null,
    address1: s.Address1 ?? null,
    address2: s.Address2 ?? null,
    city: s.City ?? null,
    state: s.State ?? null,
    zip: s.Zip ?? null,
    phone: s.Phone ?? null,
    latitude: s.Latitude ?? null,
    longitude: s.Longitude ?? null,
    tobacconist: s.Tobacconist ?? null,
    fingerprint: fp,
    name_normalized: nameNorm || null,
  };
}

function zynToUpdate(s: ZynStore): StoreUpdate {
  const classification = classifyByRules(s.Name, s.Tobacconist);
  const sizeTier =
    classification.business_type === "national_chain" ? "national_chain" : "independent";
  const bucket = assignCampaignBucket(
    classification.business_type,
    sizeTier as "independent" | "national_chain",
    s.Tobacconist
  );
  const update: StoreUpdate = {
    last_seen_at: new Date().toISOString(),
    tobacconist: s.Tobacconist ?? null,
    business_type: classification.business_type,
    classification_method: classification.classification_method,
    confidence: classification.confidence,
    size_tier: sizeTier,
    campaign_bucket: bucket,
  };
  if (s.Phone) update.phone = s.Phone;
  if (s.Name) update.name = s.Name;
  return update;
}

async function processLowConfidenceStores(): Promise<void> {
  if (!config.openrouter.apiKey) return;

  const stores = await getStoresForClassification(50);
  for (const store of stores) {
    const rules = classifyByRules(store.name, store.tobacconist);
    if (!needsLlmClassification(rules)) continue;

    try {
      const llm = await classifyWithLlm(
        store.name ?? "",
        store.address1 ?? "",
        store.city ?? "",
        store.state ?? ""
      );
      await updateStoreClassification(store.id, {
        business_type: llm.business_type,
        confidence: llm.confidence,
        notes: llm.notes,
        classification_method: "rules+llm",
      });
      console.log(
        JSON.stringify({
          msg: "LLM classified",
          storeId: store.id,
          business_type: llm.business_type,
        })
      );
    } catch (err) {
      console.warn(
        JSON.stringify({
          msg: "LLM classification failed",
          storeId: store.id,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
}

export async function runSingleIteration(): Promise<boolean> {
  const point = await getNextPendingQueryPoint();
  if (!point) return false;

  await updateQueryPoint(point.id, { status: "running" });

  try {
    await ensureCookie();

    const stores = await fetchStores(point.lat, point.lng, {
      cookieHeader: cookieHeader,
    });

    let newCount = 0;
    for (const s of stores) {
      const insert = zynToInsert(s);
      const update = zynToUpdate(s);
      const { id, isNew } = await upsertStore(insert, update);
      if (isNew) newCount++;
      await insertStoreObservation(id, point.id);
    }

    const returnedCount = stores.length;

    await updateQueryPoint(point.id, {
      status: "done",
      times_run: point.times_run + 1,
      last_run_at: new Date().toISOString(),
      returned_count: returnedCount,
      new_store_count: newCount,
      error: null,
    });

    if (
      returnedCount === 50 &&
      newCount >= 15
    ) {
      const added = await scheduleRefinement(point.lat, point.lng, point.spacing_deg);
      if (added > 0) {
        console.log(
          JSON.stringify({
            msg: "Scheduled refinement",
            pointId: point.id,
            newPoints: added,
          })
        );
      }
    }

    console.log(
      JSON.stringify({
        msg: "Point complete",
        pointId: point.id,
        lat: point.lat,
        lng: point.lng,
        returnedCount,
        newStoreCount: newCount,
      })
    );

    return true;
  } catch (err) {
    await updateQueryPoint(point.id, {
      status: "error",
      error: err instanceof Error ? err.message : String(err),
    });
    console.error(
      JSON.stringify({
        msg: "Point failed",
        pointId: point.id,
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return true;
  }
}

export async function run(): Promise<boolean> {
  const didRun = await runSingleIteration();
  if (didRun) {
    await processLowConfidenceStores();
  }
  return didRun;
}

const __filename = fileURLToPath(import.meta.url);
const isMain =
  process.argv[1] &&
  (process.argv[1] === __filename ||
    process.argv[1].replace(/\\/g, "/").endsWith("runner.ts") ||
    process.argv[1].replace(/\\/g, "/").endsWith("runner.js"));
if (isMain) {
  run().catch((err) => {
    console.error(JSON.stringify({ msg: "Runner failed", error: String(err) }));
    process.exit(1);
  });
}
