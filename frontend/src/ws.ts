import { useEffect, useRef, useState, useCallback } from 'react';
import { getToken } from './api';

export type Tick = { symbol: string; price: number; ts: number };
export type AlertMsg = {
  type: 'alert';
  payload: { id: number; symbol: string; op: '>' | '<'; threshold: number; price: number; ts: number };
};

type Listener = (msg: any) => void;

class WSClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private subs = new Set<string>();
  private retry = 0;

  connect() {
    if (this.ws && this.ws.readyState <= 1) return;
    const token = getToken();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${location.host}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      this.retry = 0;
      if (this.subs.size) this.send({ type: 'subscribe', symbols: [...this.subs] });
    };
    this.ws.onmessage = e => {
      try {
        const msg = JSON.parse(e.data);
        this.listeners.forEach(l => l(msg));
      } catch { /* ignore */ }
    };
    this.ws.onclose = () => {
      this.retry = Math.min(this.retry + 1, 6);
      setTimeout(() => this.connect(), 500 * 2 ** this.retry);
    };
    this.ws.onerror = () => this.ws?.close();
  }

  send(msg: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  subscribe(symbols: string[]) {
    symbols.forEach(s => this.subs.add(s));
    this.send({ type: 'subscribe', symbols });
  }

  unsubscribe(symbols: string[]) {
    symbols.forEach(s => this.subs.delete(s));
    this.send({ type: 'unsubscribe', symbols });
  }

  on(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const wsClient = new WSClient();

export function useTicks(symbols: string[]) {
  const [prices, setPrices] = useState<Record<string, Tick>>({});
  const symRef = useRef(symbols);
  symRef.current = symbols;

  useEffect(() => {
    wsClient.connect();
    wsClient.subscribe(symbols);
    const off = wsClient.on(msg => {
      if (msg.type === 'tick' && symRef.current.includes(msg.payload.symbol)) {
        setPrices(prev => ({ ...prev, [msg.payload.symbol]: msg.payload }));
      }
    });
    return () => {
      wsClient.unsubscribe(symbols);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbols.join(',')]);

  return prices;
}

export function useAlertStream(onAlert: (a: AlertMsg['payload']) => void) {
  const cb = useCallback(onAlert, [onAlert]);
  useEffect(() => {
    wsClient.connect();
    const off = wsClient.on(msg => {
      if (msg.type === 'alert') cb(msg.payload);
    });
    return off;
  }, [cb]);
}
