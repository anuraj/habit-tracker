import { displayDate, localDate, shiftDate, streaks } from './dates';
import type { Habit } from './storage';

export type Schedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] }
  | { type: 'weekly'; times: number };
export type Goal = { type: 'check' } | { type: 'quantity'; target: number; unit: string };
export type HabitRule = { from: string; schedule: Schedule; goal: Goal };
export type HabitBreak = { from: string; to?: string; type: 'paused' | 'archived' };
export const defaultRule = (from: string): HabitRule => ({ from, schedule: { type: 'daily' }, goal: { type: 'check' } });
export const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function weekday(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}

export function weekStart(day: string): string {
  return shiftDate(day, -((weekday(day) + 6) % 7));
}

export function ruleOn(habit: Habit, day: string): HabitRule {
  return habit.rules?.filter(rule => rule.from <= day).sort((a, b) => b.from.localeCompare(a.from))[0] ?? defaultRule(habit.created);
}

export function statusOn(habit: Habit, day = localDate()): 'active' | 'paused' | 'archived' {
  return [...(habit.breaks ?? [])].reverse().find(period => period.from <= day && (!period.to || day < period.to))?.type ?? 'active';
}

export function amountOn(habit: Habit, day: string): number {
  const goal = ruleOn(habit, day).goal;
  return habit.amounts?.[day] ?? (goal.type === 'quantity' && habit.completions.includes(day) ? goal.target : 0);
}

export function completedOn(habit: Habit, day: string): boolean {
  const goal = ruleOn(habit, day).goal;
  return goal.type === 'quantity' ? amountOn(habit, day) >= goal.target : habit.completions.includes(day);
}

export function scheduledOn(habit: Habit, day: string): boolean {
  if (day < habit.created || statusOn(habit, day) !== 'active') return false;
  const schedule = ruleOn(habit, day).schedule;
  return schedule.type !== 'weekdays' || schedule.days.includes(weekday(day));
}

export function trackedOn(habit: Habit, day: string): boolean {
  return day >= habit.created && (scheduledOn(habit, day) || completedOn(habit, day) || amountOn(habit, day) > 0);
}

export function daysBetween(from: string, to: string): string[] {
  const result: string[] = [];
  for (let day = from; day <= to; day = shiftDate(day, 1)) result.push(day);
  return result;
}

// Group weekly rules by their effective date so edits never rewrite past obligations.
export function weekProgress(habit: Habit, start: string, asOf = localDate()) {
  const days = daysBetween(start, shiftDate(start, 6));
  let expected = 0;
  let completed = 0;
  const weeklyGroups = new Map<string, { rule: HabitRule; days: string[] }>();
  for (const day of days) {
    const rule = ruleOn(habit, day);
    if (rule.schedule.type === 'weekly') {
      if (scheduledOn(habit, day) || completedOn(habit, day)) {
        const group = weeklyGroups.get(rule.from) ?? { rule, days: [] };
        group.days.push(day);
        weeklyGroups.set(rule.from, group);
      }
    } else if (day <= asOf && (scheduledOn(habit, day) || completedOn(habit, day))) {
      expected++;
      if (completedOn(habit, day)) completed++;
    }
  }
  for (const { rule, days: activeDays } of weeklyGroups.values()) {
    if (rule.schedule.type !== 'weekly') continue;
    const target = Math.min(rule.schedule.times, activeDays.length);
    expected += target;
    completed += Math.min(target, activeDays.filter(day => day <= asOf && completedOn(habit, day)).length);
  }
  return { completed, expected, rate: expected ? Math.round(completed / expected * 100) : null };
}

export function needsCheckIn(habit: Habit, day: string): boolean {
  if (!scheduledOn(habit, day) || completedOn(habit, day)) return false;
  const rule = ruleOn(habit, day);
  if (rule.schedule.type !== 'weekly') return true;
  const progress = weeklyQuota(habit, day);
  return progress.completed < progress.expected;
}

export function weeklyQuota(habit: Habit, day: string, asOf = day) {
  const rule = ruleOn(habit, day);
  if (rule.schedule.type !== 'weekly') throw new Error('Weekly progress requires a weekly schedule.');
  const days = daysBetween(weekStart(day), shiftDate(weekStart(day), 6)).filter(value =>
    ruleOn(habit, value).from === rule.from && (scheduledOn(habit, value) || completedOn(habit, value)),
  );
  const expected = Math.min(rule.schedule.times, days.length);
  const completed = Math.min(expected, days.filter(value => value <= asOf && completedOn(habit, value)).length);
  return { completed, expected, rate: expected ? Math.round(completed / expected * 100) : null };
}

