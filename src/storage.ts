import { localDate } from './dates';
import { validateBackupHabits } from './backup';
import { amountOn, completedOn, ruleOn, scheduledOn, statusOn, validateRule, type HabitBreak, type HabitRule } from './habits';

export type Habit = {
  id: string;
  name: string;
  description: string;
  category: string;
  color: string;
  created: string;
  reminder: string;
  completions: string[];
  rules?: HabitRule[];
  amounts?: Record<string, number>;
  breaks?: HabitBreak[];
};

let database: Promise<IDBDatabase> | undefined;
function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('daymark', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('habits', { keyPath: 'id' });
        request.result.createObjectStore('reminders');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { database = undefined; reject(request.error); };
      request.onblocked = () => { database = undefined; reject(new Error('Close other Daymark tabs to finish opening storage.')); };
    });
  }
  return database;
}

async function transaction<T>(
  store: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore, setResult: (value: T) => void, fail: (error: Error) => void) => void,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error('Local storage operation failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('Local storage operation was interrupted.'));
    operation(tx.objectStore(store), value => { result = value; }, error => {
      reject(error);
      tx.abort();
    });
  });
}

export function loadHabits(): Promise<Habit[]> {
  return transaction('habits', 'readonly', (store, set) => {
    store.getAll().onsuccess = event => set((event.target as IDBRequest<Habit[]>).result);
  });
}

export function replaceHabits(habits: Habit[]): Promise<void> {
  const validated = validateBackupHabits(habits);
  return transaction('habits', 'readwrite', (store, set, fail) => {
    try {
      store.clear();
      for (const habit of validated) store.put(habit);
      set(undefined);
    } catch (error) {
      fail(error instanceof Error ? error : new Error('Could not restore your habits.'));
    }
  });
}

export async function saveHabit(habit: Habit, rule?: HabitRule): Promise<void> {
  if (rule) validateRule(rule);
  return transaction('habits', 'readwrite', (store, set) => {
    const request = store.get(habit.id);
    request.onsuccess = () => {
      const existing = request.result as Habit | undefined;
      const updated: Habit = { ...habit, ...(existing ? {
        completions: existing.completions, rules: existing.rules,
        amounts: existing.amounts, breaks: existing.breaks,
      } : {}) };
      if (rule) {
        const previous = ruleOn(updated, rule.from);
        if (!existing || JSON.stringify(previous.schedule) !== JSON.stringify(rule.schedule) || JSON.stringify(previous.goal) !== JSON.stringify(rule.goal)) {
          updated.rules = [...(updated.rules ?? []), rule].filter((entry, index, entries) =>
            entry.from !== rule.from || index === entries.length - 1,
          ).sort((a, b) => a.from.localeCompare(b.from));
          if (previous.goal.type === 'check' && rule.goal.type === 'quantity' && updated.completions.includes(rule.from)) {
            updated.amounts = { ...updated.amounts, [rule.from]: rule.goal.target };
          }
          updated.completions = [...new Set([...updated.completions, ...Object.keys(updated.amounts ?? {})])]
            .filter(day => completedOn(updated, day)).sort();
        }
      }
      store.put(updated);
      set(undefined);
    };
  });
}

export function deleteHabit(id: string): Promise<void> {
  return transaction('habits', 'readwrite', (store, set) => { store.delete(id); set(undefined); });
}

export function toggleCompletion(id: string, day: string): Promise<boolean> {
  return updateHabit(id, (habit, fail) => {
    if (!canChangeDay(habit, day)) { fail(new Error('This day is not active or scheduled for this habit.')); return false; }
    const done = completedOn(habit, day);
    const goal = ruleOn(habit, day).goal;
    if (goal.type === 'quantity') habit.amounts = { ...habit.amounts, [day]: done ? 0 : goal.target };
    habit.completions = done ? habit.completions.filter(value => value !== day) : [...new Set([...habit.completions, day])].sort();
    return !done;
  });
}

export function completeReminder(id: string, day: string): Promise<'completed' | 'already-completed'> {
  return updateHabit(id, (habit, fail) => {
    if (day !== localDate()) {
      fail(new Error('This reminder is no longer for today. Open history to update an earlier check-in.'));
      return 'already-completed';
    }
    if (completedOn(habit, day)) return 'already-completed';
    if (!scheduledOn(habit, day)) {
      fail(new Error('This habit is no longer active or scheduled for today.'));
      return 'already-completed';
    }
    const goal = ruleOn(habit, day).goal;
    if (goal.type === 'quantity') habit.amounts = { ...habit.amounts, [day]: goal.target };
    habit.completions = [...new Set([...habit.completions, day])].sort();
    return 'completed';
  });
}

function canChangeDay(habit: Habit, day: string): boolean {
  return day >= habit.created && day <= localDate() && (scheduledOn(habit, day) || completedOn(habit, day) || amountOn(habit, day) > 0);
}

function updateHabit<T>(id: string, change: (habit: Habit, fail: (error: Error) => void) => T): Promise<T> {
  return transaction('habits', 'readwrite', (store, set, fail) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const habit = request.result as Habit | undefined;
      if (!habit) {
        fail(new Error('This habit no longer exists. Reload to see the latest habits.'));
        return;
      }
      let failed = false;
      const result = change(habit, error => { failed = true; fail(error); });
      if (failed) return;
      store.put(habit);
      set(result);
    };
  });
}

export function updateQuantity(id: string, day: string, value: number, relative = false): Promise<void> {
  return updateHabit(id, (habit, fail) => {
    const goal = ruleOn(habit, day).goal;
    const amount = relative ? Number((amountOn(habit, day) + value).toPrecision(15)) : value;
    if (!canChangeDay(habit, day) || goal.type !== 'quantity' || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
      fail(new Error('Enter an amount from 0 to 1,000,000 for an active quantity goal.'));
      return;
    }
    habit.amounts = { ...habit.amounts, [day]: amount };
    habit.completions = habit.completions.filter(entry => entry !== day);
    if (amount >= goal.target) habit.completions.push(day);
    habit.completions.sort();
  });
}

export async function changeHabitStatus(id: string, status: 'active' | 'paused' | 'archived', day = localDate(), resumeOn?: string): Promise<void> {
  if (resumeOn && (resumeOn <= day || !/^\d{4}-\d{2}-\d{2}$/.test(resumeOn))) throw new Error('Resume date must be after today.');
  return updateHabit(id, habit => {
    if (statusOn(habit, day) === status && !resumeOn) return;
    const periods = (habit.breaks ?? []).map(period =>
      period.from <= day && (!period.to || day < period.to) ? { ...period, to: day } : period,
    ).filter(period => period.from !== period.to);
    if (status !== 'active') periods.push({ from: day, type: status, ...(status === 'paused' && resumeOn ? { to: resumeOn } : {}) });
    habit.breaks = periods;
  });
}

// Claim before displaying so concurrent tabs cannot send the same daily reminder.
export function claimReminder(key: string): Promise<boolean> {
  return transaction('reminders', 'readwrite', (store, set) => {
    store.get(key).onsuccess = event => {
      const exists = (event.target as IDBRequest<boolean | undefined>).result;
      if (!exists) store.put(true, key);
      set(!exists);
    };
  });
}
