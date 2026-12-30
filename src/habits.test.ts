import { describe, expect, it } from 'vitest';
import { completedOn, habitStreaks, needsCheckIn, scheduledOn, statusOn, validateRule, weeklyInsights, weekProgress, weekStart, type HabitRule } from './habits';
import type { Habit } from './storage';

const base: Habit = { id: 'walk', name: 'Walk', description: '', category: 'Movement', color: 'sage', created: '2026-12-21', reminder: '', completions: [] };
const rule = (schedule: HabitRule['schedule'], goal: HabitRule['goal'] = { type: 'check' }): HabitRule => ({ from: base.created, schedule, goal });

describe('schedule-aware streaks and goals', () => {
  it('preserves legacy daily streak behavior without migration', () => {
    expect(habitStreaks({ ...base, completions: ['2026-12-28', '2026-12-29'] }, '2026-12-30')).toMatchObject({ current: 2, best: 2, unit: 'check-ins' });
  });
  it('skips rest days and leaves today pending for weekday schedules', () => {
    const habit = { ...base, rules: [rule({ type: 'weekdays', days: [1, 3, 5] })], completions: ['2026-12-25', '2026-12-28'] };
    expect(scheduledOn(habit, '2026-12-29')).toBe(false);
    expect(needsCheckIn(habit, '2026-12-30')).toBe(true);
    expect(habitStreaks(habit, '2026-12-30')).toMatchObject({ current: 2, best: 2 });
    expect(habitStreaks(habit, '2026-12-31').current).toBe(0);
  });
  it('skips pause days without erasing completed history', () => {
    const habit: Habit = { ...base, completions: ['2026-12-21', '2026-12-22'], breaks: [{ from: '2026-12-23', to: '2026-12-30', type: 'paused' }] };
    expect(statusOn(habit, '2026-12-29')).toBe('paused');
    expect(statusOn(habit, '2026-12-30')).toBe('active');
    expect(habitStreaks(habit, '2026-12-30')).toMatchObject({ current: 2, best: 2 });
    expect(needsCheckIn(habit, '2026-12-29')).toBe(false);
    expect(completedOn(habit, '2026-12-22')).toBe(true);
  });
  it('counts weekly streaks in Monday–Sunday periods and keeps the open week pending', () => {
    const habit = { ...base, rules: [rule({ type: 'weekly', times: 3 })], completions: ['2026-12-21', '2026-12-23', '2026-12-25'] };
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(habitStreaks(habit, '2026-12-30')).toMatchObject({ current: 1, best: 1, unit: 'weeks' });
    expect(habitStreaks(habit, '2027-01-04').current).toBe(0);
  });
  it('stops weekly reminders after the target and caps extra check-ins in insights', () => {
    const habit = { ...base, rules: [rule({ type: 'weekly', times: 2 })], completions: ['2026-12-28', '2026-12-29', '2026-12-30'] };
    expect(needsCheckIn(habit, '2026-12-31')).toBe(false);
    expect(weekProgress(habit, '2026-12-28', '2026-12-31')).toEqual({ completed: 2, expected: 2, rate: 100 });
  });
  it('adjusts targets for short creation weeks and fully neutral paused weeks', () => {
    const habit: Habit = { ...base, created: '2026-12-26', rules: [{ ...rule({ type: 'weekly', times: 5 }), from: '2026-12-26' }], completions: ['2026-12-26', '2026-12-27'], breaks: [{ from: '2026-12-28', to: '2027-01-04', type: 'paused' }] };
    expect(weekProgress(habit, '2026-12-21', '2027-01-04')).toEqual({ completed: 2, expected: 2, rate: 100 });
    expect(weekProgress(habit, '2026-12-28', '2027-01-04').expected).toBe(0);
    expect(habitStreaks(habit, '2027-01-04').current).toBe(1);
  });
  it('requires the quantity target and honors historical target versions', () => {
    const habit: Habit = { ...base, rules: [
      rule({ type: 'daily' }, { type: 'quantity', target: 8, unit: 'glasses' }),
      { from: '2026-12-30', schedule: { type: 'daily' }, goal: { type: 'quantity', target: 10, unit: 'glasses' } },
    ], amounts: { '2026-12-29': 8, '2026-12-30': 9 }, completions: ['2026-12-29'] };
    expect(completedOn(habit, '2026-12-29')).toBe(true);
    expect(completedOn(habit, '2026-12-30')).toBe(false);
    expect(habitStreaks(habit, '2026-12-30').current).toBe(1);
  });
  it('does not join daily streaks across an intervening weekly schedule', () => {
    const habit = { ...base, rules: [rule({ type: 'daily' }), { ...rule({ type: 'weekly', times: 2 }), from: '2026-12-23' }, { ...rule({ type: 'daily' }), from: '2026-12-29' }], completions: ['2026-12-21', '2026-12-22', '2026-12-29', '2026-12-30'] };
    expect(habitStreaks(habit, '2026-12-30')).toMatchObject({ current: 2, best: 2 });
  });
  it('does not keep a weekly habit due because earlier daily obligations were missed', () => {
    const habit = { ...base, rules: [rule({ type: 'daily' }), { from: '2026-12-23', schedule: { type: 'weekly', times: 2 } as const, goal: { type: 'check' } as const }], completions: ['2026-12-23', '2026-12-24'] };
    expect(needsCheckIn(habit, '2026-12-25')).toBe(false);
    expect(habitStreaks(habit, '2026-12-25')).toMatchObject({ current: 1, best: 1, unit: 'weeks' });
    expect(weekProgress(habit, '2026-12-21', '2026-12-27')).toEqual({ completed: 2, expected: 4, rate: 50 });
  });
  it('rejects empty weekday sets and invalid weekly or quantity targets', () => {
    expect(() => validateRule(rule({ type: 'weekdays', days: [] }))).toThrow('weekday');
    expect(() => validateRule(rule({ type: 'weekly', times: 8 }))).toThrow('between 1 and 7');
    expect(() => validateRule(rule({ type: 'daily' }, { type: 'quantity', target: NaN, unit: 'minutes' }))).toThrow('positive target');
  });
});

describe('weekly insights', () => {
  it('excludes pause days and future daily obligations from the score', () => {
    const habit: Habit = { ...base, completions: ['2026-12-28'], breaks: [{ from: '2026-12-29', to: '2026-12-30', type: 'paused' }] };
    const insights = weeklyInsights([habit], '2026-12-28', '2026-12-30');
    expect(insights).toMatchObject({ expected: 2, completed: 1, rate: 50, busiest: 'Monday' });
    expect(insights.strongest?.habit.id).toBe(base.id);
  });
  it('uses planned weekly targets and quantity completion, not partial amounts', () => {
    const weekly = { ...base, rules: [rule({ type: 'weekly', times: 3 })], completions: ['2026-12-28'] };
    const quantity = { ...base, id: 'water', rules: [rule({ type: 'weekdays', days: [1, 3] }, { type: 'quantity', target: 8, unit: 'glasses' })], amounts: { '2026-12-28': 8, '2026-12-30': 4 }, completions: ['2026-12-28'] };
    expect(weeklyInsights([weekly, quantity], '2026-12-28', '2026-12-30')).toMatchObject({ expected: 5, completed: 2, rate: 40 });
  });
  it('has no invented score or strongest habit without scheduled goals', () => {
    expect(weeklyInsights([], '2026-12-28', '2026-12-30')).toMatchObject({ rate: null, expected: 0, completed: 0, strongest: undefined, busiest: null });
  });
});
