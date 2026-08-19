import { Router } from 'express';
import { queryAll, type SessionRow } from './db.js';
import { requireAuth } from './auth.js';
import './types.js';

export const summaryRouter = Router();
summaryRouter.use(requireAuth);

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function durationMinutes(startedAt: string, endedAt: string): number {
  const start = new Date(startedAt);
  const end = new Date(endedAt);
  return Math.max(0, (end.getTime() - start.getTime()) / 60000);
}

summaryRouter.get('/', (req, res) => {
  const daysParam = Number(req.query.days ?? 14);
  const days =
    Number.isFinite(daysParam) && daysParam > 0 && daysParam <= 365 ? Math.floor(daysParam) : 14;

  const since = new Date(Date.now() - days * DAY_MS).toISOString();

  const rows = queryAll<Pick<SessionRow, 'started_at' | 'ended_at' | 'quality_rating'>>(
      `SELECT started_at, ended_at, quality_rating
       FROM sleep_sessions
       WHERE user_id = ? AND ended_at >= ?
       ORDER BY started_at ASC`,
    req.userId!,
    since,
  );

  // Bucket by UTC date of ended_at. Proper local-day bucketing would apply the user's tz.
  const buckets = new Map<
    string,
    { totalMinutes: number; count: number; qualitySum: number; qualityCount: number }
  >();

  for (const row of rows) {
    const end = new Date(row.ended_at);
    const durationMin = durationMinutes(row.started_at, row.ended_at);
    const dateKey = utcDayKey(end);
    const bucket = buckets.get(dateKey) ?? {
      totalMinutes: 0,
      count: 0,
      qualitySum: 0,
      qualityCount: 0,
    };
    bucket.totalMinutes += durationMin;
    bucket.count += 1;
    if (row.quality_rating != null) {
      bucket.qualitySum += row.quality_rating;
      bucket.qualityCount += 1;
    }
    buckets.set(dateKey, bucket);
  }

  // Fill missing days with zeros for a continuous chart x-axis.
  const summary: Array<{
    date: string;
    total_minutes: number;
    sessions: number;
    avg_quality: number | null;
  }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * DAY_MS);
    const key = utcDayKey(d);
    const bucket = buckets.get(key);
    summary.push({
      date: key,
      total_minutes: bucket ? Math.round(bucket.totalMinutes) : 0,
      sessions: bucket?.count ?? 0,
      avg_quality:
        bucket && bucket.qualityCount > 0
          ? +(bucket.qualitySum / bucket.qualityCount).toFixed(2)
          : null,
    });
  }

  res.json({ days, summary });
});
