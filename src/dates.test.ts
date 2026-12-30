import { describe, expect, it } from 'vitest';
import { localDate, shiftDate, streaks } from './dates';

describe('local calendar dates', () => {
  it('uses local date components instead of UTC', () => {
    const date = new Date(2026, 11, 30, 23, 59);
    expect(localDate(date)).toBe('2026-12-30');
  });
  it('crosses months, years and leap days without elapsed-hour arithmetic', () => {
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDate('2026-03-08', 1)).toBe('2026-03-09');
  });
});

describe('streaks', () => {
  it('keeps yesterday’s streak alive before today is complete', () => {
    expect(streaks(['2026-12-28', '2026-12-29'], '2026-12-30')).toEqual({ current: 2, best: 2 });
  });
  it('extends the current streak on today’s completion', () => {
    expect(streaks(['2026-12-28', '2026-12-29', '2026-12-30'], '2026-12-30')).toEqual({ current: 3, best: 3 });
  });
  it('breaks after a missed yesterday but preserves the best streak', () => {
    expect(streaks(['2026-12-26', '2026-12-27', '2026-12-28'], '2026-12-30')).toEqual({ current: 0, best: 3 });
  });
  it('handles unsorted duplicate check-ins, gaps, and future dates', () => {
    expect(streaks(['2027-01-01', '2026-12-30', '2026-12-27', '2026-12-26', '2026-12-30'], '2026-12-30')).toEqual({ current: 1, best: 2 });
  });
  it('has no streak without check-ins', () => {
    expect(streaks([], '2026-12-30')).toEqual({ current: 0, best: 0 });
  });
});
