import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, Bell, Check, CheckCheck, ChevronRight, Flame, Flower2, Leaf, MoreHorizontal, Plus, Sprout, Target, Trash2, Trophy, Wifi, WifiOff, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { QRCodeSVG } from 'qrcode.react';
import { displayDate, localDate, shiftDate, streaks } from './dates';
import { claimReminder, deleteHabit, loadHabits, saveHabit, toggleCompletion, type Habit } from './storage';
import { reminderDue } from './reminders';

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
type InstallationNavigator = Navigator & {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<{ platform: string; id?: string; url?: string }[]>;
};
const siteUrl = 'https://anuraj.github.io/habit-tracker/';
const manifestUrl = `${siteUrl}manifest.webmanifest`;
const runningInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as InstallationNavigator).standalone === true;
const colors = ['sage', 'peach', 'blue', 'lavender'];
const categories = ['Wellness', 'Movement', 'Learning', 'Mindfulness', 'Personal'];
const suggestions = [
  { name: 'Drink more water', description: 'A little hydration goes a long way.', category: 'Wellness', color: 'blue' },
  { name: 'Read for 15 minutes', description: 'Make room for a new perspective.', category: 'Learning', color: 'peach' },
  { name: 'Take a mindful moment', description: 'Pause, breathe, and begin again.', category: 'Mindfulness', color: 'sage' },
];
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export default function App() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState(localDate());
  const [selected, setSelected] = useState(localDate());
  const [view, setView] = useState<'today' | 'history'>('today');
  const [filter, setFilter] = useState('All habits');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [offlineReady, setOfflineReady] = useState(false);
  const [update, setUpdate] = useState<(() => Promise<void>) | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(runningInstalled);
  const [installationChecked, setInstallationChecked] = useState(false);
  const installedThisSession = useRef(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    'Notification' in window ? Notification.permission : 'unsupported',
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const reminders = useRef(false);
  const reminderChecking = useRef(false);
  const activeDay = view === 'today' ? today : selected;

  async function refresh() { setHabits(await loadHabits()); }
  useEffect(() => {
    refresh().catch(error => setError(`Could not read your habits: ${errorMessage(error)}`)).finally(() => setLoading(false));
    try {
      const enabled = localStorage.getItem('daymark-reminders') === 'enabled';
      setRemindersEnabled(enabled);
      reminders.current = enabled;
    } catch (error) { setError(`Could not read reminder preferences: ${errorMessage(error)}`); }
    const updateSW = registerSW({
      onOfflineReady: () => setOfflineReady(true),
      onRegisteredSW: (_url, registration) => { if (registration?.active) setOfflineReady(true); },
      onNeedRefresh: () => setUpdate(() => () => updateSW(true)),
      onRegisterError: error => setError(`Offline setup failed: ${errorMessage(error)}`),
    });
    const handleOnline = () => setOnline(navigator.onLine);
    const handleInstall = (event: Event) => {
      event.preventDefault();
      installedThisSession.current = false;
      setAppInstalled(false);
      setInstall(event as InstallEvent);
    };
    const installed = () => {
      installedThisSession.current = true;
      setAppInstalled(true);
      setInstall(null);
      setNotice('Daymark is installed. Make yourself at home.');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setToday(localDate());
        refresh().catch(error => setError(errorMessage(error)));
        setPermission('Notification' in window ? Notification.permission : 'unsupported');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOnline);
    window.addEventListener('beforeinstallprompt', handleInstall);
    window.addEventListener('appinstalled', installed);
    document.addEventListener('visibilitychange', handleVisibility);
    const clock = window.setInterval(() => setToday(localDate()), 15_000);
    return () => {
      clearInterval(clock);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOnline);
      window.removeEventListener('beforeinstallprompt', handleInstall);
      window.removeEventListener('appinstalled', installed);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const standalone = window.matchMedia('(display-mode: standalone)');
    async function checkInstallation() {
      if (runningInstalled() || installedThisSession.current) {
        if (active) { setAppInstalled(true); setInstallationChecked(true); }
        return;
      }
      const installationNavigator = navigator as InstallationNavigator;
      if (installationNavigator.getInstalledRelatedApps && window.self === window.top) {
        try {
          const apps = await installationNavigator.getInstalledRelatedApps();
          if (active) setAppInstalled(runningInstalled() || installedThisSession.current || apps.some(app =>
            app.platform === 'webapp' && (app.url === manifestUrl || app.id === siteUrl),
          ));
        } catch (error) {
          if (active) setError(`Could not check whether Daymark is installed: ${errorMessage(error)}`);
        } finally {
          if (active) setInstallationChecked(true);
        }
      } else if (active) { setAppInstalled(false); setInstallationChecked(true); }
    }
    const visible = () => { if (document.visibilityState === 'visible') void checkInstallation(); };
    void checkInstallation();
    standalone.addEventListener('change', checkInstallation);
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      standalone.removeEventListener('change', checkInstallation);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  useEffect(() => {
    async function checkReminders() {
      if (!reminders.current || reminderChecking.current || !('Notification' in window) || Notification.permission !== 'granted') return;
      reminderChecking.current = true;
      try {
        const now = new Date();
        const latest = await loadHabits();
        for (const habit of latest.filter(habit => reminderDue(habit, now))) {
          if (!reminders.current) break;
          if (await claimReminder(`${habit.id}:${localDate(now)}`)) {
            const options: NotificationOptions = {
              body: 'A small step counts. Your habit is ready when you are.',
              icon: `${import.meta.env.BASE_URL}icon-192.png`,
              tag: `${habit.id}:${localDate(now)}`,
            };
            const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL) : undefined;
            if (registration) await registration.showNotification(habit.name, options);
            else new Notification(habit.name, options);
          }
        }
      } catch (error) { setError(`Could not send a reminder: ${errorMessage(error)}`); }
      finally { reminderChecking.current = false; }
    }
    void checkReminders();
    const interval = window.setInterval(() => void checkReminders(), 30_000);
    return () => clearInterval(interval);
  }, [remindersEnabled]);

  async function mutate(action: () => Promise<void>, message?: string) {
    setBusy(true);
    setError('');
    try { await action(); await refresh(); if (message) setNotice(message); return true; }
    catch (error) { setError(`Could not save your change: ${errorMessage(error)}`); return false; }
    finally { setBusy(false); }
  }
  function openEditor(habit?: Habit, suggestion?: typeof suggestions[number]) {
    setEditing(habit ?? {
      id: crypto.randomUUID(), name: suggestion?.name ?? '', description: suggestion?.description ?? '',
      category: suggestion?.category ?? 'Wellness', color: suggestion?.color ?? 'sage',
      created: today, reminder: '', completions: [],
    });
    dialog.current?.showModal();
  }
  async function submitHabit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    if (!name) { setError('Give your habit a name before saving.'); return; }
    const habit = { ...editing, name, description: String(data.get('description') ?? '').trim(), category: String(data.get('category')), color: String(data.get('color')), reminder: String(data.get('reminder') ?? '') };
    if (await mutate(() => saveHabit(habit), 'Habit saved. Small steps start here.')) dialog.current?.close();
  }
  async function toggleReminders() {
    try {
      if (remindersEnabled) {
        localStorage.setItem('daymark-reminders', 'disabled');
        reminders.current = false; setRemindersEnabled(false); return;
      }
      if (!('Notification' in window)) { setNotice('This browser does not support notifications. You can still track every habit.'); return; }
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        localStorage.setItem('daymark-reminders', 'enabled');
        reminders.current = true; setRemindersEnabled(true);
        setNotice('Reminders enabled. Keep Daymark open for reminders to run.');
      } else setNotice(result === 'denied' ? 'Notifications are blocked. Change this site’s notification permission in browser settings to enable them.' : 'Permission was not granted. Reminders remain off.');
    } catch (error) { setError(`Could not enable reminders: ${errorMessage(error)}`); }
  }
  async function installApp() {
    if (!install) { setNotice('Install from your browser menu. On iPhone or iPad, open in Safari and choose Share → Add to Home Screen. Installation needs a supported browser and HTTPS.'); return; }
    try { await install.prompt(); await install.userChoice; setInstall(null); }
    catch (error) { setError(`Could not install: ${errorMessage(error)}`); }
  }

  const completed = habits.filter(habit => habit.completions.includes(activeDay)).length;
  const eligible = habits.filter(habit => habit.created <= activeDay);
  const percentage = eligible.length ? Math.round(completed / eligible.length * 100) : 0;
  const currentBest = Math.max(0, ...habits.map(habit => streaks(habit.completions, today).current));
  const allTimeBest = Math.max(0, ...habits.map(habit => streaks(habit.completions, today).best));
  const week = Array.from({ length: 7 }, (_, index) => shiftDate(activeDay, index - 6));
  const recent = Array.from({ length: 35 }, (_, index) => shiftDate(today, index - 34));
  const visible = eligible.filter(habit => filter === 'All habits' || (filter === 'To do' ? !habit.completions.includes(activeDay) : habit.completions.includes(activeDay)));

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href={import.meta.env.BASE_URL}><span className="brand-icon"><CheckCheck size={25} /></span>daymark<span className="brand-dot">.</span></a>
      <p className="brand-caption">A little better, every day.</p>
      <nav aria-label="Main navigation">
        <button aria-pressed={view === 'today'} className={view === 'today' ? 'nav-item active' : 'nav-item'} onClick={() => { setView('today'); setFilter('All habits'); }}><Target size={20} />Today<span className="nav-count" aria-hidden="true">{habits.length}</span></button>
        <button aria-pressed={view === 'history'} className={view === 'history' ? 'nav-item active' : 'nav-item'} onClick={() => { setView('history'); setSelected(today); setFilter('All habits'); }}><div className="history-icon" aria-hidden="true">▦</div>Your history</button>
      </nav>
      <div className="sidebar-note"><Sprout size={32} /><h3>Progress, not perfection.</h3><p>Every small step is a vote for the person you want to become.</p><span>Keep showing up.</span></div>
      <div className="sidebar-bottom">
        <button className="nav-item" onClick={() => void installApp()}><ArrowDownToLine size={19} />Install Daymark</button>
        <div className="local-note"><span className="status-dot" />Your habits stay on this device</div>
      </div>
    </aside>
    <main>
      <header className="topbar"><span><span className="tiny-leaf"><Leaf size={14} /></span> YOUR PERSONAL GROWTH SPACE</span><button className="mobile-install" onClick={() => void installApp()} aria-label="Install Daymark"><ArrowDownToLine size={14} />Install</button><div className={`connection ${online ? '' : 'offline'}`}>{online ? <Wifi size={15} /> : <WifiOff size={15} />}{online ? offlineReady ? 'Offline ready' : 'Local-first' : 'You’re offline'}</div></header>
      <div className="content">
        <section className="page-heading"><div><p className="eyebrow">{displayDate(activeDay, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h1>{view === 'today' ? 'Good habits. Great days.' : 'Look how far you’ve come.'}</h1><p>{view === 'today' ? 'A fresh chance to show up for yourself. One small step at a time.' : 'Every check-in tells a story. Revisit a day to update your progress.'}</p></div><button className="primary" disabled={loading || busy} onClick={() => openEditor()}><Plus size={19} />New habit</button></section>
        {error && <div className="message error" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={18} /></button></div>}
        {notice && <div className="message" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={18} /></button></div>}
        {update && <div className="message">A fresh version of Daymark is ready.<button onClick={() => void update().catch(error => setError(errorMessage(error)))}>Update app</button></div>}
        <section className="summary-grid" aria-label="Progress summary">
          <div className="summary-card progress-card"><span className="stat-icon"><CheckCheck size={21} /></span><div><p>{view === 'today' ? 'Today’s progress' : 'Day’s progress'}</p><h2>{completed}<span> / {eligible.length} habits</span></h2><div className="progress-track" role="progressbar" aria-label="Habits completed" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${percentage / 100})` }} /></div></div><span className="percentage">{percentage}%</span></div>
          <div className="summary-card"><span className="stat-icon warm"><Flame size={22} /></span><div><p>Longest current streak</p><h2>{currentBest}<span> {currentBest === 1 ? 'day' : 'days'}</span></h2><small>Keep the momentum going</small></div></div>
          <div className="summary-card"><span className="stat-icon purple"><Trophy size={21} /></span><div><p>Personal best</p><h2>{allTimeBest}<span> {allTimeBest === 1 ? 'day' : 'days'}</span></h2><small>Your best-ever habit streak</small></div></div>
        </section>
        {view === 'history' && <section className="history-panel"><div className="section-title"><h2>Your last 35 days</h2><span>Click a day to explore</span></div><div className="heatmap">{recent.map(day => {
          const count = habits.filter(habit => habit.completions.includes(day)).length;
          const total = habits.filter(habit => habit.created <= day).length;
          return <button key={day} className={`${count ? count === total ? 'full' : 'partial' : ''} ${selected === day ? 'selected' : ''}`} title={`${day}: ${count} of ${total} habits`} aria-label={`${displayDate(day, { month: 'long', day: 'numeric' })}: ${count} of ${total} habits completed`} aria-pressed={selected === day} onClick={() => setSelected(day)}>{Number(day.slice(-2))}</button>;
        })}</div><label className="date-picker">Explore any date<input type="date" value={selected} max={today} onChange={event => { if (event.target.value && event.target.value <= today) setSelected(event.target.value); }} /></label></section>}
        <section className="habits-section">
          <div className="section-title"><h2>{view === 'today' ? 'Your daily habits' : `Habits for ${displayDate(selected, { month: 'short', day: 'numeric' })}`}<span className="pill">{eligible.length}</span></h2><span className="section-hint">Small actions. Lasting change.</span></div>
          <div className="habit-toolbar"><div className="tabs" aria-label="Filter habits">{['All habits', 'To do', 'Completed'].map(value => <button key={value} aria-pressed={filter === value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{value}</button>)}</div><span className="week-caption">LAST 7 DAYS <ChevronRight size={14} /></span></div>
          {loading ? <div className="empty-state" role="status">Opening your growth space…</div> : visible.length === 0 ? <div className="empty-state"><span className="empty-icon"><Sprout size={34} /></span><h3>{habits.length === 0 ? 'Your next chapter starts small.' : filter === 'To do' && eligible.length > 0 ? 'A little celebration is in order.' : 'A clean slate.'}</h3><p>{habits.length === 0 ? 'Add your first habit and turn a little intention into a daily ritual.' : 'No habits in this view. Every day is a new opportunity.'}</p>{habits.length === 0 && <button className="primary" disabled={busy} onClick={() => openEditor()}><Plus size={17} />Create your first habit</button>}</div> : <div className="habit-list">{visible.map(habit => {
            const done = habit.completions.includes(activeDay);
            const streak = streaks(habit.completions, today);
            return <article className={`habit-card ${done ? 'is-complete' : ''}`} key={habit.id}>
              <button className={`check-button ${done ? 'checked' : ''}`} aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name} for ${activeDay}`} aria-pressed={done} disabled={busy} onClick={() => void mutate(() => toggleCompletion(habit.id, activeDay), done ? 'Check-in undone.' : 'Nice work. That small step counts.')}><Check size={20} /></button>
              <span className={`habit-symbol ${habit.color}`}>{habit.category === 'Movement' ? <Flame size={23} /> : habit.category === 'Mindfulness' ? <Flower2 size={23} /> : <Leaf size={23} />}</span>
              <div className="habit-info"><h3>{habit.name}</h3><p>{habit.description || 'One small step, every day.'}</p><div className="habit-meta"><span className={`category ${habit.color}`}>{habit.category}</span><span className={streak.current ? 'streak has-streak' : 'streak'}><Flame size={13} />{streak.current} day streak</span>{habit.reminder && <span className="reminder-time"><Bell size={12} />{habit.reminder}</span>}</div></div>
              <div className="week-dots" aria-label={`Recent history for ${habit.name}`}>{week.map(day => <div key={day}><span>{displayDate(day, { weekday: 'narrow' })}</span><button disabled={busy || day < habit.created} className={`${habit.completions.includes(day) ? 'done' : ''} ${day === activeDay ? 'today' : ''}`} aria-label={`${habit.name}, ${day}, ${habit.completions.includes(day) ? 'completed; undo' : 'not completed; complete'}`} aria-pressed={habit.completions.includes(day)} onClick={() => void mutate(() => toggleCompletion(habit.id, day))}>{habit.completions.includes(day) ? <Check size={13} /> : <span className="dot" />}</button></div>)}</div>
              <button className="edit-button" aria-label={`Edit ${habit.name}`} disabled={busy} onClick={() => openEditor(habit)}><MoreHorizontal size={21} /></button>
            </article>;
          })}</div>}
        </section>
        {habits.length === 0 && !loading && <section className="suggestions"><div className="section-title"><h2>A little inspiration</h2><span>Make it your own</span></div><div className="suggestion-grid">{suggestions.map(suggestion => <button key={suggestion.name} disabled={busy} onClick={() => openEditor(undefined, suggestion)}><span className={`habit-symbol ${suggestion.color}`}><Leaf size={20} /></span><div><strong>{suggestion.name}</strong><small>{suggestion.category}</small></div><Plus size={17} /></button>)}</div></section>}
        <section className="reminder-banner"><span className="bell-art"><Bell size={25} /></span><div><h3>A gentle nudge, when you need it.</h3><p>Set a time on each habit. Reminders run only while Daymark is open.</p>{permission === 'denied' && <small>Notifications blocked: allow this site in browser settings.</small>}{permission === 'unsupported' && <small>Notifications aren’t supported here. On iOS, installation may be required.</small>}</div><button className="secondary" onClick={() => void toggleReminders()} disabled={permission === 'unsupported' && !remindersEnabled}>{remindersEnabled ? 'Turn off reminders' : 'Enable reminders'}<ArrowRight size={16} /></button></section>
        {installationChecked && !appInstalled && <section className="qr-card" aria-labelledby="qr-heading">
          <QRCodeSVG value={siteUrl} size={132} level="M" marginSize={4} title="Scan to open Daymark on GitHub Pages" />
          <div><h3 id="qr-heading">Take your next step on your phone.</h3><p>Scan to open Daymark, then install it from your browser.</p><a href={siteUrl}>anuraj.github.io/habit-tracker/</a><small>This opens the app; your habits stay on the device where you saved them.</small></div>
        </section>}
        <footer><span><Leaf size={14} />Built for a little more you.</span><span>Private by design. Saved on your device.</span></footer>
      </div>
    </main>
    <dialog ref={dialog} aria-labelledby="habit-editor-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setEditing(null)} onClick={event => { if (event.target === dialog.current && !busy) dialog.current.close(); }}>
      {editing && <form key={editing.id} onSubmit={event => void submitHabit(event)}>
        <div className="dialog-heading"><div><p className="eyebrow">MAKE SPACE FOR GROWTH</p><h2 id="habit-editor-title">{habits.some(habit => habit.id === editing.id) ? 'Edit your habit' : 'A new beginning'}</h2></div><button type="button" className="icon-button" disabled={busy} aria-label="Close habit editor" onClick={() => dialog.current?.close()}><X size={21} /></button></div>
        <label>Habit name<input name="name" required maxLength={80} defaultValue={editing.name} placeholder="e.g. Go for a morning walk" autoFocus /></label>
        <label>A little intention <span>(optional)</span><input name="description" maxLength={160} defaultValue={editing.description} placeholder="What does this habit mean to you?" /></label>
        <div className="form-row"><label>Category<select name="category" defaultValue={editing.category}>{categories.map(category => <option key={category}>{category}</option>)}</select></label><label>Daily reminder <span>(optional)</span><input type="time" name="reminder" defaultValue={editing.reminder} /></label></div>
        <fieldset><legend>Choose a color</legend><div className="color-options">{colors.map(color => <label key={color} className={color}><input type="radio" name="color" value={color} defaultChecked={editing.color === color} /><span>{color}</span></label>)}</div></fieldset>
        <p className="form-note">Daily habits, at your own pace. Reminder times are local to this device; enable notifications on the dashboard. No background or closed-app delivery.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">{habits.some(habit => habit.id === editing.id) && <button type="button" className="delete-button" disabled={busy} onClick={() => {
          if (confirm(`Delete "${editing.name}" and all its check-ins? This cannot be undone.`)) void mutate(() => deleteHabit(editing.id), 'Habit deleted.').then(saved => { if (saved) dialog.current?.close(); });
        }}><Trash2 size={16} />Delete</button>}<button type="button" className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save habit'}<ArrowRight size={16} /></button></div>
      </form>}
    </dialog>
  </div>;
}
