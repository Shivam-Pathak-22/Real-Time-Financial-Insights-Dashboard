import { useEffect, useState } from 'react';
import { api } from '../api';

export function Insights() {
  const [symbols, setSymbols] = useState<string[]>([]);
  const [symbol, setSymbol] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ context: any; narrative: string; symbol?: string } | null>(null);
  const [portfolio, setPortfolio] = useState<{ narrative: string } | null>(null);

  useEffect(() => {
    api.symbols().then(r => {
      setSymbols(r.symbols);
      setSymbol(r.symbols[0] ?? '');
    });
  }, []);

  async function runInsight() {
    setBusy(true);
    try {
      const r = await api.insight(symbol);
      setResult({ context: r.context, narrative: r.narrative, symbol });
    } finally {
      setBusy(false);
    }
  }

  async function runQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    try {
      const r = await api.query(question, symbol);
      setResult(r);
    } finally {
      setBusy(false);
    }
  }

  async function runPortfolio() {
    setBusy(true);
    try {
      const r = await api.portfolioInsight();
      setPortfolio({ narrative: r.narrative });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>AI Insights</h1>
      <p className="muted">Ask questions or generate grounded summaries. The model is given live price, EWMA forecast, sentiment, and risk and asked not to invent numbers.</p>

      <div className="card">
        <h2>Natural-language query</h2>
        <form onSubmit={runQuery} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select value={symbol} onChange={e => setSymbol(e.target.value)}>
            {symbols.map(s => <option key={s}>{s}</option>)}
          </select>
          <input
            style={{ flex: 1, minWidth: 240 }}
            placeholder='e.g. "Is NVDA risky right now?"'
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
          <button disabled={busy}>Ask</button>
          <button type="button" className="secondary" onClick={runInsight} disabled={busy}>Summarize {symbol}</button>
        </form>
      </div>

      {result && (
        <div className="card" style={{ marginTop: 16 }}>
          <h2>Result — {result.symbol ?? symbol}</h2>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            {result.context?.sentiment && (
              <span className={`tag ${result.context.sentiment.label}`}>
                Sentiment: {result.context.sentiment.label} ({result.context.sentiment.score})
              </span>
            )}
            {result.context?.risk && (
              <span className={`tag ${result.context.risk.level}`}>
                Risk: {result.context.risk.level}
              </span>
            )}
            {result.context?.price !== undefined && result.context.price !== null && (
              <span className="tag low">Price: ${Number(result.context.price).toFixed(2)}</span>
            )}
            {result.context?.forecast && (
              <span className="tag neutral">
                EWMA: ${result.context.forecast.ewma.toFixed(2)} (band ${result.context.forecast.band[0].toFixed(2)}–${result.context.forecast.band[1].toFixed(2)})
              </span>
            )}
          </div>
          <div className="narrative">{result.narrative}</div>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Portfolio analysis</h2>
        <button onClick={runPortfolio} disabled={busy}>Analyze my portfolio</button>
        {portfolio && <div className="narrative" style={{ marginTop: 12 }}>{portfolio.narrative}</div>}
      </div>
    </div>
  );
}
