import OpenAI from 'openai';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { authMiddleware, AuthedRequest } from '../auth';
import { market } from '../market/simulator';
import { db, HoldingRow } from '../db';

const client = config.openaiKey ? new OpenAI({ apiKey: config.openaiKey }) : null;

// Deterministic stub sentiment so the demo runs without external feeds.
// Replace with a real news + sentiment pipeline (e.g., RSS + FinBERT).
function sentimentFor(symbol: string): { score: number; label: 'bearish' | 'neutral' | 'bullish' } {
  const seed = symbol.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const score = ((seed % 100) - 50) / 100; // -0.5 .. 0.49
  const label = score > 0.15 ? 'bullish' : score < -0.15 ? 'bearish' : 'neutral';
  return { score: Number(score.toFixed(2)), label };
}

function riskFor(symbol: string): { level: 'low' | 'medium' | 'high'; reason: string } {
  const f = market.forecast(symbol);
  if (!f) return { level: 'low', reason: 'insufficient history' };
  const price = market.getPrice(symbol)!;
  const pct = (f.stdev / price) * 100;
  if (pct > 1.5) return { level: 'high', reason: `volatility ${pct.toFixed(2)}% > 1.5%` };
  if (pct > 0.7) return { level: 'medium', reason: `volatility ${pct.toFixed(2)}%` };
  return { level: 'low', reason: `volatility ${pct.toFixed(2)}% is contained` };
}

function buildContext(symbol: string) {
  const price = market.getPrice(symbol);
  const forecast = market.forecast(symbol);
  const sentiment = sentimentFor(symbol);
  const risk = riskFor(symbol);
  return { symbol, price, forecast, sentiment, risk };
}

function mockNarrative(ctx: ReturnType<typeof buildContext>, question: string): string {
  if (!ctx.price) return `No live data yet for ${ctx.symbol}. Try again in a few seconds.`;
  const f = ctx.forecast;
  const fcst = f
    ? `Short-term EWMA estimate sits at $${f.ewma.toFixed(2)} with a 2σ band of $${f.band[0].toFixed(2)}–$${f.band[1].toFixed(2)}.`
    : 'Forecast warming up.';
  return [
    `**${ctx.symbol}** is trading at **$${ctx.price.toFixed(2)}**.`,
    fcst,
    `Sentiment: **${ctx.sentiment.label}** (${ctx.sentiment.score}).`,
    `Risk: **${ctx.risk.level}** — ${ctx.risk.reason}.`,
    question ? `> _Note: this is a deterministic mock response (no OPENAI_API_KEY set). Question: "${question}"_` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function llmNarrative(ctx: ReturnType<typeof buildContext>, question: string): Promise<string> {
  if (!client) return mockNarrative(ctx, question);
  const sys = `You are a financial analyst assistant. You MUST ground every numeric claim in the provided JSON context. Do not invent prices or forecasts. Always end with: "Educational use only — not financial advice."`;
  const user = `Context (JSON):\n${JSON.stringify(ctx, null, 2)}\n\nUser question: ${question || `Summarize ${ctx.symbol}.`}`;
  try {
    const r = await client.chat.completions.create({
      model: config.openaiModel,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: user },
      ],
      temperature: 0.3,
    });
    return r.choices[0]?.message?.content?.trim() || mockNarrative(ctx, question);
  } catch (e) {
    return mockNarrative(ctx, question) + `\n\n_(LLM call failed: ${(e as Error).message})_`;
  }
}

export const aiRouter = Router();
aiRouter.use(authMiddleware);

aiRouter.get('/insight/:symbol', async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (!market.symbols().includes(symbol))
    return res.status(404).json({ error: 'unknown symbol' });
  const ctx = buildContext(symbol);
  const narrative = await llmNarrative(ctx, `Give a concise summary and outlook for ${symbol}.`);
  res.json({ context: ctx, narrative });
});

const querySchema = z.object({
  question: z.string().min(2).max(500),
  symbol: z.string().optional(),
});

// Tiny "router" agent: pick the symbol mentioned in the question if any.
function pickSymbol(question: string): string | null {
  const upper = question.toUpperCase();
  for (const s of market.symbols()) {
    if (upper.includes(s)) return s;
  }
  return null;
}

aiRouter.post('/query', async (req: AuthedRequest, res) => {
  const parsed = querySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { question } = parsed.data;
  const symbol = (parsed.data.symbol?.toUpperCase()) || pickSymbol(question) || market.symbols()[0];
  const ctx = buildContext(symbol);
  const narrative = await llmNarrative(ctx, question);
  res.json({ symbol, context: ctx, narrative });
});

aiRouter.get('/portfolio-insight', async (req: AuthedRequest, res) => {
  const holdings = db
    .prepare('SELECT * FROM holdings WHERE user_id = ?')
    .all(req.userId!) as HoldingRow[];
  if (!holdings.length) return res.json({ narrative: 'No holdings yet. Add a position to get insights.' });
  const ctxs = holdings.map(h => ({
    ...buildContext(h.symbol),
    quantity: h.quantity,
    avgCost: h.avg_cost,
  }));
  const narrative = client
    ? await llmNarrative(
        // pack all positions into one synthetic context object
        { symbol: 'PORTFOLIO', price: undefined as any, forecast: null, sentiment: { score: 0, label: 'neutral' }, risk: { level: 'low', reason: 'aggregate' }, positions: ctxs } as any,
        'Summarize this portfolio: total exposure, top risks, and one diversification suggestion. Use only the numbers given.',
      )
    : `You hold ${ctxs.length} position(s). Top risk: ${ctxs.sort((a, b) => (b.risk.level === 'high' ? 1 : 0) - (a.risk.level === 'high' ? 1 : 0))[0].symbol} (${ctxs[0].risk.level}). _(mock — set OPENAI_API_KEY)_`;
  res.json({ positions: ctxs, narrative });
});
