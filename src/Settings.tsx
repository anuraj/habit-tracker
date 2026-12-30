import { useRef, useState } from 'react';
import { ArrowDownToLine, Bell, Volume2 } from 'lucide-react';
import { createBackup, maxBackupBytes, parseBackup, type Backup } from './backup';
import { localDate } from './dates';
import { loadHabits, type Habit } from './storage';

type Props = {
  busy: boolean;
  remindersEnabled: boolean;
  soundEnabled: boolean;
  permission: NotificationPermission | 'unsupported';
  onReminders: () => void;
  onSound: () => void;
  onRestore: (habits: Habit[]) => Promise<boolean>;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
};
const reason = (error: unknown) => error instanceof Error ? error.message : 'Please try again.';

export default function Settings({ busy, remindersEnabled, soundEnabled, permission, onReminders, onSound, onRestore, onError, onNotice }: Props) {
  const [working, setWorking] = useState(false);
  const [pending, setPending] = useState<Backup | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const disabled = busy || working;

  async function download() {
    setWorking(true);
    onError('');
    try {
      const contents = JSON.stringify(createBackup(await loadHabits()), null, 2);
      const blob = new Blob([contents], { type: 'application/json' });
      if (blob.size > maxBackupBytes) throw new Error('This backup exceeds the 10 MB restore limit.');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `daymark-backup-${localDate()}.json`;
      document.body.append(link);
      try { link.click(); onNotice('Backup download requested. Keep the file somewhere safe.'); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch (error) { onError(`Could not export your backup: ${reason(error)}`); }
    finally { setWorking(false); }
  }
  async function readFile(file: File) {
    setWorking(true);
    setPending(null);
    onError('');
    try {
      if (file.size > maxBackupBytes) throw new Error('Choose a backup no larger than 10 MB.');
      setPending(parseBackup(await file.text()));
    } catch (error) { onError(`Could not read your backup: ${reason(error)}`); }
    finally {
      setWorking(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  async function restore() {
    if (!pending) return;
    setWorking(true);
    try { if (await onRestore(pending.habits)) setPending(null); }
    finally { setWorking(false); }
  }

  return <div className="settings-panel">
    <section className="settings-card" aria-labelledby="backup-title">
      <h2 id="backup-title">Backup and restore</h2>
      <p>Save all habits, check-ins, quantities, schedules, and pause/archive history to a JSON file. Files stay on your device; there is no cloud upload.</p>
      <p>Backups do not include appearance, notification permissions, or device preferences. Files are not encrypted, so keep them private.</p>
      <div className="settings-actions">
        <button className="secondary" disabled={disabled} onClick={() => void download()}><ArrowDownToLine size={16} />Export backup</button>
        <label className="backup-file">Choose backup to restore<input ref={fileInput} type="file" accept=".json,application/json" disabled={disabled} onChange={event => {
          const file = event.target.files?.[0];
          if (file) void readFile(file);
        }} /></label>
      </div>
      <p>Maximum file size: 10 MB. Export a backup of your current data before replacing it.</p>
      {pending && <div className="restore-confirmation" role="region" aria-label="Confirm backup restore">
        <h3>Replace all existing habits?</h3>
        <p>This backup contains {pending.habits.length} {pending.habits.length === 1 ? 'habit' : 'habits'} and was exported {new Date(pending.exportedAt).toLocaleString()}. Restoring permanently replaces every current habit and its history, including paused and archived habits. This cannot be undone without another backup.</p>
        {pending.habits.length === 0 && <p><strong>This empty backup will remove all your habits.</strong></p>}
        <div className="settings-actions"><button className="secondary" disabled={disabled} onClick={() => setPending(null)}>Cancel restore</button><button className="primary" disabled={disabled} onClick={() => void restore()}>Replace all habits</button></div>
      </div>}
    </section>
    <section className="settings-card" aria-labelledby="notifications-title">
      <h2 id="notifications-title">Notifications and sound</h2>
      <div className="settings-option"><Bell size={22} aria-hidden="true" /><div><h3>Daily reminders</h3><p>Set a reminder time in each habit. Reminders run only while Daymark is open and the habit is due.</p>
        {permission === 'denied' && <p>Notifications blocked: allow this site in browser settings.</p>}
        {permission === 'unsupported' && <p>Notifications are not supported here. On iOS, installation may be required.</p>}
      </div><button className="secondary" aria-pressed={remindersEnabled} disabled={disabled || (permission === 'unsupported' && !remindersEnabled)} onClick={onReminders}>{remindersEnabled ? 'Turn off reminders' : 'Enable reminders'}</button></div>
      <div className="settings-option"><Volume2 size={22} aria-hidden="true" /><div><h3>Check-in sound</h3><p>A short sound on successful check-ins, when the browser permits audio. Visual confirmations always stay on.</p></div><button className="secondary" aria-pressed={soundEnabled} disabled={disabled} onClick={onSound}>Check-in sound: {soundEnabled ? 'On' : 'Off'}</button></div>
    </section>
  </div>;
}
