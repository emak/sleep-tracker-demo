import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import { authRouter } from './auth.js';
import { sessionsRouter } from './sessions.js';
import { summaryRouter } from './summary.js';
import { accountRouter } from './account.js';

const app = express();

const isProduction = process.env.NODE_ENV === 'production';
const configuredCorsOrigins = process.env.CORS_ORIGIN?.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (isProduction && !configuredCorsOrigins?.length) {
  throw new Error('CORS_ORIGIN must be set in production');
}
const corsOrigins = configuredCorsOrigins?.length
  ? configuredCorsOrigins
  : ['http://localhost:3000'];

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, origin === undefined || corsOrigins.includes(origin));
    },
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

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`Sleep-tracker API listening on http://localhost:${port}`);
});
