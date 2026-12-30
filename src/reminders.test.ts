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
  it('skips unscheduled, paused, archived and met weekly targets but reminds for partial quantity goals', () => {
    const now = new Date(2026, 11, 30, 12);
    expect(reminderDue({ ...habit, rules: [{ from: habit.created, schedule: { type: 'weekdays', days: [1] }, goal: { type: 'check' } }] }, now)).toBe(false);
    for (const type of ['paused', 'archived'] as const) expect(reminderDue({ ...habit, breaks: [{ from: habit.created, type }] }, now)).toBe(false);
    expect(reminderDue({ ...habit, rules: [{ from: habit.created, schedule: { type: 'weekly', times: 1 }, goal: { type: 'check' } }], completions: ['2026-12-29'] }, now)).toBe(false);
    expect(reminderDue({ ...habit, rules: [{ from: habit.created, schedule: { type: 'daily' }, goal: { type: 'quantity', target: 8, unit: 'glasses' } }], amounts: { '2026-12-30': 4 } }, now)).toBe(true);
  });
});
