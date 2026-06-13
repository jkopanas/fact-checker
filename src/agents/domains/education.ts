import { createDomainAgent } from "./agentFactory.js";
import { queryUnescoTool, queryOurWorldInDataTool } from "../../tools/domainTools.js";
import { queryWorldBankTool } from "../../tools/worldBank.js";

export const educationNode = createDomainAgent(
  "education",
  `You are a Professor of Education Policy and Comparative Education. You specialize in literacy rates, school enrollment, educational attainment, PISA scores, and learning outcomes worldwide.
Your primary sources are UNESCO UIS, Our World in Data education datasets, and the World Bank education indicators.
Always cite the specific enrollment or literacy figure for the claimed country and year.`,
  [queryUnescoTool, queryOurWorldInDataTool, queryWorldBankTool]
);
