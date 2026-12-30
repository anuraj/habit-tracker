import { validateRule, type HabitBreak, type HabitRule, type Goal, type Schedule } from './habits';
import type { Habit } from './storage';

export const maxBackupBytes = 10 * 1024 * 1024;
export type Backup = { format: 'daymark'; version: 1; exportedAt: string; habits: Habit[] };

function invalid(detail: string): never {
  throw new Error(`Invalid backup: ${detail}`);
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('expected an object.');
  return value as Record<string, unknown>;
}
function text(value: unknown, label: string, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) invalid(`check ${label}.`);
  return value;
}
function date(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T12:00:00Z`)) ||
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value) invalid('check calendar dates.');
  return value;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) invalid('expected a list.');
  return value;
}
function unique(values: string[], label: string) {
  if (new Set(values).size !== values.length) invalid(`duplicate ${label}.`);
}
function rule(value: unknown): HabitRule {
  const entry = record(value);
  const scheduleData = record(entry.schedule);
  let schedule: Schedule;
  if (scheduleData.type === 'daily') schedule = { type: 'daily' };
  else if (scheduleData.type === 'weekly' && typeof scheduleData.times === 'number') schedule = { type: 'weekly', times: scheduleData.times };
  else if (scheduleData.type === 'weekdays') {
    const days = array(scheduleData.days).map(day => {
      if (typeof day !== 'number') invalid('check scheduled weekdays.');
      return day;
    });
    if (new Set(days).size !== days.length) invalid('duplicate weekdays.');
    schedule = { type: 'weekdays', days };
  } else invalid('unknown schedule.');
  const goalData = record(entry.goal);
  let goal: Goal;
  if (goalData.type === 'check') goal = { type: 'check' };
  else if (goalData.type === 'quantity' && typeof goalData.target === 'number') {
    goal = { type: 'quantity', target: goalData.target, unit: text(goalData.unit, 'unit', 24, true) };
  } else invalid('unknown goal.');
  const result = { from: date(entry.from), schedule, goal };
  validateRule(result);
  return result;
}
export function validateBackupHabits(value: unknown): Habit[] {
  const habits = array(value).map(value => {
    const entry = record(value);
    const habit: Habit = {
      id: text(entry.id, 'habit ID', 200, true),
      name: text(entry.name, 'habit name', 80, true),
      description: text(entry.description, 'description', 160),
      category: text(entry.category, 'category', 80, true),
      color: text(entry.color, 'color', 20, true),
      created: date(entry.created),
      reminder: text(entry.reminder, 'reminder time', 5),
      completions: array(entry.completions).map(date),
    };
    if (!['sage', 'peach', 'blue', 'lavender'].includes(habit.color)) invalid('unknown habit color.');
    if (habit.reminder && !/^([01]\d|2[0-3]):[0-5]\d$/.test(habit.reminder)) invalid('check reminder time.');
    unique(habit.completions, 'completion dates');
    if (entry.rules !== undefined) {
      habit.rules = array(entry.rules).map(rule).sort((a, b) => a.from.localeCompare(b.from));
      unique(habit.rules.map(rule => rule.from), 'rule dates');
    }
    if (entry.amounts !== undefined) {
      habit.amounts = Object.fromEntries(Object.entries(record(entry.amounts)).map(([day, amount]) => {
        date(day);
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000) invalid('check quantity amounts.');
        return [day, amount];
      }));
    }
    if (entry.breaks !== undefined) {
      habit.breaks = array(entry.breaks).map(value => {
        const period = record(value);
        if (period.type !== 'paused' && period.type !== 'archived') invalid('unknown habit status.');
        const result: HabitBreak = { from: date(period.from), type: period.type };
        if (period.to !== undefined) {
          result.to = date(period.to);
          if (result.to <= result.from) invalid('a break must end after it starts.');
        }
        return result;
      });
    }
    const dates = [...habit.completions, ...Object.keys(habit.amounts ?? {}), ...(habit.rules ?? []).map(rule => rule.from), ...(habit.breaks ?? []).map(period => period.from)];
    if (dates.some(day => day < habit.created)) invalid('habit history precedes its creation date.');
    return habit;
  });
  unique(habits.map(habit => habit.id), 'habit IDs');
  return habits;
}

export function createBackup(habits: Habit[]): Backup {
  return { format: 'daymark', version: 1, exportedAt: new Date().toISOString(), habits: validateBackupHabits(habits) };
}
export function parseBackup(contents: string): Backup {
  let value: unknown;
  try { value = JSON.parse(contents); }
  catch { invalid('the file is not valid JSON.'); }
  const data = record(value);
  if (data.format !== 'daymark' || data.version !== 1) invalid('unsupported format or version. Choose a Daymark version 1 backup.');
  if (typeof data.exportedAt !== 'string' || !Number.isFinite(Date.parse(data.exportedAt))) invalid('check export time.');
  return { format: 'daymark', version: 1, exportedAt: data.exportedAt, habits: validateBackupHabits(data.habits) };
}
