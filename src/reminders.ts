import type { Habit } from './storage';
import { localDate } from './dates';

export function reminderDue(habit: Habit, now: Date): boolean {
  const today = localDate(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return Boolean(habit.reminder && habit.reminder <= time && habit.created <= today && !habit.completions.includes(today));
}
