import { Router } from 'express';
import db from './db.js';
import { requireAuth } from './auth.js';
import './types.js';

export const summaryRouter = Router();
summaryRouter.use(requireAuth);

interface SessionRow {
  started_at: string;
  ended_at: string;
  quality_rating: number | null;
}

summaryRouter.get('/', (req, res) => {
  const rawDays = req.query.days;
  if (rawDays !== undefined && typeof rawDays !== 'string') {
    return res.status(400).json({ error: 'days must be a single integer between 1 and 365' });
  }
  const daysParam = rawDays === undefined ? 14 : Number(rawDays);
  if (!Number.isInteger(daysParam) || daysParam < 1 || daysParam > 365) {
    return res.status(400).json({ error: 'days must be a single integer between 1 and 365' });
  }
  const days = daysParam;

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const rows = db
    .prepare(
      `SELECT started_at, ended_at, quality_rating
       FROM sleep_sessions
       WHERE user_id = ? AND ended_at >= ?
       ORDER BY started_at ASC`,
    )
    .all(req.userId!, since) as unknown as SessionRow[];

  // Bucket by UTC date of ended_at. Proper local-day bucketing would apply the user's tz.
  const buckets = new Map<
    string,
    { totalMinutes: number; count: number; qualitySum: number; qualityCount: number }
  >();

  for (const row of rows) {
    const end = new Date(row.ended_at);
    const start = new Date(row.started_at);
    if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) {
      // A corrupt row must not blank out the whole chart, but it is a data bug.
      console.warn(
        `Skipping sleep session with unparseable timestamps (started_at=${row.started_at}, ended_at=${row.ended_at})`,
      );
      continue;
    }
    const durationMin = Math.max(0, (end.getTime() - start.getTime()) / 60000);
    const dateKey = end.toISOString().slice(0, 10);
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
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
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
