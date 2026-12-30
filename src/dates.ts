export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function shiftDate(day: string, offset: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, date + offset));
  return shifted.toISOString().slice(0, 10);
}

export function displayDate(day: string, options: Intl.DateTimeFormatOptions): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12).toLocaleDateString(undefined, options);
}

export function streaks(completions: string[], today = localDate()) {
  const days = [...new Set(completions.filter(day => day <= today))].sort();
  const completed = new Set(days);
  let cursor = completed.has(today) ? today : shiftDate(today, -1);
  let current = 0;
  while (completed.has(cursor)) {
    current++;
    cursor = shiftDate(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let previous = '';
  for (const day of days) {
    run = previous && shiftDate(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return { current, best };
}
