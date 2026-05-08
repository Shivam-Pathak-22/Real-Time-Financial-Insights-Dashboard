import { EventEmitter } from 'events';
import { db } from '../db';
import { config } from '../config';

export type Tick = { symbol: string; price: number; ts: number };

const SYMBOLS = [
  { symbol: 'AAPL', start: 175, vol: 0.012 },
  { symbol: 'MSFT', start: 410, vol: 0.010 },
  { symbol: 'GOOGL', start: 165, vol: 0.014 },
  { symbol: 'AMZN', start: 185, vol: 0.015 },
  { symbol: 'TSLA', start: 245, vol: 0.030 },
  { symbol: 'NVDA', start: 120, vol: 0.025 },
  { symbol: 'META', start: 500, vol: 0.018 },
  { symbol: 'JPM', start: 215, vol: 0.009 },
];

const HISTORY_CAP = 600; // ~5 min @ 500ms

class MarketSimulator extends EventEmitter {
  private prices = new Map<string, number>();
  private vols = new Map<string, number>();
  private history = new Map<string, Tick[]>();
  private timer: NodeJS.Timeout | null = null;

  constructor() {
    super();
    for (const s of SYMBOLS) {
      this.prices.set(s.symbol, s.start);
      this.vols.set(s.symbol, s.vol);
      this.history.set(s.symbol, []);
    }
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), config.tickIntervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  symbols() {
    return SYMBOLS.map(s => s.symbol);
  }

  getPrice(symbol: string): number | undefined {
    return this.prices.get(symbol);
  }

  getHistory(symbol: string, limit = 120): Tick[] {
    const h = this.history.get(symbol) ?? [];
    return h.slice(-limit);
  }

  // EWMA + recent stdev as a tiny "forecast"; the LLM is asked to interpret these
  // numbers, not invent them — that's what "grounded" means in this codebase.
  forecast(symbol: string): { ewma: number; stdev: number; band: [number, number] } | null {
    const h = this.history.get(symbol);
    if (!h || h.length < 10) return null;
    const prices = h.map(t => t.price);
    const alpha = 0.2;
    let ewma = prices[0];
    for (const p of prices) ewma = alpha * p + (1 - alpha) * ewma;
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((a, b) => a + (b - mean) ** 2, 0) / prices.length;
    const stdev = Math.sqrt(variance);
    return { ewma, stdev, band: [ewma - 2 * stdev, ewma + 2 * stdev] };
  }

  private tick() {
    const now = Date.now();
    const insert = db.prepare('INSERT OR IGNORE INTO price_history (symbol, ts, price) VALUES (?, ?, ?)');
    for (const [symbol, price] of this.prices) {
      const vol = this.vols.get(symbol)!;
      // geometric brownian-ish step
      const drift = (Math.random() - 0.5) * vol;
      const next = Math.max(1, price * (1 + drift));
      this.prices.set(symbol, next);
      const tick: Tick = { symbol, price: Number(next.toFixed(4)), ts: now };
      const h = this.history.get(symbol)!;
      h.push(tick);
      if (h.length > HISTORY_CAP) h.shift();
      // sample to DB every ~5s to keep file small
      if (now % 5000 < config.tickIntervalMs) insert.run(symbol, now, tick.price);
      this.emit('tick', tick);
    }
  }
}

export const market = new MarketSimulator();
