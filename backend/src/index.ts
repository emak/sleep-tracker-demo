import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import cors from 'cors';
import { authRouter } from './auth.js';
import { sessionsRouter } from './sessions.js';
import { summaryRouter } from './summary.js';
import { accountRouter } from './account.js';
import { HttpError } from './errors.js';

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

const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: `Cannot ${req.method} ${req.path}` });
};
app.use(notFoundHandler);

function statusFor(err: unknown): number {
  if (err instanceof HttpError) return err.status;
  // body-parser and other middleware attach a status to client-fault errors.
  const candidate = (err as { status?: unknown; statusCode?: unknown } | null)?.status ??
    (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof candidate === 'number' && candidate >= 400 && candidate <= 499 ? candidate : 500;
}

const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const status = statusFor(err);
  console.error(`Error handling ${req.method} ${req.path} (${status}):`, err);

  if (res.headersSent) {
    // Response already started — let Express destroy the socket rather than
    // appending a second body that the client cannot parse.
    return next(err);
  }

  const message =
    status === 500
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Request failed';
  res.status(status).json({ error: message });
};
app.use(errorHandler);

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception, shutting down:', err);
  process.exit(1);
});

const port = Number(process.env.PORT ?? 4000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error(`Invalid PORT: ${process.env.PORT}`);
}

const server = app.listen(port, () => {
  console.log(`Sleep-tracker API listening on http://localhost:${port}`);
});
server.on('error', (err) => {
  console.error(`Failed to listen on port ${port}:`, err);
  process.exit(1);
});
