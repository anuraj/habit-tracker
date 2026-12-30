import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { claimReminder, deleteHabit, loadHabits, saveHabit, toggleCompletion, type Habit } from './storage';

const habit: Habit = {
  id: 'read', name: 'Read', description: '', category: 'Learning', color: 'sage',
  created: '2026-12-29', reminder: '09:00', completions: [],
};
describe('persistent local habits', () => {
  it('creates, checks in, edits without losing check-ins, undoes, and deletes', async () => {
    await saveHabit(habit);
    await toggleCompletion(habit.id, '2026-12-30');
    await saveHabit({ ...habit, name: 'Read a chapter' });
    expect(await loadHabits()).toEqual([{ ...habit, name: 'Read a chapter', completions: ['2026-12-30'] }]);
    await toggleCompletion(habit.id, '2026-12-30');
    expect((await loadHabits())[0].completions).toEqual([]);
    await deleteHabit(habit.id);
    expect(await loadHabits()).toEqual([]);
  });
  it('serializes concurrent check-ins without dropping changes', async () => {
    await saveHabit(habit);
    await Promise.all([toggleCompletion(habit.id, '2026-12-29'), toggleCompletion(habit.id, '2026-12-30')]);
    expect((await loadHabits())[0].completions).toEqual(['2026-12-29', '2026-12-30']);
    await deleteHabit(habit.id);
  });
  it('claims a daily reminder once even across simultaneous requests', async () => {
    expect((await Promise.all([claimReminder('read:2026-12-30'), claimReminder('read:2026-12-30')])).sort()).toEqual([false, true]);
    expect(await claimReminder('read:2026-12-30')).toBe(false);
    expect(await claimReminder('read:2026-12-31')).toBe(true);
  });
  it('reports a missing habit instead of pretending to save a check-in', async () => {
    await expect(toggleCompletion('deleted-habit', '2026-12-30')).rejects.toThrow('no longer exists');
  });
});
