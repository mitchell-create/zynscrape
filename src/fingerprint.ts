/**
 * Normalize and fingerprint stores for deduplication.
 * fingerprint = UPPER(TRIM(address1)) || '|' || UPPER(TRIM(zip)) || '|' || UPPER(TRIM(state))
 */

export function normalizeName(name: string | null | undefined): string {
  if (!name || typeof name !== "string") return "";
  return name
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function createFingerprint(
  address1: string | null | undefined,
  zip: string | null | undefined,
  state: string | null | undefined
): string {
  const a = (address1 ?? "").toString().toUpperCase().trim();
  const z = (zip ?? "").toString().toUpperCase().trim();
  const s = (state ?? "").toString().toUpperCase().trim();
  return `${a}|${z}|${s}`;
}
