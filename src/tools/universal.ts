import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const webSearchTool = tool(
  async ({ query }: { query: string }) => {
    const apiKey = process.env.BRAVE_SEARCH_API_KEY;
    if (!apiKey) return JSON.stringify({ error: "BRAVE_SEARCH_API_KEY not set", results: [] });

    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`;
    const res = await fetch(url, {
      headers: { "Accept": "application/json", "X-Subscription-Token": apiKey },
    });
    if (!res.ok) return JSON.stringify({ error: `Search failed: ${res.status}`, results: [] });

    const data = await res.json() as { web?: { results?: { title: string; url: string; description: string }[] } };
    const results = (data.web?.results ?? []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.description,
    }));
    return JSON.stringify({ results });
  },
  {
    name: "web_search",
    description: "Search the web for recent facts, statistics, or news about a claim.",
    schema: z.object({ query: z.string().describe("The search query") }),
  }
);

export const scoreCredibilityTool = tool(
  async ({ url, title }: { url: string; title?: string }) => {
    const highCredibility = [
      "who.int", "worldbank.org", "oecd.org", "ncbi.nlm.nih.gov", "pubmed",
      "nasa.gov", "noaa.gov", "un.org", "unesco.org", "irs.gov", "bls.gov",
      "federalreserve.gov", "ourworldindata.org", "nature.com", "science.org",
      "thelancet.com", "nejm.org", "semanticscholar.org", "arxiv.org",
    ];
    const mediumCredibility = [
      "reuters.com", "apnews.com", "bbc.com", "nytimes.com", "washingtonpost.com",
      "economist.com", "ft.com", "bloomberg.com", "statista.com", "pewresearch.org",
    ];

    const domain = new URL(url).hostname.replace("www.", "");
    let score = 50;
    let reason = "Unknown source — treated as general web content";

    if (highCredibility.some((d) => domain.includes(d))) {
      score = 90;
      reason = "High-credibility source: government agency, peer-reviewed journal, or established research institution";
    } else if (mediumCredibility.some((d) => domain.includes(d))) {
      score = 65;
      reason = "Medium-credibility source: established news organization or research firm";
    }

    return JSON.stringify({ url, domain, credibilityScore: score, credibilityReason: reason });
  },
  {
    name: "score_source_credibility",
    description: "Score the credibility of a source URL (0-100). Use after finding a source.",
    schema: z.object({
      url: z.string().describe("The URL to score"),
      title: z.string().optional().describe("Optional title of the source"),
    }),
  }
);

export const calculateTool = tool(
  async ({ expression }: { expression: string }) => {
    try {
      // Safe arithmetic only — no eval of arbitrary code
      const sanitized = expression.replace(/[^0-9+\-*/().\s%]/g, "");
      if (sanitized !== expression.replace(/\s/g, ""))
        return JSON.stringify({ error: "Expression contains non-arithmetic characters" });
      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${sanitized})`)() as number;
      return JSON.stringify({ expression, result });
    } catch {
      return JSON.stringify({ error: "Could not evaluate expression" });
    }
  },
  {
    name: "calculate",
    description: "Evaluate an arithmetic expression to verify numerical claims.",
    schema: z.object({ expression: z.string().describe("An arithmetic expression, e.g. '5 / 100 * 200'") }),
  }
);

export const universalTools = [webSearchTool, scoreCredibilityTool, calculateTool];
