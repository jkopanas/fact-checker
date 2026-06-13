import { SafeChatAnthropic as ChatAnthropic } from "../lib/anthropicModel.js";
import { z } from "zod";
import type { Domain, FactCheckStateType } from "../state.js";

const schema = z.object({
  domainWeights: z.object({
    economics: z.number().min(0).max(1).optional(),
    health: z.number().min(0).max(1).optional(),
    education: z.number().min(0).max(1).optional(),
    environment: z.number().min(0).max(1).optional(),
    demographics: z.number().min(0).max(1).optional(),
    science: z.number().min(0).max(1).optional(),
  }),
  reasoning: z.string(),
});

const DOMAIN_DESCRIPTIONS: Record<Domain, string> = {
  economics: "GDP, inflation, trade, employment, markets, fiscal/monetary policy",
  health: "disease, mortality, life expectancy, public health, medicine, clinical outcomes",
  education: "literacy, school enrollment, attainment, PISA, educational outcomes",
  environment: "climate, CO₂, temperature, deforestation, energy, pollution",
  demographics: "population, poverty, inequality, migration, social indicators",
  science: "scientific research findings, technology, patents, peer-reviewed studies",
};

export async function orchestratorNode(
  state: FactCheckStateType
): Promise<Partial<FactCheckStateType>> {
  const llm = new ChatAnthropic({ model: "claude-sonnet-4-6", temperature: 0 });
  const domainList = Object.entries(DOMAIN_DESCRIPTIONS)
    .map(([d, desc]) => `- ${d}: ${desc}`)
    .join("\n");

  const response = await llm.invoke([
    {
      role: "system",
      content: `You are a fact-checking orchestrator. Given a claim, assign relevance weights (0.0–1.0) to each specialist domain.
Only assign weight > 0 to domains that are genuinely relevant to verifying the claim.
A weight of 0.9+ means this domain is central; 0.3–0.5 means it offers useful context; 0 means not relevant.
Respond with ONLY a valid JSON object (no markdown, no explanation) with fields: domainWeights (object with domain keys) and reasoning (string).

Available domains:
${domainList}`,
    },
    {
      role: "user",
      content: `Statement: "${state.statement}"
Parsed claim: ${JSON.stringify(state.parsedClaim, null, 2)}

Assign relevance weights for each domain to verify this claim.`,
    },
  ]);

  const content = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
  const cleaned = content.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const result = schema.parse(JSON.parse(cleaned));

  const weights: Partial<Record<Domain, number>> = {};
  for (const [domain, weight] of Object.entries(result.domainWeights)) {
    if (typeof weight === "number" && weight > 0) {
      weights[domain as Domain] = weight;
    }
  }

  return { domainWeights: weights };
}

export function getActiveDomains(state: FactCheckStateType): Domain[] {
  return (Object.entries(state.domainWeights) as [Domain, number][])
    .filter(([, w]) => w > 0.1)
    .sort(([, a], [, b]) => b - a)
    .map(([d]) => d);
}
