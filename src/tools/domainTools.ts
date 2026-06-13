import { tool } from "@langchain/core/tools";
import { z } from "zod";

// WHO Global Health Observatory
export const queryWhoTool = tool(
  async ({ indicator, country, year }: { indicator: string; country?: string; year?: string }) => {
    const base = "https://ghoapi.azureedge.net/api";
    const filter = [
      country ? `SpatialDim eq '${country}'` : null,
      year ? `TimeDim eq ${year}` : null,
    ].filter(Boolean).join(" and ");

    const url = `${base}/${indicator}${filter ? `?$filter=${encodeURIComponent(filter)}&$top=5` : "?$top=5"}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return JSON.stringify({ error: `WHO API error: ${res.status}` });
      const data = await res.json() as { value: { SpatialDim: string; TimeDim: number; NumericValue: number }[] };
      return JSON.stringify({ indicator, source: "WHO GHO", url, results: data.value?.slice(0, 5) ?? [] });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "query_who",
    description: "Query WHO Global Health Observatory for health statistics. Common indicators: WHOSIS_000001 (life expectancy), SA_0000001688 (alcohol), MDG_0000000001 (under-5 mortality).",
    schema: z.object({
      indicator: z.string().describe("WHO indicator code"),
      country: z.string().optional().describe("ISO 3-letter country code, e.g. USA, GBR"),
      year: z.string().optional().describe("4-digit year, e.g. '2022'"),
    }),
  }
);

// PubMed / NCBI
export const searchPubmedTool = tool(
  async ({ query, maxResults }: { query: string; maxResults?: number }) => {
    const limit = maxResults ?? 3;
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${limit}&retmode=json`;
    try {
      const searchRes = await fetch(searchUrl);
      const searchData = await searchRes.json() as { esearchresult: { idlist: string[] } };
      const ids = searchData.esearchresult.idlist;
      if (!ids.length) return JSON.stringify({ results: [], message: "No PubMed results found" });

      const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(",")}&retmode=json`;
      const summaryRes = await fetch(summaryUrl);
      const summaryData = await summaryRes.json() as { result: Record<string, { title: string; authors: { name: string }[]; pubdate: string; source: string }> };

      const results = ids.map((id) => {
        const r = summaryData.result[id];
        return {
          pmid: id,
          title: r?.title,
          authors: r?.authors?.slice(0, 3).map((a) => a.name),
          pubdate: r?.pubdate,
          journal: r?.source,
          url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        };
      });

      return JSON.stringify({ query, source: "PubMed/NCBI", results });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "search_pubmed",
    description: "Search PubMed for peer-reviewed medical/scientific papers. Returns paper titles, authors, and URLs.",
    schema: z.object({
      query: z.string().describe("Search query for medical/scientific literature"),
      maxResults: z.number().optional().describe("Maximum number of results (default 3)"),
    }),
  }
);

// Semantic Scholar
export const searchSemanticScholarTool = tool(
  async ({ query, maxResults }: { query: string; maxResults?: number }) => {
    const limit = maxResults ?? 3;
    const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${limit}&fields=title,authors,year,citationCount,url,abstract`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": "fact-checker-research/1.0" } });
      if (!res.ok) return JSON.stringify({ error: `Semantic Scholar error: ${res.status}` });
      const data = await res.json() as { data: { title: string; authors: { name: string }[]; year: number; citationCount: number; url: string; abstract: string }[] };
      const results = (data.data ?? []).map((p) => ({
        title: p.title,
        authors: p.authors?.slice(0, 3).map((a) => a.name),
        year: p.year,
        citations: p.citationCount,
        url: p.url,
        abstract: p.abstract?.slice(0, 200),
      }));
      return JSON.stringify({ query, source: "Semantic Scholar", results });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "search_semantic_scholar",
    description: "Search Semantic Scholar for academic papers. Good for scientific and technology claims. Returns citation counts which indicate paper credibility.",
    schema: z.object({
      query: z.string().describe("Academic paper search query"),
      maxResults: z.number().optional().describe("Maximum results (default 3)"),
    }),
  }
);

