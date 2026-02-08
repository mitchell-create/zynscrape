import { request } from "undici";
import { z } from "zod";
import { config } from "./config.js";

const LlmClassificationSchema = z.object({
  business_type: z.enum([
    "smoke_shop",
    "liquor_store",
    "convenience_store",
    "national_chain",
    "other",
  ]),
  confidence: z.number().min(0).max(1),
  notes: z.string().optional(),
});

export type LlmClassification = z.infer<typeof LlmClassificationSchema>;

export async function classifyWithLlm(
  storeName: string,
  address: string,
  city: string,
  state: string
): Promise<LlmClassification> {
  const systemPrompt = `You classify retail stores. Return ONLY valid JSON in this exact format:
{"business_type": "smoke_shop"|"liquor_store"|"convenience_store"|"national_chain"|"other", "confidence": 0.0-1.0, "notes": "optional brief note"}

Business types:
- smoke_shop: tobacco, vape, cigar, hookah shops
- liquor_store: wine, spirits, liquor stores
- convenience_store: delis, groceries, markets, bodegas, convenience stores
- national_chain: known national chains (7-Eleven, Walgreens, CVS, etc.)
- other: unclear or doesn't fit above`;

  const userPrompt = `Classify this store: "${storeName}" at ${address}, ${city}, ${state}. Return JSON only.`;

  const body = JSON.stringify({
    model: config.openrouter.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.2,
  });

  const { statusCode, body: resBody } = await request(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.openrouter.apiKey}`,
      },
      body,
    }
  );

  const text = await resBody.text();

  if (statusCode !== 200) {
    throw new Error(`OpenRouter API error ${statusCode}: ${text.slice(0, 200)}`);
  }

  const json = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content =
    json.choices?.[0]?.message?.content?.trim() ?? "";

  const jsonMatch = content.match(/\{[\s\S]*\}/);
  const jsonStr = jsonMatch ? jsonMatch[0] : content;

  try {
    const parsed = JSON.parse(jsonStr) as unknown;
    return LlmClassificationSchema.parse(parsed);
  } catch {
    const retryPrompt = `Return ONLY this JSON, nothing else: {"business_type":"other","confidence":0.5,"notes":"parse failed"}`;
    const retryBody = JSON.stringify({
      model: config.openrouter.model,
      messages: [
        { role: "system", content: "Return JSON only. No other text." },
        { role: "user", content: retryPrompt },
      ],
      temperature: 0.1,
    });

    const { body: retryResBody } = await request(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.openrouter.apiKey}`,
        },
        body: retryBody,
      }
    );

    const retryText = await retryResBody.text();
    const retryJson = JSON.parse(retryText) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const retryContent = retryJson.choices?.[0]?.message?.content?.trim() ?? "";
    const retryMatch = retryContent.match(/\{[\s\S]*\}/);
    const retryJsonStr = retryMatch ? retryMatch[0] : retryContent;
    const retryParsed = JSON.parse(retryJsonStr) as unknown;
    return LlmClassificationSchema.parse(retryParsed);
  }
}
