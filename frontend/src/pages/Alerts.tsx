import { useEffect, useState, useCallback } from 'react';
import { api } from '../api';

type Alert = { id: number; symbol: string; op: '>' | '<'; threshold: number; triggered: 0 | 1; created_at: string };

export function Alerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [form, setForm] = useState({ symbol: '', op: '>' as '>' | '<', threshold: '' });
  const [err, setErr] = useState('');

  const reload = useCallback(async () => {
    const [a, s] = await Promise.all([api.alerts(), api.symbols()]);
    setAlerts(a.alerts);
    setSymbols(s.symbols);
    if (!form.symbol && s.symbols[0]) setForm(f => ({ ...f, symbol: s.symbols[0] }));
  }, [form.symbol]);

  useEffect(() => { reload(); }, [reload]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      await api.createAlert(form.symbol, form.op, Number(form.threshold));
      setForm(f => ({ ...f, threshold: '' }));
      reload();
    } catch (e: any) {
      setErr(e.message ?? 'failed');
    }
  }
  async function remove(id: number) {
    await api.deleteAlert(id);
    reload();
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Alerts</h1>
      <p className="muted">Price-threshold rules. When triggered, you'll receive a live toast (push over WebSocket).</p>
      <div className="card">
        <h2>New alert</h2>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field">
            <label className="muted">Symbol</label>
            <select value={form.symbol} onChange={e => setForm({ ...form, symbol: e.target.value })}>
              {symbols.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="muted">Condition</label>
            <select value={form.op} onChange={e => setForm({ ...form, op: e.target.value as '>' | '<' })}>
              <option value=">">Above</option>
              <option value="<">Below</option>
            </select>
          </div>
          <div className="field">
            <label className="muted">Threshold</label>
            <input type="number" step="0.01" min="0" value={form.threshold} onChange={e => setForm({ ...form, threshold: e.target.value })} required />
          </div>
          <button>Create</button>
          <span className="error">{err}</span>
        </form>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Active &amp; triggered</h2>
        {!alerts.length && <p className="muted">No alerts yet.</p>}
        {!!alerts.length && (
          <table>
            <thead>
              <tr><th>Symbol</th><th>Rule</th><th>Status</th><th>Created</th><th></th></tr>
            </thead>
            <tbody>
              {alerts.map(a => (
                <tr key={a.id}>
                  <td>{a.symbol}</td>
                  <td>price {a.op} ${a.threshold.toFixed(2)}</td>
                  <td>
                    {a.triggered
                      ? <span className="tag bullish">triggered</span>
                      : <span className="tag neutral">armed</span>}
                  </td>
                  <td className="muted">{a.created_at}</td>
                  <td><button className="secondary" onClick={() => remove(a.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