export function scheduleLabel(schedule: Schedule): string {
  if (schedule.type === 'daily') return 'Every day';
  if (schedule.type === 'weekly') return `${schedule.times} ${schedule.times === 1 ? 'day' : 'days'} per week`;
  return [...schedule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(day => weekdayNames[day]).join(' · ');
}

export function habitStreaks(habit: Habit, today = localDate()) {
  if (!habit.rules && !habit.breaks && !habit.amounts) return { ...streaks(habit.completions.filter(day => day >= habit.created), today), unit: 'check-ins' };
  const weekly = ruleOn(habit, today).schedule.type === 'weekly';
  const first = weekly ? weekStart(habit.created) : habit.created;
  const last = weekly ? weekStart(today) : today;
  const periods: { key: string; done: boolean }[] = [];
  if (weekly) {
    for (let start = first; start <= last; start = shiftDate(start, 7)) {
      const days = daysBetween(start, shiftDate(start, 6));
      // Only weeks containing weekly obligations belong to a weekly streak.
      const weeklyDays = days.filter(day => (scheduledOn(habit, day) || completedOn(habit, day)) && ruleOn(habit, day).schedule.type === 'weekly');
      if (!weeklyDays.length) {
        if (days.some(day => scheduledOn(habit, day))) periods.push({ key: start, done: false });
        continue;
      }
      const groups = [...new Map(weeklyDays.map(day => [ruleOn(habit, day).from, day])).values()];
      periods.push({ key: start, done: groups.every(day => {
        const progress = weeklyQuota(habit, day, today);
        return progress.expected > 0 && progress.completed >= progress.expected;
      }) });
    }
  } else {
    for (const day of daysBetween(first, last)) {
      if (!scheduledOn(habit, day) && !completedOn(habit, day)) continue;
      if (ruleOn(habit, day).schedule.type === 'weekly') { periods.push({ key: day, done: false }); continue; }
      periods.push({ key: day, done: completedOn(habit, day) });
    }
  }
  let best = 0;
  let run = 0;
  for (const period of periods) {
    run = period.done ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const currentPeriods = periods.filter(period => period.key !== last || period.done);
  let current = 0;
  for (let index = currentPeriods.length - 1; index >= 0 && currentPeriods[index].done; index--) current++;
  return { current, best, unit: weekly ? 'weeks' : 'check-ins' };
}

export function weeklyInsights(habits: Habit[], start: string, today = localDate()) {
  const rows = habits.map(habit => ({ habit, ...weekProgress(habit, start, today) })).filter(row => row.expected > 0);
  const expected = rows.reduce((total, row) => total + row.expected, 0);
  const completed = rows.reduce((total, row) => total + row.completed, 0);
  const strongest = [...rows].filter(row => row.completed > 0).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || b.completed - a.completed)[0];
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const day = shiftDate(start, index);
    return { day, count: day <= today ? habits.filter(habit => day >= habit.created && completedOn(habit, day)).length : 0 };
  });
  const busiest = [...weekdays].sort((a, b) => b.count - a.count)[0];
  return {
    rows, expected, completed, rate: expected ? Math.round(completed / expected * 100) : null, strongest,
    busiest: busiest?.count > 0 ? displayDate(busiest.day, { weekday: 'long' }) : null,
    weekdays,
  };
}

export function validateRule(rule: HabitRule): void {
  if (rule.schedule.type === 'weekdays' && (!rule.schedule.days.length || rule.schedule.days.some(day => !Number.isInteger(day) || day < 0 || day > 6))) {
    throw new Error('Choose at least one valid weekday.');
  }
  if (rule.schedule.type === 'weekly' && (!Number.isInteger(rule.schedule.times) || rule.schedule.times < 1 || rule.schedule.times > 7)) {
    throw new Error('Choose a weekly target between 1 and 7 days.');
  }
  if (rule.goal.type === 'quantity' && (!Number.isFinite(rule.goal.target) || rule.goal.target <= 0 || rule.goal.target > 1_000_000 || !rule.goal.unit.trim() || rule.goal.unit.trim().length > 24)) {
    throw new Error('Enter a positive target up to 1,000,000 and a unit of up to 24 characters.');
  }
}
