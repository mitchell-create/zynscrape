#!/usr/bin/env node
import { initGrid } from "./grid.js";
import { run, runSingleIteration } from "./runner.js";
import {
  getAllStores,
  getStoreCountByNameNormalized,
  getSupabase,
} from "./supabase.js";
import { computeSizeTier } from "./sizeTier.js";
import { assignCampaignBucket } from "./campaign.js";
import { validateConfig } from "./config.js";
import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import { Readable } from "stream";

const NATIONAL_CHAINS = [
  "7-ELEVEN",
  "WALGREENS",
  "CVS",
  "RITE AID",
  "CIRCLE K",
  "SHEETZ",
  "WAWA",
  "RACETRAC",
  "QUIKTRIP",
  "SPEEDWAY",
  "MURPHY USA",
  "CASEY'S",
  "LOVE'S",
  "PILOT",
  "FLYING J",
  "BUC-EE",
  "KUM & GO",
  "AMPM",
  "DOLLAR GENERAL",
  "DOLLAR TREE",
  "FAMILY DOLLAR",
  "WALMART",
  "TARGET",
  "KROGER",
  "SAFEWAY",
  "COSTCO",
  "SAM'S CLUB",
];

function isNationalChain(nameNorm: string): boolean {
  const upper = nameNorm.toUpperCase();
  return NATIONAL_CHAINS.some((chain) => upper.includes(chain));
}

async function cmdInitGrid(): Promise<void> {
  validateConfig();
  const spacing = process.env.GRID_SPACING
    ? parseFloat(process.env.GRID_SPACING)
    : undefined;
  const count = await initGrid(spacing);
  console.log(JSON.stringify({ msg: "Grid initialized", pointsInserted: count }));
}

async function cmdRunSweep(): Promise<void> {
  validateConfig();
  console.log(JSON.stringify({ msg: "Starting continuous sweep" }));

  for (;;) {
    const didRun = await run();
    if (!didRun) {
      console.log(JSON.stringify({ msg: "No pending points, sleeping 60s" }));
      await new Promise((r) => setTimeout(r, 60000));
    }
  }
}

async function cmdExport(): Promise<void> {
  validateConfig();
  const outPath = process.env.EXPORT_PATH ?? "stores.csv";
  const stores = await getAllStores();

  const headers = [
    "id",
    "name",
    "address1",
    "address2",
    "city",
    "state",
    "zip",
    "phone",
    "latitude",
    "longitude",
    "tobacconist",
    "business_type",
    "size_tier",
    "campaign_bucket",
    "confidence",
    "classification_method",
  ];

  const escape = (s: string | null | undefined): string => {
    if (s == null) return "";
    const str = String(s);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = [headers.join(",")];
  for (const s of stores) {
    rows.push(
      [
        escape(s.id),
        escape(s.name),
        escape(s.address1),
        escape(s.address2),
        escape(s.city),
        escape(s.state),
        escape(s.zip),
        escape(s.phone),
        s.latitude ?? "",
        s.longitude ?? "",
        s.tobacconist ?? "",
        escape(s.business_type),
        escape(s.size_tier),
        escape(s.campaign_bucket),
        s.confidence ?? "",
        escape(s.classification_method),
      ].join(",")
    );
  }

  const content = rows.join("\n");
  const stream = Readable.from([content]);
  const dest = createWriteStream(outPath);
  await pipeline(stream, dest);
  console.log(JSON.stringify({ msg: "Export complete", path: outPath, count: stores.length }));
}

async function cmdBackfillSizeTiers(): Promise<void> {
  validateConfig();
  const counts = await getStoreCountByNameNormalized();
  const supabase = getSupabase();

  const { data: stores } = await supabase.from("stores").select("id, name_normalized, business_type, tobacconist");

  if (!stores || stores.length === 0) {
    console.log(JSON.stringify({ msg: "No stores to backfill" }));
    return;
  }

  let updated = 0;
  for (const s of stores as Array<{
    id: string;
    name_normalized: string | null;
    business_type: string | null;
    tobacconist: number | null;
  }>) {
    const nameNorm = s.name_normalized ?? "";
    const count = counts.get(nameNorm) ?? 1;
    const isNational =
      s.business_type === "national_chain" || isNationalChain(nameNorm);
    const sizeTier = computeSizeTier(count, isNational);
    const bucket = assignCampaignBucket(
      (s.business_type as Parameters<typeof assignCampaignBucket>[0]) ?? "other",
      sizeTier,
      s.tobacconist
    );

    const { error } = await supabase
      .from("stores")
      .update({ size_tier: sizeTier, campaign_bucket: bucket })
      .eq("id", s.id);

    if (!error) updated++;
  }

  console.log(
    JSON.stringify({ msg: "Backfill complete", updated, total: stores.length })
  );
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? "run";

  switch (cmd) {
    case "init-grid":
      await cmdInitGrid();
      break;
    case "run-sweep":
      await cmdRunSweep();
      break;
    case "export":
      await cmdExport();
      break;
    case "backfill-size-tiers":
      await cmdBackfillSizeTiers();
      break;
    case "run":
    default:
      validateConfig();
      await run();
      break;
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ msg: "Fatal error", error: String(err) }));
  process.exit(1);
});
