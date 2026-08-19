export function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${m}m`;
}

export function durationMinutes(startedAt: Date, endedAt: Date) {
  return (endedAt.getTime() - startedAt.getTime()) / 60000;
}
