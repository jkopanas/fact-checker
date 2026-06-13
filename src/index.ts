import { setMaxListeners } from "events";
setMaxListeners(50);
import express from "express";
import { factCheckGraph } from "./graph.js";

const app = express();
app.use(express.json());

app.post("/fact-check", async (req, res) => {
  const { statement } = req.body as { statement?: string };

  if (!statement || typeof statement !== "string" || statement.trim().length < 5) {
    res.status(400).json({ error: "statement is required and must be at least 5 characters" });
    return;
  }

  try {
    const result = await factCheckGraph.invoke({
      statement: statement.trim(),
      parsedClaim: undefined as never,
      domainWeights: {},
      sharedCache: {},
      domainFindings: [],
      result: undefined as never,
    });

    res.json(result.result);
  } catch (err) {
    console.error("Fact-check error:", err);
    res.status(500).json({ error: "Internal error during fact-checking", detail: String(err) });
  }
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Fact-checker API running on http://localhost:${PORT}`));
