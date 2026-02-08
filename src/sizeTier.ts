/**
 * Size tier: independent | small_chain | regional_chain | national_chain
 * Based on count of stores with same normalized name.
 */

export type SizeTier = "independent" | "small_chain" | "regional_chain" | "national_chain";

export function computeSizeTier(
  count: number,
  isKnownNationalBrand: boolean
): SizeTier {
  if (isKnownNationalBrand || count > 100) return "national_chain";
  if (count >= 11) return "regional_chain";
  if (count >= 2) return "small_chain";
  return "independent";
}
