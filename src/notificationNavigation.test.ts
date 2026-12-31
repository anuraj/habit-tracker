import { describe, expect, it } from 'vitest';
import { parseReminderUrl } from './notificationNavigation';

const base = 'https://example.com/habit-tracker/';
describe('reminder navigation', () => {
  it('accepts a scoped action with a valid date and encoded habit ID', () => {
    expect(parseReminderUrl(`${base}?reminderHabit=read%26walk&reminderDay=2026-12-30&reminderAction=check-in`, base))
      .toEqual({ habitId: 'read&walk', day: '2026-12-30', action: 'check-in' });
  });
  it.each([
    'https://other.example/habit-tracker/?reminderHabit=x&reminderDay=2026-12-30&reminderAction=open',
    'https://example.com/other/?reminderHabit=x&reminderDay=2026-12-30&reminderAction=open',
    `${base}?reminderHabit=x&reminderDay=2026-02-30&reminderAction=open`,
    `${base}?reminderHabit=x&reminderDay=2026-12-30&reminderAction=delete`,
    `${base}?reminderHabit=&reminderDay=2026-12-30&reminderAction=open`,
  ])('ignores malformed or out-of-scope URLs', url => {
    expect(parseReminderUrl(url, base)).toBeNull();
  });
});
