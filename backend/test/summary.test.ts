import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { vi } from 'vitest';
import { app, insertSession, registerUser, resetDb, type TestUser } from './helpers.js';

interface DailySummary {
  date: string;
  total_minutes: number;
  sessions: number;
  avg_quality: number | null;
}

const NOW = new Date('2024-05-15T12:00:00.000Z');

let user: TestUser;
let auth: string;

// Only Date is faked: supertest still needs real timers to complete requests.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  resetDb();
  user = await registerUser();
  auth = `Bearer ${user.token}`;
});

function day(summary: DailySummary[], date: string): DailySummary {
  const found = summary.find((entry) => entry.date === date);
  if (!found) throw new Error(`no summary row for ${date}`);
  return found;
}

describe('GET /summary', () => {
  it('returns 14 continuous zero-filled days by default', async () => {
    const res = await request(app).get('/summary').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.days).toBe(14);
    expect(res.body.summary).toHaveLength(14);
    expect(res.body.summary[0].date).toBe('2024-05-02');
    expect(res.body.summary[13].date).toBe('2024-05-15');
    expect(res.body.summary.every((d: DailySummary) => d.total_minutes === 0 && d.sessions === 0 && d.avg_quality === null)).toBe(true);
  });

  it.each([
    ['7', 7],
    ['1', 1],
    ['365', 365],
    ['7.9', 7],
  ])('honours days=%s', async (param, expected) => {
    const res = await request(app).get(`/summary?days=${param}`).set('Authorization', auth);
    expect(res.body.days).toBe(expected);
    expect(res.body.summary).toHaveLength(expected);
  });

  it.each(['0', '-3', '366', 'abc', ''])('falls back to 14 days for days=%s', async (param) => {
    const res = await request(app).get(`/summary?days=${param}`).set('Authorization', auth);
    expect(res.body.days).toBe(14);
  });

  it('buckets a session by the UTC date it ended on', async () => {
    insertSession(user.id, { started_at: '2024-05-10T22:00:00Z', ended_at: '2024-05-11T06:00:00Z' });

    const res = await request(app).get('/summary').set('Authorization', auth);
    expect(day(res.body.summary, '2024-05-11')).toEqual({
      date: '2024-05-11',
      total_minutes: 480,
      sessions: 1,
      avg_quality: null,
    });
    expect(day(res.body.summary, '2024-05-10').sessions).toBe(0);
  });

  it('sums duration and averages quality across sessions on the same day', async () => {
    insertSession(user.id, { started_at: '2024-05-11T22:00:00Z', ended_at: '2024-05-12T04:00:00Z', quality_rating: 4 });
    insertSession(user.id, { started_at: '2024-05-12T13:00:00Z', ended_at: '2024-05-12T14:30:00Z', quality_rating: 5 });
    insertSession(user.id, { started_at: '2024-05-12T16:00:00Z', ended_at: '2024-05-12T16:20:00Z' });

    const res = await request(app).get('/summary').set('Authorization', auth);
    expect(day(res.body.summary, '2024-05-12')).toEqual({
      date: '2024-05-12',
      total_minutes: 470,
      sessions: 3,
      avg_quality: 4.5,
    });
  });

  it('rounds average quality to two decimals', async () => {
    insertSession(user.id, { started_at: '2024-05-13T01:00:00Z', ended_at: '2024-05-13T02:00:00Z', quality_rating: 4 });
    insertSession(user.id, { started_at: '2024-05-13T03:00:00Z', ended_at: '2024-05-13T04:00:00Z', quality_rating: 5 });
    insertSession(user.id, { started_at: '2024-05-13T05:00:00Z', ended_at: '2024-05-13T06:00:00Z', quality_rating: 4 });

    const res = await request(app).get('/summary').set('Authorization', auth);
    expect(day(res.body.summary, '2024-05-13').avg_quality).toBe(4.33);
  });

  it('rounds total minutes to the nearest minute', async () => {
    insertSession(user.id, { started_at: '2024-05-14T01:00:00Z', ended_at: '2024-05-14T01:30:40Z' });

    const res = await request(app).get('/summary').set('Authorization', auth);
    expect(day(res.body.summary, '2024-05-14').total_minutes).toBe(31);
  });

  it('excludes sessions outside the requested window', async () => {
    insertSession(user.id, { started_at: '2024-05-08T22:00:00Z', ended_at: '2024-05-09T06:00:00Z' });

    const wide = await request(app).get('/summary?days=14').set('Authorization', auth);
    expect(day(wide.body.summary, '2024-05-09').sessions).toBe(1);

    const narrow = await request(app).get('/summary?days=3').set('Authorization', auth);
    expect(narrow.body.summary.some((d: DailySummary) => d.sessions > 0)).toBe(false);
  });

  it('never mixes in another user\'s sessions', async () => {
    const other = await registerUser();
    insertSession(other.id, { started_at: '2024-05-10T22:00:00Z', ended_at: '2024-05-11T06:00:00Z', quality_rating: 5 });

    const res = await request(app).get('/summary').set('Authorization', auth);
    expect(res.body.summary.every((d: DailySummary) => d.sessions === 0)).toBe(true);
  });
});
