import { describe, expect, it } from 'vitest';
import { createBackup, parseBackup } from './backup';
import type { Habit } from './storage';

const habit: Habit = {
  id: 'water', name: 'Drink water', description: '', category: 'Wellness', color: 'blue',
  created: '2026-12-01', reminder: '09:30', completions: ['2026-12-02'],
  rules: [
    { from: '2026-12-01', schedule: { type: 'weekdays', days: [1, 3, 5] }, goal: { type: 'check' } },
    { from: '2026-12-10', schedule: { type: 'weekly', times: 3 }, goal: { type: 'quantity', target: 8, unit: 'glasses' } },
  ],
  amounts: { '2026-12-11': 4.5, '2026-12-12': 8 },
  breaks: [{ from: '2026-12-15', to: '2026-12-18', type: 'paused' }, { from: '2026-12-20', type: 'archived' }],
};
const contents = (habits: unknown = [habit], version = 1) => JSON.stringify({ format: 'daymark', version, exportedAt: '2026-12-30T12:00:00Z', habits });

describe('Daymark backups', () => {
  it('round-trips full habit history and legacy habits without optional fields', () => {
    const legacy: Habit = { id: 'read', name: 'Read', description: '', category: 'Learning', color: 'sage', created: '2026-12-01', reminder: '', completions: [] };
    const backup = parseBackup(JSON.stringify(createBackup([habit, legacy])));
    expect(backup.habits).toEqual([habit, legacy]);
    expect(parseBackup(contents([])).habits).toEqual([]);
  });
  it('rejects invalid JSON, unsupported formats and duplicate IDs', () => {
    expect(() => parseBackup('{')).toThrow('not valid JSON');
    expect(() => parseBackup(contents([], 2))).toThrow('unsupported format or version');
    expect(() => parseBackup(contents([habit, habit]))).toThrow('duplicate habit IDs');
  });
  it.each([
    { created: '2026-02-30' },
    { completions: ['2026-13-01'] },
    { completions: ['2026-11-30'] },
    { reminder: '25:00' },
    { amounts: { '2026-12-11': -1 } },
    { amounts: [] },
    { rules: [{ from: '2026-12-10', schedule: { type: 'weekly', times: 8 }, goal: { type: 'check' } }] },
    { rules: [{ from: '2026-12-10', schedule: { type: 'unknown' }, goal: { type: 'check' } }] },
    { rules: [{ from: '2026-12-10', schedule: { type: 'daily' }, goal: { type: 'quantity', target: 0, unit: 'pages' } }] },
    { breaks: [{ from: '2026-12-15', to: '2026-12-14', type: 'paused' }] },
  ])('rejects malformed history or settings: %j', change => {
    expect(() => parseBackup(contents([{ ...habit, ...change }]))).toThrow();
  });
});
