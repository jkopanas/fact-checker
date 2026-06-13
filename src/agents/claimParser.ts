import { SafeChatAnthropic as ChatAnthropic } from "../lib/anthropicModel.js";
import { z } from "zod";
import type { FactCheckStateType, ParsedClaim } from "../state.js";

const schema = z.object({
  type: z.enum(["statistical", "factual", "causal"]),
  statement: z.string(),
  entities: z.array(z.string()),
  timeRange: z.object({
    from: z.string().nullable().optional(),
    to: z.string().nullable().optional(),
  }).nullable().optional(),
  geographicScope: z.string().nullable().optional(),
});

export async function claimParserNode(
  state: FactCheckStateType
): Promise<Partial<FactCheckStateType>> {
  const llm = new ChatAnthropic({ model: "claude-haiku-4-5-20251001", temperature: 0 });

  const response = await llm.invoke([
    {
      role: "system",
      content: `You are a claim analysis expert. Extract structured information from a statement to be fact-checked.
Respond with ONLY a valid JSON object (no markdown, no explanation) with these fields:
- type: "statistical" if it contains numbers/percentages, "causal" if it claims X caused Y, "factual" otherwise
- statement: the original statement
- entities: array of key named things (countries, organizations, people, metrics)
- timeRange: { from, to } if a specific period is mentioned (optional)
- geographicScope: region or country the claim refers to (optional)`,
    },
    {
      role: "user",
      content: `Extract structured information from this statement: "${state.statement}"`,
    },
  ]);

  const content = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
  const cleaned = content.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const parsed = schema.parse(JSON.parse(cleaned));
  return { parsedClaim: parsed as ParsedClaim };
}
