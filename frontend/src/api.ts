const TOKEN_KEY = 'fin.jwt';
const USER_KEY = 'fin.user';

export type User = { id: number; email: string; name: string | null };

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function getUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as User) : null;
}
export function setSession(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return (await res.json()) as T;
}

export const api = {
  register: (email: string, password: string, name?: string) =>
    request<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  googleMock: (email: string, name?: string) =>
    request<{ token: string; user: User }>('/auth/google/mock', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    }),
  symbols: () => request<{ symbols: string[] }>('/market/symbols'),
  history: (symbol: string, limit = 120) =>
    request<{ symbol: string; history: { symbol: string; price: number; ts: number }[] }>(
      `/market/history/${symbol}?limit=${limit}`,
    ),
  portfolio: () =>
    request<{
      positions: Array<{
        id: number; symbol: string; quantity: number; avgCost: number;
        price: number; value: number; pnl: number; pnlPct: number;
      }>;
      totals: { value: number; cost: number; pnl: number; pnlPct: number };
    }>('/portfolio'),
  upsertHolding: (symbol: string, quantity: number, avgCost: number) =>
    request<{ ok: true }>('/portfolio', {
      method: 'POST',
      body: JSON.stringify({ symbol, quantity, avgCost }),
    }),
  deleteHolding: (id: number) =>
    request<{ ok: true }>(`/portfolio/${id}`, { method: 'DELETE' }),
  alerts: () =>
    request<{ alerts: Array<{ id: number; symbol: string; op: '>' | '<'; threshold: number; triggered: 0 | 1; created_at: string }> }>('/alerts'),
  createAlert: (symbol: string, op: '>' | '<', threshold: number) =>
    request<{ id: number }>('/alerts', { method: 'POST', body: JSON.stringify({ symbol, op, threshold }) }),
  deleteAlert: (id: number) => request<{ ok: true }>(`/alerts/${id}`, { method: 'DELETE' }),
  insight: (symbol: string) =>
    request<{ context: any; narrative: string }>(`/ai/insight/${symbol}`),
  query: (question: string, symbol?: string) =>
    request<{ symbol: string; context: any; narrative: string }>('/ai/query', {
      method: 'POST',
      body: JSON.stringify({ question, symbol }),
    }),
  portfolioInsight: () =>
    request<{ positions?: any[]; narrative: string }>('/ai/portfolio-insight'),
};
