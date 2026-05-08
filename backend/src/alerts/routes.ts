import { Router } from 'express';
import { z } from 'zod';
import { db, AlertRow } from '../db';
import { authMiddleware, AuthedRequest } from '../auth';
import { market, Tick } from '../market/simulator';
import { broadcastToUser } from '../ws/server';

export const alertsRouter = Router();
alertsRouter.use(authMiddleware);

alertsRouter.get('/', (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId!) as AlertRow[];
  res.json({ alerts: rows });
});

const createSchema = z.object({
  symbol: z.string().min(1).max(10),
  op: z.enum(['>', '<']),
  threshold: z.number().positive(),
});

alertsRouter.post('/', (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { symbol, op, threshold } = parsed.data;
  const sym = symbol.toUpperCase();
  if (!market.symbols().includes(sym))
    return res.status(400).json({ error: `unknown symbol ${sym}` });
  const r = db
    .prepare('INSERT INTO alerts (user_id, symbol, op, threshold) VALUES (?, ?, ?, ?)')
    .run(req.userId!, sym, op, threshold);
  res.json({ id: Number(r.lastInsertRowid) });
});

alertsRouter.delete('/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM alerts WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.userId!,
  );
  res.json({ ok: true });
});

// Alert engine: subscribe once at startup. Single in-process worker; for scale,
// move this to a Redis stream consumer.
export function startAlertEngine() {
  market.on('tick', (tick: Tick) => {
    const rows = db
      .prepare('SELECT * FROM alerts WHERE symbol = ? AND triggered = 0')
      .all(tick.symbol) as AlertRow[];
    for (const a of rows) {
      const hit = a.op === '>' ? tick.price > a.threshold : tick.price < a.threshold;
      if (hit) {
        db.prepare('UPDATE alerts SET triggered = 1 WHERE id = ?').run(a.id);
        broadcastToUser(a.user_id, {
          type: 'alert',
          payload: {
            id: a.id,
            symbol: a.symbol,
            op: a.op,
            threshold: a.threshold,
            price: tick.price,
            ts: tick.ts,
          },
        });
      }
    }
  });
}
