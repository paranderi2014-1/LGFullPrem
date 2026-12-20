/**
 * LexIA Paraguay — API Backend
 * Endpoints:
 *   GET  /api/health
 *   GET  /api/search?q=&limit=
 *   GET  /api/instrument/:id?title=
 *   POST /api/chat          { message, history?, includeExcerpt? }
 *   POST /api/plazo         { startDate, days, mode, excludeStart? }
 *   GET  /api/portals
 */

import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { searchBacn, getInstrument } from "./bacn.js";
import { computeDeadline, type CountMode } from "./plazo.js";
import { handleChat, OFFICIAL_PORTALS } from "./chat.js";

const app = new Hono();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/", (c) =>
  c.json({
    name: "LexIA Paraguay API",
    version: "1.0.0",
    status: "ok",
    endpoints: [
      "GET /api/health",
      "GET /api/search?q=",
      "GET /api/instrument/:id",
      "POST /api/chat",
      "POST /api/plazo",
      "GET /api/portals",
    ],
  })
);

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    time: new Date().toISOString(),
    grokConfigured: Boolean(process.env.XAI_API_KEY || process.env.GROK_API_KEY),
  })
);

app.get("/api/search", async (c) => {
  const q = c.req.query("q") || "";
  const limit = Math.min(Number(c.req.query("limit") || 12), 25);
  const result = await searchBacn(q, limit);
  if (!result.ok) return c.json(result, 502);
  return c.json(result);
});

app.get("/api/instrument/:id", async (c) => {
  const id = c.req.param("id");
  const title = c.req.query("title") || undefined;
  const result = await getInstrument(id, title);
  if (!result.ok) return c.json(result, 404);
  return c.json(result);
});

app.post("/api/chat", async (c) => {
  let body: { message?: string; history?: unknown; includeExcerpt?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: "JSON inválido" }, 400);
  }
  if (!body.message || typeof body.message !== "string") {
    return c.json({ ok: false, error: "Campo message requerido" }, 400);
  }
  const result = await handleChat({
    message: body.message,
    includeExcerpt: body.includeExcerpt,
  });
  if (!result.ok) return c.json(result, 400);
  return c.json(result);
});

app.post("/api/plazo", async (c) => {
  let body: {
    startDate?: string;
    days?: number;
    mode?: CountMode;
    excludeStart?: boolean;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: "JSON inválido" }, 400);
  }
  try {
    const result = computeDeadline({
      startDate: body.startDate || "",
      days: Number(body.days),
      mode: body.mode === "corridos" ? "corridos" : "habiles",
      excludeStart: body.excludeStart !== false,
    });
    return c.json({ ok: true, data: result });
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : "Error de cálculo" },
      400
    );
  }
});

app.get("/api/portals", (c) => c.json({ ok: true, portals: OFFICIAL_PORTALS }));

const port = Number(process.env.PORT || 8787);

console.log(`LexIA API escuchando en http://127.0.0.1:${port}`);
serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });
