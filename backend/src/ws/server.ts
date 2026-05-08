import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { market, Tick } from '../market/simulator';
import { verifyTokenString } from '../auth';

type Client = { ws: WebSocket; userId: number | null; symbols: Set<string> };
const clients = new Set<Client>();

export function attachWss(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    // Token can be passed as ?token=... since browsers can't set headers on WS.
    const url = new URL(req.url ?? '', 'http://localhost');
    const token = url.searchParams.get('token') ?? '';
    const userId = token ? verifyTokenString(token) : null;
    const client: Client = { ws, userId, symbols: new Set() };
    clients.add(client);

    ws.on('message', raw => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'subscribe' && Array.isArray(msg.symbols)) {
          for (const s of msg.symbols) client.symbols.add(String(s).toUpperCase());
        } else if (msg.type === 'unsubscribe' && Array.isArray(msg.symbols)) {
          for (const s of msg.symbols) client.symbols.delete(String(s).toUpperCase());
        }
      } catch {
        /* ignore malformed */
      }
    });

    ws.on('close', () => clients.delete(client));
    ws.send(JSON.stringify({ type: 'hello', symbols: market.symbols() }));
  });

  market.on('tick', (tick: Tick) => {
    const payload = JSON.stringify({ type: 'tick', payload: tick });
    for (const c of clients) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      if (c.symbols.size === 0 || c.symbols.has(tick.symbol)) c.ws.send(payload);
    }
  });
}

export function broadcastToUser(userId: number, message: unknown) {
  const payload = JSON.stringify(message);
  for (const c of clients) {
    if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) c.ws.send(payload);
  }
}
