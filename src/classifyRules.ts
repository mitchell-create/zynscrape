/**
 * Rule-based classification for stores.
 * business_type: smoke_shop | liquor_store | convenience_store | national_chain | other
 */

const SMOKE_KEYWORDS = /\b(SMOKE|TOBACCO|VAPE|CIGAR|SHISHA)\b/i;
const LIQUOR_KEYWORDS = /\b(LIQUOR|WINE|SPIRITS)\b/i;
const CONVENIENCE_KEYWORDS =
  /\b(DELI|GROCERY|CONVENIENCE|MARKET|NEWS|BODEGA|MINI MART|MART)\b/i;

const NATIONAL_CHAINS = [
  "7-ELEVEN",
  "7-ELEVEN ",
  "WALGREENS",
  "CVS",
  "RITE AID",
  "CIRCLE K",
  "SHEETZ",
  "WAWA",
  "RACETRAC",
  "RACE TRAC",
  "QUIKTRIP",
  "QUIK TRIP",
  "SPEEDWAY",
  "MURPHY USA",
  "CASEY'S",
  "LOVE'S",
  "PILOT",
  "FLYING J",
  "BUC-EE",
  "BUCEE",
  "KUM & GO",
  "KUM AND GO",
  "CFN",
  "AMPM",
  "EXXON",
  "MOBIL",
  "SHELL",
  "BP ",
  "CHEVRON",
  "TEXACO",
  "SUNOCO",
  "PHILLIPS 66",
  "MARATHON",
  "CITGO",
  "VALERO",
  "DOLLAR GENERAL",
  "DOLLAR TREE",
  "FAMILY DOLLAR",
  "WALMART",
  "TARGET",
  "KROGER",
  "SAFEWAY",
  "ALBERTSONS",
  "PUBLIX",
  "H-E-B",
  "MEIJER",
  "COSTCO",
  "SAM'S CLUB",
  "BJ'S",
];

function isNationalChain(nameNorm: string): boolean {
  const upper = nameNorm.toUpperCase();
  return NATIONAL_CHAINS.some((chain) => upper.includes(chain.trim()));
}

export type ClassificationResult = {
  business_type: "smoke_shop" | "liquor_store" | "convenience_store" | "national_chain" | "other";
  confidence: number;
  classification_method: "rules";
};

export function classifyByRules(
  name: string | null | undefined,
  tobacconist: number | null | undefined
): ClassificationResult {
  const nameNorm = (name ?? "").toString().toUpperCase().trim();
  const isTobacconist = tobacconist === 1;

  if (isTobacconist || SMOKE_KEYWORDS.test(nameNorm)) {
    return {
      business_type: "smoke_shop",
      confidence: isTobacconist ? 0.95 : 0.9,
      classification_method: "rules",
    };
  }

  if (LIQUOR_KEYWORDS.test(nameNorm)) {
    return {
      business_type: "liquor_store",
      confidence: 0.85,
      classification_method: "rules",
    };
  }

  if (CONVENIENCE_KEYWORDS.test(nameNorm)) {
    return {
      business_type: "convenience_store",
      confidence: 0.75,
      classification_method: "rules",
    };
  }

  if (isNationalChain(nameNorm)) {
    return {
      business_type: "national_chain",
      confidence: 0.9,
      classification_method: "rules",
    };
  }

  return {
    business_type: "other",
    confidence: 0.3,
    classification_method: "rules",
  };
}

export function needsLlmClassification(result: ClassificationResult): boolean {
  return result.confidence < 0.6 || result.business_type === "other";
}
