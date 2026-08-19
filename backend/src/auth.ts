import { Router, type Request, type Response, type NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { randomBytes, randomUUID } from 'node:crypto';
import db from './db.js';
import { rateLimit } from './rateLimit.js';
import './types.js';

const configuredJwtSecret = process.env.JWT_SECRET?.trim() || undefined;
const isProduction = process.env.NODE_ENV === 'production';
const insecureProductionSecrets = new Set(['change-me-in-production', 'dev-secret-change-me']);

if (
  isProduction &&
  (!configuredJwtSecret || insecureProductionSecrets.has(configuredJwtSecret))
) {
  throw new Error(
    'JWT_SECRET must be set to a secure value in production; generate one with "openssl rand -hex 32"',
  );
}

const JWT_SECRET =
  configuredJwtSecret ??
  (() => {
    console.warn(
      'JWT_SECRET is not set; using a random per-process secret. Tokens will not survive a restart.',
    );
    return randomBytes(32).toString('hex');
  })();
const TOKEN_TTL = '7d';

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
  timezone: z.string().max(64).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
});

export const authRouter = Router();

authRouter.post(
  '/register',
  rateLimit({ route: 'register', limit: 5, windowMs: 60 * 60 * 1000 }),
  async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
    }
    const { email, password, timezone } = parsed.data;

    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
      .get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    db.prepare(
      'INSERT INTO users (id, email, password_hash, timezone) VALUES (?, ?, ?, ?)',
    ).run(id, email.toLowerCase(), passwordHash, timezone ?? 'UTC');

    const token = jwt.sign({ sub: id }, JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: TOKEN_TTL,
    });
    res.status(201).json({ token, user: { id, email: email.toLowerCase() } });
  },
);

authRouter.post(
  '/login',
  rateLimit({ route: 'login', limit: 10, windowMs: 15 * 60 * 1000 }),
  async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input' });
    }
    const { email, password } = parsed.data;

    const row = db
      .prepare(
        'SELECT id, email, password_hash FROM users WHERE lower(email) = lower(?) AND deleted_at IS NULL',
      )
      .get(email) as unknown as { id: string; email: string; password_hash: string } | undefined;
    if (!row) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ sub: row.id }, JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: TOKEN_TTL,
    });
    res.json({ token, user: { id: row.id, email: row.email } });
  },
);

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing token' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as {
      sub?: string;
    };
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('No subject');

    const user = db
      .prepare('SELECT id, deleted_at FROM users WHERE id = ?')
      .get(payload.sub) as unknown as { id: string; deleted_at: string | null } | undefined;
    if (!user || user.deleted_at !== null) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}
