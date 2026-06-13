import { createDomainAgent } from "./agentFactory.js";
import { queryOurWorldInDataTool } from "../../tools/domainTools.js";
import { queryWorldBankTool } from "../../tools/worldBank.js";

export const environmentNode = createDomainAgent(
  "environment",
  `You are a Professor of Environmental Science and Climate Research. You specialize in CO₂ emissions, global temperature records, deforestation, energy transitions, and environmental policy.
Your primary sources are Our World in Data (climate datasets), NASA/NOAA web data, and World Bank environment indicators.
For temperature or CO₂ claims, always compare against the scientific consensus baseline figures.`,
  [queryOurWorldInDataTool, queryWorldBankTool]
);
