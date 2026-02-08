-- ZYN Store Locator Pipeline Schema
-- Run this migration in your Supabase SQL editor

-- Stores table: deduplicated by source + fingerprint
CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'zyn',
  name text,
  address1 text,
  address2 text,
  city text,
  state text,
  zip text,
  phone text,
  latitude double precision,
  longitude double precision,
  tobacconist int,
  fingerprint text NOT NULL,
  name_normalized text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  business_type text,
  size_tier text,
  campaign_bucket text,
  classification_method text,
  confidence double precision,
  notes text,
  CONSTRAINT stores_source_fingerprint_unique UNIQUE (source, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_stores_fingerprint ON stores (fingerprint);
CREATE INDEX IF NOT EXISTS idx_stores_name_normalized ON stores (name_normalized) WHERE name_normalized IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stores_business_type ON stores (business_type);
CREATE INDEX IF NOT EXISTS idx_stores_campaign_bucket ON stores (campaign_bucket);

-- Query points: tracks geo-sweep grid points
CREATE TABLE IF NOT EXISTS query_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  spacing_deg double precision NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'done', 'error')),
  times_run int NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  returned_count int,
  new_store_count int,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_query_points_status ON query_points (status);
-- Dedupe by lat/lng rounded to 5 decimals (app also checks before insert)
CREATE UNIQUE INDEX IF NOT EXISTS idx_query_points_lat_lng ON query_points (
  (round(lat::numeric, 5)),
  (round(lng::numeric, 5))
);

-- Store observations: links stores to query points (optional but useful for traceability)
CREATE TABLE IF NOT EXISTS store_observations (
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  query_point_id uuid NOT NULL REFERENCES query_points(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, query_point_id)
);

CREATE INDEX IF NOT EXISTS idx_store_observations_query_point ON store_observations (query_point_id);
