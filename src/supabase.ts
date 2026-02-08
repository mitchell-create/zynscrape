import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config, validateConfig } from "./config.js";

export type StoreRow = {
  id: string;
  source: string;
  name: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  tobacconist: number | null;
  fingerprint: string;
  name_normalized: string | null;
  first_seen_at: string;
  last_seen_at: string;
  business_type: string | null;
  size_tier: string | null;
  campaign_bucket: string | null;
  classification_method: string | null;
  confidence: number | null;
  notes: string | null;
};

export type QueryPointRow = {
  id: string;
  lat: number;
  lng: number;
  spacing_deg: number;
  status: "pending" | "running" | "done" | "error";
  times_run: number;
  last_run_at: string | null;
  returned_count: number | null;
  new_store_count: number | null;
  error: string | null;
};

export type StoreInsert = {
  source: string;
  name: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  tobacconist: number | null;
  fingerprint: string;
  name_normalized: string | null;
};

export type StoreUpdate = Partial<{
  name: string | null;
  address2: string | null;
  phone: string | null;
  tobacconist: number | null;
  last_seen_at: string;
  business_type: string | null;
  size_tier: string | null;
  campaign_bucket: string | null;
  classification_method: string | null;
  confidence: number | null;
  notes: string | null;
}>;

let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_client) {
    validateConfig();
    _client = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { persistSession: false },
    });
  }
  return _client;
}

export async function upsertStore(
  insert: StoreInsert,
  update: StoreUpdate
): Promise<{ id: string; isNew: boolean }> {
  const supabase = getSupabase();
  const now = new Date().toISOString();

  const { data: existing } = await supabase
    .from("stores")
    .select("id")
    .eq("source", insert.source)
    .eq("fingerprint", insert.fingerprint)
    .single();

  if (existing) {
    const updatePayload: Record<string, unknown> = {
      last_seen_at: now,
      ...update,
    };

    await supabase
      .from("stores")
      .update(updatePayload)
      .eq("id", existing.id);

    return { id: existing.id, isNew: false };
  }

  const { data: inserted, error } = await supabase
    .from("stores")
    .insert({
      ...insert,
      last_seen_at: now,
      ...update,
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: inserted!.id, isNew: true };
}

export async function upsertStoresBatch(
  stores: Array<{ insert: StoreInsert; update: StoreUpdate }>
): Promise<{ newCount: number }> {
  let newCount = 0;
  for (const { insert, update } of stores) {
    const { isNew } = await upsertStore(insert, update);
    if (isNew) newCount++;
  }
  return { newCount };
}

export async function updateQueryPoint(
  id: string,
  updates: Partial<{
    status: "pending" | "running" | "done" | "error";
    times_run: number;
    last_run_at: string;
    returned_count: number;
    new_store_count: number;
    error: string | null;
  }>
): Promise<void> {
  const { error } = await getSupabase()
    .from("query_points")
    .update(updates)
    .eq("id", id);
  if (error) throw error;
}

export async function insertQueryPoint(
  lat: number,
  lng: number,
  spacing_deg: number
): Promise<string | null> {
  const supabase = getSupabase();
  const latRounded = Math.round(lat * 1e5) / 1e5;
  const lngRounded = Math.round(lng * 1e5) / 1e5;

  const { data: existing } = await supabase
    .from("query_points")
    .select("id")
    .eq("lat", latRounded)
    .eq("lng", lngRounded)
    .single();

  if (existing) return null;

  const { data, error } = await supabase
    .from("query_points")
    .insert({ lat: latRounded, lng: lngRounded, spacing_deg })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return null; // unique violation
    throw error;
  }
  return data!.id;
}

export async function getNextPendingQueryPoint(): Promise<QueryPointRow | null> {
  const { data, error } = await getSupabase()
    .from("query_points")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(1)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    throw error;
  }
  return data as QueryPointRow;
}

export async function insertStoreObservation(
  storeId: string,
  queryPointId: string
): Promise<void> {
  const { error } = await getSupabase()
    .from("store_observations")
    .upsert(
      { store_id: storeId, query_point_id: queryPointId },
      { onConflict: "store_id,query_point_id" }
    );
  if (error) throw error;
}

export async function getStoresForClassification(
  limit = 500
): Promise<StoreRow[]> {
  const { data, error } = await getSupabase()
    .from("stores")
    .select("*")
    .or("confidence.lt.0.6,business_type.eq.other,confidence.is.null,business_type.is.null")
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as StoreRow[];
}

export async function updateStoreClassification(
  id: string,
  classification: {
    business_type: string;
    confidence: number;
    notes?: string;
    classification_method: string;
  }
): Promise<void> {
  const { error } = await getSupabase()
    .from("stores")
    .update(classification)
    .eq("id", id);
  if (error) throw error;
}

export async function getAllStores(): Promise<StoreRow[]> {
  const { data, error } = await getSupabase()
    .from("stores")
    .select("*")
    .order("first_seen_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as StoreRow[];
}

export async function getStoreCountByNameNormalized(): Promise<
  Map<string, number>
> {
  const { data, error } = await getSupabase()
    .from("stores")
    .select("name_normalized");

  if (error) throw error;

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const name = (row as { name_normalized: string | null }).name_normalized ?? "";
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
}
