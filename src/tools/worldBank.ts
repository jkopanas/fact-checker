import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const queryWorldBankTool = tool(
  async ({ indicator, country, yearRange }: { indicator: string; country: string; yearRange?: string }) => {
    const [dateFrom, dateTo] = yearRange ? yearRange.split(":") : ["2015", "2024"];
    const url = `https://api.worldbank.org/v2/country/${country}/indicator/${indicator}?date=${dateFrom}:${dateTo}&format=json&per_page=10&mrv=5`;

    try {
      const res = await fetch(url);
      if (!res.ok) return JSON.stringify({ error: `World Bank API error: ${res.status}` });
      const data = await res.json() as [unknown, { date: string; value: number | null; country: { value: string } }[] | null];
      const records = data[1];
      if (!records) return JSON.stringify({ error: "No data found for this indicator/country" });

      const results = records
        .filter((r) => r.value !== null)
        .map((r) => ({ year: r.date, value: r.value, country: r.country.value }));

      return JSON.stringify({ indicator, country, source: "World Bank Open Data", url, results });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "query_world_bank",
    description: "Query World Bank Open Data for economic, health, or social indicators by country and year range. Common indicators: NY.GDP.MKTP.KD.ZG (GDP growth), SP.POP.TOTL (population), SI.POV.DDAY (poverty).",
    schema: z.object({
      indicator: z.string().describe("World Bank indicator code, e.g. NY.GDP.MKTP.KD.ZG"),
      country: z.string().describe("ISO 2-letter country code, e.g. US, GB, WLD for world"),
      yearRange: z.string().optional().describe("Year range as 'YYYY:YYYY', e.g. '2019:2023'"),
    }),
  }
);
