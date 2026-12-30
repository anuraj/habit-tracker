import { useEffect, useRef, useState } from 'react';
import { Archive, CheckCheck, CircleHelp, Plus, Sprout, Wifi, X } from 'lucide-react';

const steps = [
  {
    title: 'Welcome to Daymark',
    Icon: Sprout,
    description: 'Build habits at your own pace, celebrate your streaks, and keep your progress in one place. This quick guide will help you get started.',
    tip: 'You can replay this walkthrough anytime using Guide in the top bar.',
  },
  {
    title: 'Create your first habit',
    Icon: Plus,
    description: 'Use the + button in the bottom-right corner to add a habit. Choose a daily, weekday, or weekly schedule, and optionally set a quantity goal.',
    tip: 'Start small: choose a habit you can repeat comfortably, such as drinking water or reading a few pages.',
  },
  {
    title: 'Check in and build streaks',
    Icon: CheckCheck,
    description: 'Use the check button beside a habit to complete its goal. For quantity goals, use the + and − controls or enter a number and choose Save amount.',
    tip: 'Streaks follow your schedule. Rest days and paused days are neutral, and weekly targets build weekly streaks.',
  },
  {
    title: 'Explore your progress',
    Icon: Archive,
    description: 'Your history lets you revisit and edit earlier check-ins. Insights shows your consistency and trends. Use Manage habits to pause, archive, or restore a habit without losing its history.',
    tip: 'Taking a break is part of building a sustainable routine. You can resume a paused habit whenever you are ready.',
  },
  {
    title: 'Make it your own',
    Icon: Wifi,
    description: 'After your first online visit, Daymark works offline once the top bar says Offline ready. Install it from the sidebar or footer when offered. Appearance follows your system by default; use the sun or moon button in the top bar to switch between light and dark.',
    tip: 'Use Settings to export or restore a backup, enable reminders, and turn check-in sounds on or off. Reminders run only while the app is open. Your habits stay on this device; there is no automatic device sync.',
  },
];
const preferenceKey = 'daymark-walkthrough';
const reason = (error: unknown) => error instanceof Error ? error.message : 'Storage is unavailable.';

export default function Walkthrough({ ready, busy, onError }: {
  ready: boolean; busy: boolean; onError: (message: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const initialized = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const current = steps[step];
  const Icon = current.Icon;

  function start() {
    setStep(0);
    setError('');
    dialog.current?.showModal();
    heading.current?.focus();
  }
  function finish() {
    dialog.current?.close();
    try { localStorage.setItem(preferenceKey, 'seen'); }
    catch (error) { onError(`The walkthrough is closed, but its preference could not be saved: ${reason(error)}`); }
  }
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved !== 'seen') {
        start();
        if (saved !== null) {
          const message = 'The saved walkthrough preference is invalid. Showing the guide again.';
          setError(message);
          onError(message);
        }
      }
    } catch (error) {
      start();
      const message = `Could not read walkthrough preferences: ${reason(error)}`;
      setError(message);
      onError(message);
    }
  }, [ready, onError]);
  useEffect(() => {
    if (dialog.current?.open) heading.current?.focus();
  }, [step]);

  return <>
    <button className="walkthrough-trigger" aria-label="Start walkthrough" title="Start walkthrough" disabled={!ready || busy} onClick={start}><CircleHelp size={15} />Guide</button>
    <dialog ref={dialog} className="walkthrough" aria-labelledby="walkthrough-title" aria-describedby="walkthrough-description" onCancel={event => { event.preventDefault(); finish(); }} onClick={event => { if (event.target === dialog.current) finish(); }}>
      <div className="dialog-heading"><div><p className="walkthrough-progress" aria-live="polite">Step {step + 1} of {steps.length}</p><h2 id="walkthrough-title" ref={heading} tabIndex={-1}>{current.title}</h2></div><button className="icon-button" aria-label="Close walkthrough" onClick={finish}><X size={20} /></button></div>
      <span className="stat-icon walkthrough-icon" aria-hidden="true"><Icon size={27} /></span>
      <p id="walkthrough-description" className="walkthrough-description">{current.description}</p>
      <p className="form-note">{current.tip}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="secondary" disabled={step === 0} onClick={() => setStep(value => value - 1)}>Back</button><button className="secondary" onClick={finish}>Skip</button><button className="primary" onClick={() => step === steps.length - 1 ? finish() : setStep(value => value + 1)}>{step === steps.length - 1 ? 'Done' : 'Next'}</button></div>
    </dialog>
  </>;
}
