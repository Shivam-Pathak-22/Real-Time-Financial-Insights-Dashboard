import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db, UserRow } from './db';
import { config } from './config';

export interface AuthedRequest extends Request {
  userId?: number;
}

export function signToken(userId: number) {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '7d' });
}

export function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: number };
    req.userId = Number(payload.sub);
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}

export function verifyTokenString(token: string): number | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: number };
    return Number(payload.sub);
  } catch {
    return null;
  }
}

export const authRouter = Router();

const credSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
});

authRouter.post('/register', (req, res) => {
  const parsed = credSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, password, name } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'email already registered' });
  const hash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare('INSERT INTO users (email, password_hash, name, provider) VALUES (?, ?, ?, ?)')
    .run(email, hash, name ?? null, 'local');
  const id = Number(result.lastInsertRowid);
  res.json({ token: signToken(id), user: { id, email, name } });
});

authRouter.post('/login', (req, res) => {
  const parsed = credSchema.pick({ email: true, password: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, password } = parsed.data;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  if (!user || !user.password_hash) return res.status(401).json({ error: 'invalid credentials' });
  if (!bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: 'invalid credentials' });
  res.json({ token: signToken(user.id), user: { id: user.id, email: user.email, name: user.name } });
});

// Mock Google OAuth — in production this would redirect to Google, exchange code,
// fetch /userinfo, and upsert. For demo we accept a posted email+name.
authRouter.post('/google/mock', (req, res) => {
  const schema = z.object({ email: z.string().email(), name: z.string().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, name } = parsed.data;
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  if (!user) {
    const r = db
      .prepare('INSERT INTO users (email, name, provider) VALUES (?, ?, ?)')
      .run(email, name ?? null, 'google');
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(r.lastInsertRowid)) as UserRow;
  }
  res.json({ token: signToken(user.id), user: { id: user.id, email: user.email, name: user.name } });
});

authRouter.get('/me', authMiddleware, (req: AuthedRequest, res) => {
  const user = db
    .prepare('SELECT id, email, name, provider FROM users WHERE id = ?')
    .get(req.userId!);
  res.json({ user });
});

// Seed a demo user on import so reviewers can log in immediately.
export function seedDemoUser() {
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@demo.io');
  if (!exists) {
    db.prepare('INSERT INTO users (email, password_hash, name, provider) VALUES (?, ?, ?, ?)').run(
      'demo@demo.io',
      bcrypt.hashSync('demo123', 10),
      'Demo User',
      'local',
    );
  }
}
