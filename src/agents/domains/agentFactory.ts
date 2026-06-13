import { SafeChatAnthropic as ChatAnthropic } from "../../lib/anthropicModel.js";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { HumanMessage, AIMessage, ToolMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { z } from "zod";
import type { Domain, DomainFinding, FactCheckStateType, SourceEvidence } from "../../state.js";
import { universalTools } from "../../tools/universal.js";

const findingSchema = z.object({
  domainVerdict: z.enum(["supports", "refutes", "partially-supports", "insufficient-data"]),
  confidenceScore: z.union([z.number(), z.string()]).transform((v) => Number(v)),
  summary: z.string(),
  sources: z.array(z.object({
    url: z.string(),
    title: z.string(),
    credibilityScore: z.union([z.number(), z.string()]).transform((v) => Number(v)),
    credibilityReason: z.string(),
    excerpt: z.string(),
  })),
});

export function createDomainAgent(
  domain: Domain,
  systemPrompt: string,
  domainTools: StructuredToolInterface[]
) {
  const tools = [...universalTools, ...domainTools];

  const toolMap = Object.fromEntries(tools.map((t) => [t.name, t]));

  return async function domainNode(
    state: FactCheckStateType
  ): Promise<Partial<FactCheckStateType>> {
    const relevanceWeight = state.domainWeights[domain] ?? 0;

    if (relevanceWeight < 0.1) return {};

    const cachedData = Object.entries(state.sharedCache)
      .filter(([k]) => k.startsWith(domain))
      .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
      .join("\n");

    const userPrompt = `${systemPrompt}

CLAIM TO VERIFY: "${state.statement}"
PARSED CLAIM: ${JSON.stringify(state.parsedClaim, null, 2)}
YOUR DOMAIN RELEVANCE WEIGHT: ${relevanceWeight} (higher = more central to this claim)
${cachedData ? `CACHED DATA FROM THIS RUN:\n${cachedData}` : ""}

Instructions:
1. Use your domain-specific tools to find data that supports or refutes this claim
2. Score the credibility of each source you use (0-100)
3. After gathering evidence, produce your final assessment in this exact JSON format:

FINAL_FINDING:
${JSON.stringify({
  domainVerdict: "supports|refutes|partially-supports|insufficient-data",
  confidenceScore: "0-100 (your certainty level)",
  summary: "A concise paragraph explaining what you found and WHY you believe the claim is correct/incorrect from your domain perspective",
  sources: [{
    url: "source URL",
    title: "source title",
    credibilityScore: "0-100",
    credibilityReason: "why this source is credible or not",
    excerpt: "the specific data point or quote that supports your finding"
  }]
}, null, 2)}`;

    // Manual ReAct loop — avoids createReactAgent passing top_p:-1 to the API
    const llm = new ChatAnthropic({ model: "claude-haiku-4-5-20251001", temperature: 0 }).bindTools(tools);
    const messages: BaseMessage[] = [new HumanMessage(userPrompt)];

    let content = "";
    for (let step = 0; step < 8; step++) {
      const response = await llm.invoke(messages) as AIMessage;
      messages.push(response);

      const toolCalls = response.tool_calls ?? [];
      if (toolCalls.length === 0) {
        content = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
        break;
      }

      for (const call of toolCalls) {
        const fn = toolMap[call.name] as { invoke: (args: unknown) => Promise<unknown> } | undefined;
        const result = fn ? await fn.invoke(call.args) : `Tool ${call.name} not found`;
        messages.push(new ToolMessage({ content: String(result), tool_call_id: call.id ?? call.name }));
      }
    }

    // If loop ended without a final text response, ask the agent to conclude from what it knows
    if (!content.trim()) {
      const fallbackResponse = await new ChatAnthropic({ model: "claude-haiku-4-5-20251001", temperature: 0 }).invoke([
        ...messages,
        new HumanMessage(
          `Tool calls are complete. Based on your domain expertise and any data retrieved, now produce your FINAL_FINDING in the required JSON format. If tools returned no useful data, rely on your expert knowledge to assess the claim.`
        ),
      ]) as AIMessage;
      content = typeof fallbackResponse.content === "string" ? fallbackResponse.content : JSON.stringify(fallbackResponse.content);
    }

    // Extract structured finding — handles markdown headers, code fences, blank lines
    const jsonMatch =
      content.match(/FINAL_FINDING[:\s#]*\n?\s*```(?:json)?\s*\n?(\{[\s\S]*?\})\s*\n?```/) ??
      content.match(/FINAL_FINDING[:\s#]*\s*(\{[\s\S]*?\})\s*(?:```|$)/) ??
      content.match(/(\{[\s\S]*"domainVerdict"[\s\S]*\})/);
    let finding: DomainFinding;

    if (jsonMatch) {
      try {
        const parsed = findingSchema.parse(JSON.parse(jsonMatch[1]));
        finding = {
          domain,
          domainVerdict: parsed.domainVerdict,
          confidenceScore: parsed.confidenceScore,
          summary: parsed.summary,
          sources: parsed.sources as SourceEvidence[],
          overallSourceCredibility:
            parsed.sources.length > 0
              ? Math.round(parsed.sources.reduce((s, src) => s + src.credibilityScore, 0) / parsed.sources.length)
              : 0,
        };
      } catch {
        finding = fallbackFinding(domain, content);
      }
    } else {
      finding = fallbackFinding(domain, content);
    }

    return { domainFindings: [finding] };
  };
}

function fallbackFinding(domain: Domain, rawContent: string): DomainFinding {
  return {
    domain,
    domainVerdict: "insufficient-data",
    confidenceScore: 20,
    summary: `Agent response could not be parsed. Raw output: ${rawContent.slice(0, 300)}`,
    sources: [],
    overallSourceCredibility: 0,
  };
}
