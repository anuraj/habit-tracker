export type Habit = {
  id: string;
  name: string;
  description: string;
  category: string;
  color: string;
  created: string;
  reminder: string;
  completions: string[];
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

export function saveHabit(habit: Habit): Promise<void> {
  return transaction('habits', 'readwrite', (store, set) => {
    const request = store.get(habit.id);
    request.onsuccess = () => {
      const existing = request.result as Habit | undefined;
      store.put({ ...habit, completions: existing?.completions ?? habit.completions });
      set(undefined);
    };
  });
}

export function deleteHabit(id: string): Promise<void> {
  return transaction('habits', 'readwrite', (store, set) => { store.delete(id); set(undefined); });
}

export function toggleCompletion(id: string, day: string): Promise<void> {
  return transaction('habits', 'readwrite', (store, set, fail) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const habit = request.result as Habit | undefined;
      if (!habit) {
        fail(new Error('This habit no longer exists. Reload to see the latest habits.'));
        return;
      }
      const completions = habit.completions.includes(day)
        ? habit.completions.filter(value => value !== day)
        : [...habit.completions, day].sort();
      store.put({ ...habit, completions });
      set(undefined);
    };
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
