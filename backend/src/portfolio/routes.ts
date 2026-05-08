import { Router } from 'express';
import { z } from 'zod';
import { db, HoldingRow } from '../db';
import { authMiddleware, AuthedRequest } from '../auth';
import { market } from '../market/simulator';

export const portfolioRouter = Router();
portfolioRouter.use(authMiddleware);

portfolioRouter.get('/', (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM holdings WHERE user_id = ?')
    .all(req.userId!) as HoldingRow[];
  let totalValue = 0;
  let totalCost = 0;
  const positions = rows.map(h => {
    const price = market.getPrice(h.symbol) ?? h.avg_cost;
    const value = price * h.quantity;
    const cost = h.avg_cost * h.quantity;
    totalValue += value;
    totalCost += cost;
    return {
      id: h.id,
      symbol: h.symbol,
      quantity: h.quantity,
      avgCost: h.avg_cost,
      price,
      value,
      pnl: value - cost,
      pnlPct: cost ? ((value - cost) / cost) * 100 : 0,
    };
  });
  res.json({
    positions,
    totals: {
      value: totalValue,
      cost: totalCost,
      pnl: totalValue - totalCost,
      pnlPct: totalCost ? ((totalValue - totalCost) / totalCost) * 100 : 0,
    },
  });
});

const upsertSchema = z.object({
  symbol: z.string().min(1).max(10),
  quantity: z.number().positive(),
  avgCost: z.number().positive(),
});

portfolioRouter.post('/', (req: AuthedRequest, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { symbol, quantity, avgCost } = parsed.data;
  const sym = symbol.toUpperCase();
  if (!market.symbols().includes(sym))
    return res.status(400).json({ error: `unknown symbol ${sym}` });
  db.prepare(
    `INSERT INTO holdings (user_id, symbol, quantity, avg_cost) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, symbol) DO UPDATE SET quantity = excluded.quantity, avg_cost = excluded.avg_cost`,
  ).run(req.userId!, sym, quantity, avgCost);
  res.json({ ok: true });
});

portfolioRouter.delete('/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM holdings WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.userId!,
  );
  res.json({ ok: true });
});
