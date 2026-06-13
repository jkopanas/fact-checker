import { StateGraph, Send } from "@langchain/langgraph";
import { FactCheckState } from "./state.js";
import type { Domain, FactCheckStateType } from "./state.js";
import { claimParserNode } from "./agents/claimParser.js";
import { orchestratorNode, getActiveDomains } from "./agents/orchestrator.js";
import { economicsNode } from "./agents/domains/economics.js";
import { healthNode } from "./agents/domains/health.js";
import { educationNode } from "./agents/domains/education.js";
import { environmentNode } from "./agents/domains/environment.js";
import { demographicsNode } from "./agents/domains/demographics.js";
import { scienceNode } from "./agents/domains/science.js";
import { synthesizerNode } from "./agents/synthesizer.js";

const DOMAIN_NODES: Record<Domain, (state: FactCheckStateType) => Promise<Partial<FactCheckStateType>>> = {
  economics: economicsNode,
  health: healthNode,
  education: educationNode,
  environment: environmentNode,
  demographics: demographicsNode,
  science: scienceNode,
};

// Fan-out: fire relevant domain agents in parallel using Send
function routeToDomains(state: FactCheckStateType): Send[] {
  const activeDomains = getActiveDomains(state);
  return activeDomains.map((domain) => new Send(domain, state));
}

const graph = new StateGraph(FactCheckState)
  .addNode("claimParser", claimParserNode)
  .addNode("orchestrator", orchestratorNode)
  .addNode("economics", DOMAIN_NODES.economics)
  .addNode("health", DOMAIN_NODES.health)
  .addNode("education", DOMAIN_NODES.education)
  .addNode("environment", DOMAIN_NODES.environment)
  .addNode("demographics", DOMAIN_NODES.demographics)
  .addNode("science", DOMAIN_NODES.science)
  .addNode("synthesizer", synthesizerNode)
  .addEdge("__start__", "claimParser")
  .addEdge("claimParser", "orchestrator")
  .addConditionalEdges("orchestrator", routeToDomains, [
    "economics", "health", "education", "environment", "demographics", "science",
  ])
  .addEdge("economics", "synthesizer")
  .addEdge("health", "synthesizer")
  .addEdge("education", "synthesizer")
  .addEdge("environment", "synthesizer")
  .addEdge("demographics", "synthesizer")
  .addEdge("science", "synthesizer")
  .addEdge("synthesizer", "__end__");

export const factCheckGraph = graph.compile();
