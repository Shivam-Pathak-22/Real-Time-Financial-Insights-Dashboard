import { useEffect, useState, useCallback } from 'react';
import { api } from '../api';
import { useTicks } from '../ws';

type Position = {
  id: number; symbol: string; quantity: number; avgCost: number;
  price: number; value: number; pnl: number; pnlPct: number;
};

export function Portfolio() {
  const [positions, setPositions] = useState<Position[]>([]);
  const [totals, setTotals] = useState({ value: 0, cost: 0, pnl: 0, pnlPct: 0 });
  const [symbols, setSymbols] = useState<string[]>([]);
  const [form, setForm] = useState({ symbol: '', quantity: '', avgCost: '' });
  const [err, setErr] = useState('');

  const ticks = useTicks(positions.map(p => p.symbol));

  const reload = useCallback(async () => {
    const [p, s] = await Promise.all([api.portfolio(), api.symbols()]);
    setPositions(p.positions);
    setTotals(p.totals);
    setSymbols(s.symbols);
    if (!form.symbol && s.symbols[0]) setForm(f => ({ ...f, symbol: s.symbols[0] }));
  }, [form.symbol]);

  useEffect(() => { reload(); }, [reload]);

  // recompute live PnL from ticks
  const live = positions.map(p => {
    const livePrice = ticks[p.symbol]?.price ?? p.price;
    const value = livePrice * p.quantity;
    const cost = p.avgCost * p.quantity;
    return { ...p, price: livePrice, value, pnl: value - cost, pnlPct: cost ? ((value - cost) / cost) * 100 : 0 };
  });
  const liveTotals = live.reduce(
    (acc, p) => {
      acc.value += p.value;
      acc.cost += p.avgCost * p.quantity;
      return acc;
    },
    { value: 0, cost: 0 },
  );
  const liveSummary = {
    value: liveTotals.value,
    cost: liveTotals.cost,
    pnl: liveTotals.value - liveTotals.cost,
    pnlPct: liveTotals.cost ? ((liveTotals.value - liveTotals.cost) / liveTotals.cost) * 100 : 0,
  };
  const display = positions.length ? liveSummary : totals;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      await api.upsertHolding(form.symbol, Number(form.quantity), Number(form.avgCost));
      setForm(f => ({ ...f, quantity: '', avgCost: '' }));
      reload();
    } catch (e: any) {
      setErr(e.message ?? 'failed');
    }
  }

  async function remove(id: number) {
    await api.deleteHolding(id);
    reload();
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Portfolio</h1>
      <div className="row">
        <div className="card">
          <h2>Total Value</h2>
          <div className="kpi">${display.value.toFixed(2)}</div>
          <div className="muted">Cost basis ${display.cost.toFixed(2)}</div>
        </div>
        <div className="card">
          <h2>Unrealized P&amp;L</h2>
          <div className={`kpi ${display.pnl >= 0 ? 'up' : 'down'}`}>
            {display.pnl >= 0 ? '+' : ''}${display.pnl.toFixed(2)}
          </div>
          <div className={`muted ${display.pnl >= 0 ? 'up' : 'down'}`}>
            {display.pnlPct.toFixed(2)}%
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Add / update position</h2>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field">
            <label className="muted">Symbol</label>
            <select value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })}>
              {symbols.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="muted">Quantity</label>
            <input type="number" min="0" step="0.0001" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} required />
          </div>
          <div className="field">
            <label className="muted">Avg cost</label>
            <input type="number" min="0" step="0.01" value={form.avgCost} onChange={e => setForm({ ...form, avgCost: e.target.value })} required />
          </div>
          <button>Save</button>
          <span className="error">{err}</span>
        </form>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Holdings</h2>
        {!live.length && <p className="muted">No positions yet.</p>}
        {!!live.length && (
          <table>
            <thead>
              <tr>
                <th>Symbol</th><th>Qty</th><th>Avg cost</th><th>Price</th>
                <th>Value</th><th>P&amp;L</th><th>%</th><th></th>
              </tr>
            </thead>
            <tbody>
              {live.map(p => (
                <tr key={p.id}>
                  <td>{p.symbol}</td>
                  <td>{p.quantity}</td>
                  <td>${p.avgCost.toFixed(2)}</td>
                  <td>${p.price.toFixed(2)}</td>
                  <td>${p.value.toFixed(2)}</td>
                  <td className={p.pnl >= 0 ? 'up' : 'down'}>{p.pnl >= 0 ? '+' : ''}${p.pnl.toFixed(2)}</td>
                  <td className={p.pnl >= 0 ? 'up' : 'down'}>{p.pnlPct.toFixed(2)}%</td>
                  <td><button className="secondary" onClick={() => remove(p.id)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
