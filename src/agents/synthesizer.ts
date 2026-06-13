import { SafeChatAnthropic as ChatAnthropic } from "../lib/anthropicModel.js";
import { z } from "zod";
import type { FactCheckStateType, FactCheckResult } from "../state.js";

const schema = z.object({
  verdict: z.enum(["true", "false", "partially-true", "unverifiable"]),
  overallConfidence: z.number().min(0).max(100),
  summary: z.string(),
  caveats: z.array(z.string()),
});

export async function synthesizerNode(
  state: FactCheckStateType
): Promise<Partial<FactCheckStateType>> {
  const { statement, parsedClaim, domainWeights, domainFindings } = state;

  if (domainFindings.length === 0) {
    const result: FactCheckResult = {
      verdict: "unverifiable",
      overallConfidence: 0,
      summary: "No domain agents produced findings for this claim.",
      domainFindings: [],
      caveats: ["No relevant domain data was available to verify this claim."],
    };
    return { result };
  }

  const findingsSummary = domainFindings
    .map((f) => `
DOMAIN: ${f.domain} (weight: ${domainWeights[f.domain] ?? 0})
Verdict: ${f.domainVerdict} | Confidence: ${f.confidenceScore}/100 | Source credibility: ${f.overallSourceCredibility}/100
Summary: ${f.summary}
Sources: ${f.sources.map((s) => `[${s.title}](${s.url}) — "${s.excerpt}"`).join("; ")}`)
    .join("\n---");

  const llm = new ChatAnthropic({ model: "claude-sonnet-4-6", temperature: 0 });

  const response = await llm.invoke([
    {
      role: "system",
      content: `You are a senior fact-checking editor. You receive findings from multiple specialist domain agents and must produce a final verdict.

Rules:
- "true": the claim is well-supported by evidence across relevant domains
- "false": the claim is clearly contradicted by evidence
- "partially-true": the claim has elements of truth but is misleading, imprecise, or only partly correct
- "unverifiable": insufficient reliable data exists to reach a conclusion

Weight domain findings by their relevance weight (higher weight = more central to the claim).
caveats: note time periods, geographic limitations, data gaps, or important nuances.

Respond with ONLY a valid JSON object (no markdown) with fields: verdict, overallConfidence (0-100), summary (string), caveats (array of strings).`,
    },
    {
      role: "user",
      content: `STATEMENT: "${statement}"
PARSED CLAIM: ${JSON.stringify(parsedClaim, null, 2)}

DOMAIN FINDINGS:
${findingsSummary}

Produce the final fact-check verdict.`,
    },
  ]);

  const content = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
  const cleaned = content.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const synthesis = schema.parse(JSON.parse(cleaned));

  const totalWeight = domainFindings.reduce((s, f) => s + (domainWeights[f.domain] ?? 0.5), 0);
  const weightedConfidence = totalWeight > 0
    ? Math.round(
        domainFindings.reduce(
          (s, f) => s + f.confidenceScore * (domainWeights[f.domain] ?? 0.5),
          0
        ) / totalWeight
      )
    : synthesis.overallConfidence;

  const result: FactCheckResult = {
    verdict: synthesis.verdict,
    overallConfidence: weightedConfidence,
    summary: synthesis.summary,
    domainFindings,
    caveats: synthesis.caveats,
  };

  return { result };
}
