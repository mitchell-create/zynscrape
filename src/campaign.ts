/**
 * Campaign bucket assignment: A | B | C | D
 */

import type { SizeTier } from "./sizeTier.js";

type BusinessType =
  | "smoke_shop"
  | "liquor_store"
  | "convenience_store"
  | "national_chain"
  | "other";

export type CampaignBucket = "A" | "B" | "C" | "D";

export function assignCampaignBucket(
  businessType: BusinessType,
  sizeTier: SizeTier,
  tobacconist: number | null | undefined
): CampaignBucket {
  const isTobacconist = tobacconist === 1;

  if (sizeTier === "national_chain") return "D";

  if (sizeTier === "small_chain" || sizeTier === "regional_chain") return "C";

  if (businessType === "smoke_shop" || isTobacconist) return "A";

  if (
    (businessType === "convenience_store" || businessType === "liquor_store") &&
    !isTobacconist
  ) {
    return "B";
  }

  return "B";
}
