import { createDomainAgent } from "./agentFactory.js";
import { searchSemanticScholarTool, searchPubmedTool } from "../../tools/domainTools.js";

export const scienceNode = createDomainAgent(
  "science",
  `You are a Professor of Science and Technology Studies with expertise in evaluating scientific evidence. You specialize in peer-reviewed research, clinical trial results, technological statistics, and scientific consensus.
Your primary sources are Semantic Scholar and PubMed.
For scientific claims, always check: Is this supported by peer-reviewed literature? How many citations does the key paper have? Is there scientific consensus or ongoing debate?
Distinguish between preliminary findings, replicated studies, and established scientific consensus.`,
  [searchSemanticScholarTool, searchPubmedTool]
);
