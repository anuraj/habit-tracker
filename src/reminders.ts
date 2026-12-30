import type { Habit } from './storage';
import { localDate } from './dates';
import { needsCheckIn } from './habits';

export function reminderDue(habit: Habit, now: Date): boolean {
  const today = localDate(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return Boolean(habit.reminder && habit.reminder <= time && needsCheckIn(habit, today));
}
