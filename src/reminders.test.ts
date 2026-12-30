import { describe, expect, it } from 'vitest';
import { reminderDue } from './reminders';
import type { Habit } from './storage';

const habit: Habit = {
  id: 'read', name: 'Read', description: '', category: 'Learning', color: 'sage',
  created: '2026-12-29', reminder: '09:00', completions: [],
};
describe('open-app daily reminder eligibility', () => {
  it('is due at or after the local reminder time', () => {
    expect(reminderDue(habit, new Date(2026, 11, 30, 8, 59))).toBe(false);
    expect(reminderDue(habit, new Date(2026, 11, 30, 9, 0))).toBe(true);
    expect(reminderDue(habit, new Date(2026, 11, 30, 17, 30))).toBe(true);
  });
  it('skips completed habits, disabled reminders, and dates before creation', () => {
    const now = new Date(2026, 11, 30, 12, 0);
    expect(reminderDue({ ...habit, completions: ['2026-12-30'] }, now)).toBe(false);
    expect(reminderDue({ ...habit, reminder: '' }, now)).toBe(false);
    expect(reminderDue({ ...habit, created: '2027-01-01' }, now)).toBe(false);
  });
});