// Our World in Data (CSV endpoint)
export const queryOurWorldInDataTool = tool(
  async ({ metric, country }: { metric: string; country?: string }) => {
    const url = `https://ourworldindata.org/grapher/${metric}.csv${country ? `?country=${encodeURIComponent(country)}` : ""}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return JSON.stringify({ error: `Our World in Data error: ${res.status}`, hint: "Try a different metric slug from ourworldindata.org" });
      const text = await res.text();
      const lines = text.split("\n").filter(Boolean);
      const headers = lines[0].split(",");
      const rows = lines.slice(1, 6).map((l) => {
        const vals = l.split(",");
        return Object.fromEntries(headers.map((h, i) => [h, vals[i]]));
      });
      return JSON.stringify({ metric, source: "Our World in Data", url, recentData: rows });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "query_ourworldindata",
    description: "Query Our World in Data for curated cross-domain statistics. Use metric slugs from ourworldindata.org URLs, e.g. 'co2-emissions-per-capita', 'life-expectancy', 'literacy-rate'.",
    schema: z.object({
      metric: z.string().describe("Our World in Data metric slug from the URL"),
      country: z.string().optional().describe("Country name, e.g. 'United States'"),
    }),
  }
);

// FRED (Federal Reserve Economic Data)
export const queryFredTool = tool(
  async ({ seriesId, observationStart }: { seriesId: string; observationStart?: string }) => {
    const apiKey = process.env.FRED_API_KEY ?? "";
    if (!apiKey) return JSON.stringify({ error: "FRED_API_KEY not set", hint: "Get a free key at fred.stlouisfed.org" });

    const start = observationStart ?? "2018-01-01";
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${seriesId}&observation_start=${start}&sort_order=desc&limit=5&file_type=json&api_key=${apiKey}`;
    try {
      const res = await fetch(url);
      if (!res.ok) return JSON.stringify({ error: `FRED API error: ${res.status}` });
      const data = await res.json() as { observations: { date: string; value: string }[] };
      return JSON.stringify({
        seriesId,
        source: "FRED - Federal Reserve Bank of St. Louis",
        url: `https://fred.stlouisfed.org/series/${seriesId}`,
        recentObservations: data.observations,
      });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "query_fred",
    description: "Query FRED for US economic time series. Common series: GDP (gross domestic product), UNRATE (unemployment rate), CPIAUCSL (CPI/inflation), FEDFUNDS (federal funds rate).",
    schema: z.object({
      seriesId: z.string().describe("FRED series ID, e.g. 'GDP', 'UNRATE', 'CPIAUCSL'"),
      observationStart: z.string().optional().describe("Start date YYYY-MM-DD (default 2018-01-01)"),
    }),
  }
);

// UNESCO (UIS Stats)
export const queryUnescoTool = tool(
  async ({ indicator, country }: { indicator: string; country?: string }) => {
    const countryPart = country ? `/country/${country}` : "";
    const url = `https://api.uis.unesco.org/sdmx/rest/data/UNESCO,${indicator},1.0/${countryPart}?format=json&startPeriod=2015&endPeriod=2023`;
    try {
      const res = await fetch(url, { headers: { "Accept": "application/json" } });
      if (!res.ok) return JSON.stringify({ error: `UNESCO API error: ${res.status}`, hint: "Check indicator code at data.uis.unesco.org" });
      const text = await res.text();
      return JSON.stringify({ indicator, country, source: "UNESCO UIS", raw: text.slice(0, 500) });
    } catch (e) {
      return JSON.stringify({ error: String(e) });
    }
  },
  {
    name: "query_unesco",
    description: "Query UNESCO Institute for Statistics for education data. Indicators include literacy rates, enrollment ratios, years of schooling.",
    schema: z.object({
      indicator: z.string().describe("UNESCO indicator code"),
      country: z.string().optional().describe("ISO 3-letter country code"),
    }),
  }
);
