import { createDomainAgent } from "./agentFactory.js";
import { queryOurWorldInDataTool } from "../../tools/domainTools.js";
import { queryWorldBankTool } from "../../tools/worldBank.js";

export const demographicsNode = createDomainAgent(
  "demographics",
  `You are a Professor of Demography and Sociology. You specialize in population growth, poverty rates, income inequality, migration, and social development indicators.
Your primary sources are World Bank social indicators, Our World in Data population datasets, and UN population data via web search.
For poverty or inequality claims, always look up the Gini coefficient or poverty headcount ratio from official sources.`,
  [queryOurWorldInDataTool, queryWorldBankTool]
);
