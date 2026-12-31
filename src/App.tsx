import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowDownToLine, BarChart3, CheckCheck, ChevronRight, Flame, Leaf, Moon, Pause, Play, Plus, Settings as SettingsIcon, Sprout, Sun, Target, Trophy, Wifi, WifiOff, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { displayDate, localDate, shiftDate } from './dates';
import { changeHabitStatus, claimReminder, completeReminder, deleteHabit, loadHabits, replaceHabits, saveHabit, toggleCompletion, updateQuantity, type Habit } from './storage';
import { reminderDue } from './reminders';
import { clearReminderUrl, parseReminderUrl, type ReminderAction } from './notificationNavigation';
import { prepareCompletionSound } from './completionSound';
import { completedOn, habitStreaks, needsCheckIn, ruleOn, scheduleLabel, statusOn, trackedOn, weekStart, type HabitRule } from './habits';
import HabitCard from './HabitCard';
import HabitEditor from './HabitEditor';
import Insights from './Insights';
import useTheme from './useTheme';
import Walkthrough from './Walkthrough';
import Settings from './Settings';

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
type InstallationNavigator = Navigator & {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<{ platform: string; id?: string; url?: string }[]>;
};
const siteUrl = 'https://anuraj.github.io/habit-tracker/';
const manifestUrl = `${siteUrl}manifest.webmanifest`;
const runningInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as InstallationNavigator).standalone === true;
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
  const [view, setView] = useState<'today' | 'history' | 'insights' | 'manage' | 'settings'>('today');
  const [insightWeek, setInsightWeek] = useState(weekStart(localDate()));
  const [manageFilter, setManageFilter] = useState('All');
  const [filter, setFilter] = useState('All habits');
  const [error, setError] = useState('');
  const theme = useTheme(setError);
  const [notice, setNotice] = useState('');
  const [checkInNotice, setCheckInNotice] = useState<{ name: string; id: number } | null>(null);
  const [reminderTarget, setReminderTarget] = useState<{ id: string; day: string } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [offlineReady, setOfflineReady] = useState(false);
  const [update, setUpdate] = useState<(() => Promise<void>) | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [appInstalled, setAppInstalled] = useState(runningInstalled);
  const [installationChecked, setInstallationChecked] = useState(false);
  const installedThisSession = useRef(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [pausing, setPausing] = useState<Habit | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    'Notification' in window ? Notification.permission : 'unsupported',
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const pauseDialog = useRef<HTMLDialogElement>(null);
  const reminders = useRef(false);
  const reminderChecking = useRef(false);
  const activeDay = view === 'history' ? selected : today;

  async function refresh() { setHabits(await loadHabits()); }
  useEffect(() => {
    if (!reminderTarget || loading || (view === 'history' ? selected : today) !== reminderTarget.day || (view !== 'today' && view !== 'history')) return;
    const card = Array.from(document.querySelectorAll<HTMLElement>('[data-habit-id]')).find(element => element.dataset.habitId === reminderTarget.id);
    if (card) { card.scrollIntoView({ block: 'center' }); card.focus({ preventScroll: true }); }
    setReminderTarget(null);
  }, [reminderTarget, habits, loading, view, selected, today]);
  useEffect(() => {
    const base = new URL(import.meta.env.BASE_URL, window.location.origin).href;
    async function handleReminder(request: ReminderAction) {
      try {
        setError('');
        const now = localDate();
        if (request.day > now) throw new Error('This reminder is for a future date.');
        let result: 'completed' | 'already-completed' | undefined;
        if (request.action === 'check-in') result = await completeReminder(request.habitId, request.day);
        const latest = await loadHabits();
        const habit = latest.find(entry => entry.id === request.habitId);
        if (!habit) throw new Error('This habit no longer exists.');
        setHabits(latest);
        setToday(now);
        setSelected(request.day);
        setView(request.day === now && statusOn(habit, now) === 'active' ? 'today' : 'history');
        setFilter('All habits');
        setReminderTarget({ id: habit.id, day: request.day });
        setNotice(result === 'completed' ? `${habit.name} checked in.` : result === 'already-completed' ? `${habit.name} was already checked in.` : `Reminder: ${habit.name}.`);
      } catch (error) {
        setError(`Could not open this reminder: ${errorMessage(error)}`);
      }
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'daymark-notification' || typeof event.data.url !== 'string') return;
      const request = parseReminderUrl(event.data.url, base);
      event.ports[0]?.postMessage('received');
      if (request) void handleReminder(request);
    };
    const onLocalReminder = (event: Event) => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return;
      const request = parseReminderUrl(event.detail, base);
      if (request) void handleReminder(request);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    window.addEventListener('daymark-notification', onLocalReminder);
    const request = parseReminderUrl(window.location.href, base);
    if (request) { clearReminderUrl(); void handleReminder(request); }
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      window.removeEventListener('daymark-notification', onLocalReminder);
    };
  }, []);
  useEffect(() => {
    if (!checkInNotice) return;
    const timer = window.setTimeout(() => setCheckInNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [checkInNotice]);
  useEffect(() => {
    refresh().catch(error => setError(`Could not read your habits: ${errorMessage(error)}`)).finally(() => setLoading(false));
    try {
      const enabled = localStorage.getItem('daymark-reminders') === 'enabled';
      setRemindersEnabled(enabled);
      reminders.current = enabled;
    } catch (error) { setError(`Could not read reminder preferences: ${errorMessage(error)}`); }
    try { setSoundEnabled(localStorage.getItem('daymark-sound') !== 'disabled'); }
    catch (error) { setError(`Could not read sound preferences: ${errorMessage(error)}`); }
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
            const options: NotificationOptions & { actions: { action: string; title: string }[] } = {
              body: 'A small step counts. Your habit is ready when you are.',
              icon: `${import.meta.env.BASE_URL}icon-192.png`,
              tag: `${habit.id}:${localDate(now)}`,
              data: { habitId: habit.id, day: localDate(now) },
              actions: [{ action: 'check-in', title: 'Check in' }, { action: 'dismiss', title: 'Dismiss' }],
            };
            const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL) : undefined;
            if (registration) await registration.showNotification(habit.name, options);
            else {
              const notification = new Notification(habit.name, options);
              notification.onclick = () => {
                window.focus();
                const url = new URL(import.meta.env.BASE_URL, window.location.origin);
                url.searchParams.set('reminderHabit', habit.id);
                url.searchParams.set('reminderDay', localDate(now));
                url.searchParams.set('reminderAction', 'open');
                window.dispatchEvent(new CustomEvent('daymark-notification', { detail: url.href }));
                notification.close();
              };
            }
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
  async function checkIn(habit: Habit, day: string) {
    const sound = soundEnabled ? prepareCompletionSound() : null;
    let completed = false;
    const saved = await mutate(async () => { completed = await toggleCompletion(habit.id, day); });
    sound?.(saved && completed);
    if (saved) setCheckInNotice(completed ? { name: habit.name, id: Date.now() } : null);
  }
  function openEditor(habit?: Habit, suggestion?: typeof suggestions[number]) {
    setEditing(habit ?? {
      id: crypto.randomUUID(), name: suggestion?.name ?? '', description: suggestion?.description ?? '',
      category: suggestion?.category ?? 'Wellness', color: suggestion?.color ?? 'sage',
      created: today, reminder: '', completions: [],
    });
    dialog.current?.showModal();
  }
  async function submitHabit(habit: Habit, rule: HabitRule) {
    if (await mutate(() => saveHabit(habit, rule), 'Habit saved. Small steps start here.')) dialog.current?.close();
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
  function toggleSound() {
    try {
      localStorage.setItem('daymark-sound', soundEnabled ? 'disabled' : 'enabled');
      setSoundEnabled(!soundEnabled);
    } catch (error) { setError(`Could not save sound preferences: ${errorMessage(error)}`); }
  }
  async function restoreBackup(habits: Habit[]) {
    const saved = await mutate(() => replaceHabits(habits), 'Backup restored. Your habits have been replaced.');
    if (saved) { setCheckInNotice(null); setFilter('All habits'); setManageFilter('All'); }
    return saved;
  }
  async function installApp() {
    if (!install) { setNotice('Install from your browser menu. On iPhone or iPad, open in Safari and choose Share → Add to Home Screen. Installation needs a supported browser and HTTPS.'); return; }
    try { await install.prompt(); await install.userChoice; setInstall(null); }
    catch (error) { setError(`Could not install: ${errorMessage(error)}`); }
  }

  const eligible = habits.filter(habit => trackedOn(habit, activeDay) && (view !== 'today' || statusOn(habit, activeDay) === 'active'));
  const due = eligible.filter(habit => completedOn(habit, activeDay) || needsCheckIn(habit, activeDay));
  const completed = due.filter(habit => completedOn(habit, activeDay)).length;
  const percentage = due.length ? Math.round(completed / due.length * 100) : 0;
  const streakValues = habits.map(habit => ({ habit, ...habitStreaks(habit, today) }));
  const currentBest = [...streakValues].filter(value => statusOn(value.habit, today) !== 'archived').sort((a, b) => b.current - a.current)[0];
  const allTimeBest = [...streakValues].sort((a, b) => b.best - a.best)[0];
  const week = Array.from({ length: 7 }, (_, index) => shiftDate(activeDay, index - 6));
  const recent = Array.from({ length: 35 }, (_, index) => shiftDate(today, index - 34));
  const visible = eligible.filter(habit => filter === 'All habits' || (filter === 'To do' ? needsCheckIn(habit, activeDay) : completedOn(habit, activeDay)));
  const managed = habits.filter(habit => manageFilter === 'All' || statusOn(habit, today) === manageFilter.toLowerCase());
  const heading = view === 'today' ? 'Good habits. Great days.' : view === 'history' ? 'Look how far you’ve come.' : view === 'insights' ? 'Find your rhythm.' : view === 'settings' ? 'Your space. Your settings.' : 'Make room for what matters.';
  const description = view === 'today' ? 'A fresh chance to show up for yourself. One small step at a time.' : view === 'history' ? 'Every check-in tells a story. Revisit a day to update your progress.' : view === 'insights' ? 'See your consistency, celebrate your strengths, and notice your patterns.' : view === 'settings' ? 'Keep your progress safe and choose how Daymark notifies you.' : 'Pause, archive, or bring back a habit. Your history stays with you.';

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href={import.meta.env.BASE_URL}><span className="brand-icon"><CheckCheck size={25} /></span>daymark<span className="brand-dot">.</span></a>
      <p className="brand-caption">A little better, every day.</p>
      <nav aria-label="Main navigation">
        <button aria-pressed={view === 'today'} className={view === 'today' ? 'nav-item active' : 'nav-item'} onClick={() => { setView('today'); setFilter('All habits'); }}><Target size={20} />Today<span className="nav-count" aria-hidden="true">{habits.length}</span></button>
        <button aria-pressed={view === 'history'} className={view === 'history' ? 'nav-item active' : 'nav-item'} onClick={() => { setView('history'); setSelected(today); setFilter('All habits'); }}><div className="history-icon" aria-hidden="true">▦</div>Your history</button>
        <button aria-pressed={view === 'insights'} className={view === 'insights' ? 'nav-item active' : 'nav-item'} onClick={() => { setView('insights'); setInsightWeek(weekStart(today)); }}><BarChart3 size={20} />Insights</button>
        <button aria-pressed={view === 'manage'} className={view === 'manage' ? 'nav-item active' : 'nav-item'} onClick={() => setView('manage')}><Archive size={20} />Manage habits</button>
        <button aria-pressed={view === 'settings'} className={view === 'settings' ? 'nav-item active' : 'nav-item'} onClick={() => setView('settings')}><SettingsIcon size={20} />Settings</button>
      </nav>
      <div className="sidebar-note"><Sprout size={32} /><h3>Progress, not perfection.</h3><p>Every small step is a vote for the person you want to become.</p><span>Keep showing up.</span></div>
      <div className="sidebar-bottom">
        {installationChecked && !appInstalled && <button className="nav-item" onClick={() => void installApp()}><ArrowDownToLine size={19} />Install Daymark</button>}
        <div className="local-note"><span className="status-dot" />Your habits stay on this device</div>
      </div>
    </aside>
    <main>
      <header className="topbar"><span><span className="tiny-leaf"><Leaf size={14} /></span> YOUR PERSONAL GROWTH SPACE</span><div className="topbar-actions"><div className={`connection ${online ? '' : 'offline'}`}>{online ? <Wifi size={15} /> : <WifiOff size={15} />}{online ? offlineReady ? 'Offline ready' : 'Local-first' : 'You’re offline'}</div><Walkthrough ready={!loading} busy={busy} onError={setError} /><button type="button" className="theme-control" aria-label="Dark mode" aria-pressed={theme.resolved === 'dark'} title={`Switch to ${theme.resolved === 'dark' ? 'light' : 'dark'} mode`} onClick={theme.toggle}>{theme.resolved === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}</button></div></header>
      <div className="content">
        <section className="page-heading"><div><p className="eyebrow">{displayDate(activeDay, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h1>{heading}</h1><p>{description}</p></div></section>
        {error && <div className="message error" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={18} /></button></div>}
        {notice && <div className="message" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={18} /></button></div>}
        {update && <div className="message">A fresh version of Daymark is ready.<button onClick={() => void update().catch(error => setError(errorMessage(error)))}>Update app</button></div>}
        {(view === 'today' || view === 'history') && <><section className="summary-grid" aria-label="Progress summary">
          <div className="summary-card progress-card"><span className="stat-icon"><CheckCheck size={21} /></span><div><p>{view === 'today' ? 'Today’s progress' : 'Day’s progress'}</p><h2>{completed}<span> / {due.length} due habits</span></h2><div className="progress-track" role="progressbar" aria-label="Habits completed" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${percentage / 100})` }} /></div></div><span className="percentage">{percentage}%</span></div>
          <div className="summary-card"><span className="stat-icon warm"><Flame size={22} /></span><div><p>Strongest current streak</p><h2>{currentBest?.current ?? 0}<span> {currentBest?.unit ?? 'check-ins'}</span></h2><small>Pause days and rest days are neutral</small></div></div>
          <div className="summary-card"><span className="stat-icon purple"><Trophy size={21} /></span><div><p>Personal best</p><h2>{allTimeBest?.best ?? 0}<span> {allTimeBest?.unit ?? 'check-ins'}</span></h2><small>Your best habit streak</small></div></div>
        </section>
        {view === 'history' && <section className="history-panel"><div className="section-title"><h2>Your last 35 days</h2><span>Click a day to explore</span></div><div className="heatmap">{recent.map(day => {
          const count = habits.filter(habit => habit.created <= day && completedOn(habit, day)).length;
          const total = habits.filter(habit => trackedOn(habit, day)).length;
          return <button key={day} className={`${count ? count === total ? 'full' : 'partial' : ''} ${selected === day ? 'selected' : ''}`} title={`${day}: ${count} of ${total} habits`} aria-label={`${displayDate(day, { month: 'long', day: 'numeric' })}: ${count} of ${total} habits completed`} aria-pressed={selected === day} onClick={() => setSelected(day)}>{Number(day.slice(-2))}</button>;
        })}</div><label className="date-picker">Explore any date<input type="date" value={selected} max={today} onChange={event => { if (event.target.value && event.target.value <= today) setSelected(event.target.value); }} /></label></section>}
        <section className="habits-section">
          <div className="section-title"><h2>{view === 'today' ? 'Your daily habits' : `Habits for ${displayDate(selected, { month: 'short', day: 'numeric' })}`}<span className="pill">{eligible.length}</span></h2><span className="section-hint">Small actions. Lasting change.</span></div>
          <div className="habit-toolbar"><div className="tabs" aria-label="Filter habits">{['All habits', 'To do', 'Completed'].map(value => <button key={value} aria-pressed={filter === value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{value}</button>)}</div><span className="week-caption">LAST 7 DAYS <ChevronRight size={14} /></span></div>
          {loading ? <div className="empty-state" role="status">Opening your growth space…</div> : visible.length === 0 ? <div className="empty-state"><span className="empty-icon"><Sprout size={34} /></span><h3>{habits.length === 0 ? 'Your next chapter starts small.' : filter === 'To do' && eligible.length > 0 ? 'A little celebration is in order.' : 'A clean slate.'}</h3><p>{habits.length === 0 ? 'Add your first habit and turn a little intention into a daily ritual.' : 'No scheduled habits in this view. Paused and archived habits are in Manage habits.'}</p>{habits.length === 0 && <button className="primary" disabled={busy} onClick={() => openEditor()}><Plus size={17} />Create your first habit</button>}</div> : <div className="habit-list">{visible.map(habit => <HabitCard key={habit.id} habit={habit} day={activeDay} today={today} week={week} busy={busy} onEdit={openEditor} onToggle={(_id, day) => void checkIn(habit, day)} onQuantity={(id, day, value, relative) => void mutate(() => updateQuantity(id, day, value, relative), 'Amount saved.')} />)}</div>}
        </section>
        {habits.length === 0 && !loading && <section className="suggestions"><div className="section-title"><h2>A little inspiration</h2><span>Make it your own</span></div><div className="suggestion-grid">{suggestions.map(suggestion => <button key={suggestion.name} disabled={busy} onClick={() => openEditor(undefined, suggestion)}><span className={`habit-symbol ${suggestion.color}`}><Leaf size={20} /></span><div><strong>{suggestion.name}</strong><small>{suggestion.category}</small></div><Plus size={17} /></button>)}</div></section>}</>}
        {view === 'insights' && <Insights habits={habits} today={today} start={insightWeek} onWeek={setInsightWeek} />}
        {view === 'manage' && <section className="manage-panel"><div className="section-title"><h2>Your habit library</h2><span>{habits.length} habits, history preserved</span></div><div className="tabs manage-tabs">{['All', 'Active', 'Paused', 'Archived'].map(status => <button key={status} aria-pressed={manageFilter === status} className={manageFilter === status ? 'selected' : ''} onClick={() => setManageFilter(status)}>{status}</button>)}</div>
          {!managed.length && <div className="empty-state">No habits here yet.</div>}
          <div className="manage-list">{managed.map(habit => {
            const status = statusOn(habit, today);
            const rule = ruleOn(habit, today);
            const pause = habit.breaks?.find(period => period.type === 'paused' && period.from <= today && (!period.to || today < period.to));
            return <article className="manage-card" key={habit.id}><div><h3>{habit.name}</h3><p>{scheduleLabel(rule.schedule)}{rule.goal.type === 'quantity' ? ` · ${rule.goal.target} ${rule.goal.unit} per check-in` : ''}</p><span className={`lifecycle-label ${status}`}>{status}{status === 'paused' && pause?.to ? ` · resumes ${displayDate(pause.to, { month: 'short', day: 'numeric' })}` : ''}</span></div><div className="manage-actions"><button className="secondary" disabled={busy} aria-label={`Edit ${habit.name}`} onClick={() => openEditor(habit)}>Edit</button>
              {status === 'active' ? <button className="secondary" disabled={busy} aria-label={`Pause ${habit.name}`} onClick={() => { setPausing(habit); pauseDialog.current?.showModal(); }}><Pause size={14} />Pause</button> : <button className="secondary" disabled={busy} aria-label={`${status === 'archived' ? 'Restore' : 'Resume'} ${habit.name}`} onClick={() => void mutate(() => changeHabitStatus(habit.id, 'active', today), 'Habit is active again.')}><Play size={14} />{status === 'archived' ? 'Restore' : 'Resume'}</button>}
              {status !== 'archived' && <button className="secondary" disabled={busy} aria-label={`Archive ${habit.name}`} onClick={() => void mutate(() => changeHabitStatus(habit.id, 'archived', today), 'Habit archived. Its history is safe.')}><Archive size={14} />Archive</button>}
            </div></article>;
          })}</div></section>}
        {view === 'settings' && <Settings busy={busy || loading} remindersEnabled={remindersEnabled} soundEnabled={soundEnabled} permission={permission} onReminders={() => void toggleReminders()} onSound={toggleSound} onRestore={restoreBackup} onError={setError} onNotice={setNotice} />}
        <footer><p className="footer-credits">Built with <a href="https://github.com/features/copilot" target="_blank" rel="noreferrer">GitHub Copilot</a> · Hosted with <span className="footer-heart" role="img" aria-label="love">❤</span> on <a href="https://pages.github.com/" target="_blank" rel="noreferrer">GitHub Pages</a> · Made in India.</p>{installationChecked && !appInstalled && <button className="secondary footer-install" onClick={() => void installApp()}><ArrowDownToLine size={14} />Install Daymark</button>}</footer>
      </div>
    </main>
    <div className="check-in-notice-region" role="status" aria-live="polite">
      {checkInNotice && <div className="check-in-notice" key={checkInNotice.id}><CheckCheck size={18} aria-hidden="true" /><span>{checkInNotice.name} checked in. Nice work!</span><button aria-label="Dismiss check-in notification" onClick={() => setCheckInNotice(null)}><X size={16} /></button></div>}
    </div>
    <button className="new-habit-fab" aria-label="New habit" title="New habit" disabled={loading || busy} onClick={() => openEditor()}><Plus size={26} /></button>
    <dialog ref={dialog} aria-labelledby="habit-editor-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setEditing(null)} onClick={event => { if (event.target === dialog.current && !busy) dialog.current.close(); }}>
      {editing && <HabitEditor key={editing.id} habit={editing} today={today} existing={habits.some(habit => habit.id === editing.id)} busy={busy} error={error} onSave={submitHabit} onClose={() => dialog.current?.close()} onDelete={() => {
          void mutate(() => deleteHabit(editing.id), 'Habit deleted.').then(saved => { if (saved) dialog.current?.close(); });
        }} />}
    </dialog>
    <dialog ref={pauseDialog} aria-labelledby="pause-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setPausing(null)}>
      {pausing && <form onSubmit={event => {
        event.preventDefault();
        const resumeOn = String(new FormData(event.currentTarget).get('resume') ?? '') || undefined;
        void mutate(() => changeHabitStatus(pausing.id, 'paused', today, resumeOn), 'Habit paused. Your history and streak are preserved.').then(saved => { if (saved) pauseDialog.current?.close(); });
      }}><div className="dialog-heading"><div><p className="eyebrow">REST IS PART OF GROWTH</p><h2 id="pause-title">Pause {pausing.name}</h2></div><button type="button" className="icon-button" disabled={busy} aria-label="Close pause dialog" onClick={() => pauseDialog.current?.close()}><X size={20} /></button></div><label>Resume on <span>(optional)</span><input type="date" name="resume" min={shiftDate(today, 1)} autoFocus /></label><p className="form-note">Pause starts today. Choose a resume date or resume manually from Manage habits. Paused days do not add obligations or reminders.</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" className="secondary" disabled={busy} onClick={() => pauseDialog.current?.close()}>Cancel</button><button className="primary" disabled={busy}>Pause habit</button></div></form>}
    </dialog>
  </div>;
}
