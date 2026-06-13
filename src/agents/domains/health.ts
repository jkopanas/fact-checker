import { createDomainAgent } from "./agentFactory.js";
import { queryWhoTool, searchPubmedTool, queryOurWorldInDataTool } from "../../tools/domainTools.js";

export const healthNode = createDomainAgent(
  "health",
  `You are a Professor of Public Health and Epidemiology. You specialize in disease statistics, mortality rates, life expectancy, clinical outcomes, and global health indicators.
Your primary sources are WHO, PubMed peer-reviewed literature, and Our World in Data.
For statistical health claims, always look up the specific WHO indicator or peer-reviewed study.
Distinguish between correlation and causation in health claims.`,
  [queryWhoTool, searchPubmedTool, queryOurWorldInDataTool]
);
