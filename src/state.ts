import { Annotation } from "@langchain/langgraph";

export type Domain =
  | "economics"
  | "health"
  | "education"
  | "environment"
  | "demographics"
  | "science";

export type ClaimType = "statistical" | "factual" | "causal";

export type ParsedClaim = {
  type: ClaimType;
  statement: string;
  entities: string[];
  timeRange?: { from?: string | null; to?: string | null } | null;
  geographicScope?: string | null;
};

export type SourceEvidence = {
  url: string;
  title: string;
  credibilityScore: number;
  credibilityReason: string;
  excerpt: string;
};

export type DomainVerdict =
  | "supports"
  | "refutes"
  | "partially-supports"
  | "insufficient-data";

export type DomainFinding = {
  domain: Domain;
  domainVerdict: DomainVerdict;
  confidenceScore: number;
  summary: string;
  sources: SourceEvidence[];
  overallSourceCredibility: number;
};

export type FinalVerdict =
  | "true"
  | "false"
  | "partially-true"
  | "unverifiable";

export type FactCheckResult = {
  verdict: FinalVerdict;
  overallConfidence: number;
  summary: string;
  domainFindings: DomainFinding[];
  caveats: string[];
};

export const FactCheckState = Annotation.Root({
  statement: Annotation<string>,
  parsedClaim: Annotation<ParsedClaim>,
  domainWeights: Annotation<Partial<Record<Domain, number>>>,
  sharedCache: Annotation<Record<string, unknown>>({
    reducer: (existing, updates) => ({ ...existing, ...updates }),
    default: () => ({}),
  }),
  domainFindings: Annotation<DomainFinding[]>({
    reducer: (existing, incoming) => [...existing, ...incoming],
    default: () => [],
  }),
  result: Annotation<FactCheckResult>,
});

export type FactCheckStateType = typeof FactCheckState.State;
