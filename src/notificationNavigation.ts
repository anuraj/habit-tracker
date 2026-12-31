export type ReminderAction = { habitId: string; day: string; action: 'open' | 'check-in' };

export function parseReminderUrl(value: string, base: string): ReminderAction | null {
  let url: URL;
  try { url = new URL(value, base); } catch { return null; }
  const expected = new URL(base);
  if (url.origin !== expected.origin || url.pathname !== expected.pathname) return null;
  const habitId = url.searchParams.get('reminderHabit');
  const day = url.searchParams.get('reminderDay');
  const action = url.searchParams.get('reminderAction');
  if (!habitId || habitId.length > 200 || !day || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(`${day}T12:00:00Z`)) || new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) !== day ||
      (action !== 'open' && action !== 'check-in')) return null;
  return { habitId, day, action };
}

export function clearReminderUrl(): void {
  const url = new URL(window.location.href);
  for (const key of ['reminderHabit', 'reminderDay', 'reminderAction']) url.searchParams.delete(key);
  history.replaceState(history.state, '', url.href);
}
