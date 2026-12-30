import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { changeHabitStatus, claimReminder, deleteHabit, loadHabits, saveHabit, toggleCompletion, updateQuantity, type Habit } from './storage';
import { completedOn, ruleOn, statusOn } from './habits';

const habit: Habit = {
  id: 'read', name: 'Read', description: '', category: 'Learning', color: 'sage',
  created: '2026-12-29', reminder: '09:00', completions: [],
};
describe('persistent local habits', () => {
  it('creates, checks in, edits without losing check-ins, undoes, and deletes', async () => {
    await saveHabit(habit);
    expect(await toggleCompletion(habit.id, '2026-12-30')).toBe(true);
    await saveHabit({ ...habit, name: 'Read a chapter' });
    expect(await loadHabits()).toEqual([{ ...habit, name: 'Read a chapter', completions: ['2026-12-30'] }]);
    expect(await toggleCompletion(habit.id, '2026-12-30')).toBe(false);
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
  it('persists quantities atomically, completes only at target, and keeps amounts during edits', async () => {
    await saveHabit(habit, { from: habit.created, schedule: { type: 'daily' }, goal: { type: 'quantity', target: 3, unit: 'pages' } });
    await Promise.all([updateQuantity(habit.id, '2026-12-30', 1, true), updateQuantity(habit.id, '2026-12-30', 1, true)]);
    expect((await loadHabits())[0].amounts?.['2026-12-30']).toBe(2);
    expect(completedOn((await loadHabits())[0], '2026-12-30')).toBe(false);
    await updateQuantity(habit.id, '2026-12-30', 1, true);
    await saveHabit({ ...habit, name: 'Read more' });
    expect(completedOn((await loadHabits())[0], '2026-12-30')).toBe(true);
    expect((await loadHabits())[0].amounts?.['2026-12-30']).toBe(3);
    await toggleCompletion(habit.id, '2026-12-30');
    expect((await loadHabits())[0].amounts?.['2026-12-30']).toBe(0);
    await expect(updateQuantity(habit.id, '2026-12-30', -1)).rejects.toThrow('amount');
    await expect(updateQuantity(habit.id, '2026-12-30', Infinity)).rejects.toThrow('amount');
    await updateQuantity(habit.id, '2026-12-30', 0.005);
    await updateQuantity(habit.id, '2026-12-30', 1, true);
    expect((await loadHabits())[0].amounts?.['2026-12-30']).toBe(1.005);
    await deleteHabit(habit.id);
  });
  it('versions rule changes without rewriting previous-day goals or check-ins', async () => {
    await saveHabit(habit);
    await toggleCompletion(habit.id, '2026-12-29');
    await toggleCompletion(habit.id, '2026-12-30');
    await saveHabit(habit, { from: '2026-12-30', schedule: { type: 'weekly', times: 2 }, goal: { type: 'quantity', target: 8, unit: 'glasses' } });
    let saved = (await loadHabits())[0];
    expect(ruleOn(saved, '2026-12-29').goal.type).toBe('check');
    expect(saved.completions).toEqual(['2026-12-29', '2026-12-30']);
    expect(saved.amounts?.['2026-12-30']).toBe(8);
    await saveHabit(habit, { from: '2026-12-30', schedule: { type: 'weekly', times: 2 }, goal: { type: 'quantity', target: 10, unit: 'glasses' } });
    saved = (await loadHabits())[0];
    expect(saved.rules).toHaveLength(1);
    expect(completedOn(saved, '2026-12-30')).toBe(false);
    expect(completedOn(saved, '2026-12-29')).toBe(true);
    await deleteHabit(habit.id);
  });
  it('archives, restores and schedules a pause while preserving history and stopping new check-ins', async () => {
    await saveHabit(habit);
    await toggleCompletion(habit.id, '2026-12-29');
    await changeHabitStatus(habit.id, 'archived', '2026-12-30');
    expect(statusOn((await loadHabits())[0], '2026-12-30')).toBe('archived');
    await expect(toggleCompletion(habit.id, '2026-12-30')).rejects.toThrow('not active');
    await changeHabitStatus(habit.id, 'active', '2026-12-30');
    await changeHabitStatus(habit.id, 'paused', '2026-12-30', '2027-01-02');
    const saved = (await loadHabits())[0];
    expect(saved.completions).toEqual(['2026-12-29']);
    expect(statusOn(saved, '2027-01-01')).toBe('paused');
    expect(statusOn(saved, '2027-01-02')).toBe('active');
    await expect(changeHabitStatus(habit.id, 'paused', '2026-12-30', '2026-12-29')).rejects.toThrow('after today');
    await deleteHabit(habit.id);
  });
});
