import { Router } from 'express';
import { market } from './simulator';

export const marketRouter = Router();

marketRouter.get('/symbols', (_req, res) => {
  res.json({ symbols: market.symbols() });
});

marketRouter.get('/quote/:symbol', (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const price = market.getPrice(symbol);
  if (price === undefined) return res.status(404).json({ error: 'unknown symbol' });
  res.json({ symbol, price, ts: Date.now() });
});

marketRouter.get('/history/:symbol', (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const limit = Math.min(600, Number(req.query.limit ?? 120));
  const history = market.getHistory(symbol, limit);
  if (!history.length) return res.status(404).json({ error: 'unknown symbol' });
  res.json({ symbol, history });
});
