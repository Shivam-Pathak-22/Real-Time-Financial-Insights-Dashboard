import { useEffect, useMemo, useRef, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../api';
import { useTicks } from '../ws';

export function Dashboard() {
  const [symbols, setSymbols] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [series, setSeries] = useState<{ ts: number; price: number }[]>([]);
  const ticks = useTicks(symbols);

  useEffect(() => {
    api.symbols().then(r => {
      setSymbols(r.symbols);
      setSelected(r.symbols[0] ?? '');
    });
  }, []);

  useEffect(() => {
    if (!selected) return;
    api.history(selected, 120).then(r => {
      setSeries(r.history.map(h => ({ ts: h.ts, price: h.price })));
    });
  }, [selected]);

  // append live ticks for the selected symbol
  const lastTsRef = useRef(0);
  useEffect(() => {
    const t = ticks[selected];
    if (!t || t.ts === lastTsRef.current) return;
    lastTsRef.current = t.ts;
    setSeries(prev => {
      const next = [...prev, { ts: t.ts, price: t.price }];
      return next.length > 240 ? next.slice(-240) : next;
    });
  }, [ticks, selected]);

  const watchlist = useMemo(() => {
    return symbols.map(s => {
      const t = ticks[s];
      return { symbol: s, price: t?.price };
    });
  }, [symbols, ticks]);

  const chartData = useMemo(
    () => series.map(d => ({ time: new Date(d.ts).toLocaleTimeString(), price: d.price })),
    [series],
  );

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Markets</h1>
      <div className="row">
        <div className="card" style={{ flex: 2 }}>
          <h2>{selected} — Live</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <XAxis dataKey="time" hide />
              <YAxis domain={['auto', 'auto']} stroke="#8aa0c8" fontSize={12} />
              <Tooltip
                contentStyle={{ background: '#1a2540', border: '1px solid #243154', color: '#e6ecff' }}
                labelStyle={{ color: '#8aa0c8' }}
              />
              <Line type="monotone" dataKey="price" stroke="#4f8cff" dot={false} strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ minWidth: 260, maxWidth: 320 }}>
          <h2>Watchlist</h2>
          <table>
            <thead>
              <tr><th>Symbol</th><th>Price</th></tr>
            </thead>
            <tbody>
              {watchlist.map(w => (
                <tr
                  key={w.symbol}
                  style={{ cursor: 'pointer', background: w.symbol === selected ? '#1a2540' : 'transparent' }}
                  onClick={() => setSelected(w.symbol)}
                >
                  <td>{w.symbol}</td>
                  <td>{w.price ? `$${w.price.toFixed(2)}` : '…'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
