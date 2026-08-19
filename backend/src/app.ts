import express, { type ErrorRequestHandler, type Express } from 'express';
import cors from 'cors';
import { authRouter } from './auth.js';
import { sessionsRouter } from './sessions.js';
import { summaryRouter } from './summary.js';
import { accountRouter } from './account.js';

export function createApp(): Express {
  const app = express();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/auth', authRouter);
  app.use('/sessions', sessionsRouter);
  app.use('/summary', summaryRouter);
  app.use('/account', accountRouter);

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(errorHandler);

  return app;
}
