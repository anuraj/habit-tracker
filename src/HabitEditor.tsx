import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Trash2, X } from 'lucide-react';
import type { Habit } from './storage';
import { ruleOn, validateRule, weekdayNames, type HabitRule, type Schedule } from './habits';

type Props = {
  habit: Habit;
  today: string;
  existing: boolean;
  busy: boolean;
  error: string;
  onSave: (habit: Habit, rule: HabitRule) => Promise<void>;
  onClose: () => void;
  onDelete: () => void;
};
const categories = ['Wellness', 'Movement', 'Learning', 'Mindfulness', 'Personal'];
const colors = ['sage', 'peach', 'blue', 'lavender'];

export default function HabitEditor({ habit, today, existing, busy, error, onSave, onClose, onDelete }: Props) {
  const initial = ruleOn(habit, today);
  const [scheduleType, setScheduleType] = useState(initial.schedule.type);
  const [days, setDays] = useState(initial.schedule.type === 'weekdays' ? initial.schedule.days : [1, 2, 3, 4, 5]);
  const [goalType, setGoalType] = useState(initial.goal.type);
  const [validation, setValidation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirmDelete) cancelDelete.current?.focus();
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirmDelete;
  }, [confirmDelete]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmDelete) return;
    const data = new FormData(event.currentTarget);
    const schedule: Schedule = scheduleType === 'weekdays' ? { type: 'weekdays', days: [...days].sort() }
      : scheduleType === 'weekly' ? { type: 'weekly', times: Number(data.get('times')) } : { type: 'daily' };
    const rule: HabitRule = {
      from: existing ? today : habit.created, schedule,
      goal: goalType === 'quantity' ? { type: 'quantity', target: Number(data.get('target')), unit: String(data.get('unit') ?? '').trim() } : { type: 'check' },
    };
    const name = String(data.get('name') ?? '').trim();
    try {
      if (!name) throw new Error('Give your habit a name before saving.');
      validateRule(rule);
    } catch (error) { setValidation(error instanceof Error ? error.message : 'Check your habit settings.'); return; }
    setValidation('');
    await onSave({
      ...habit, name, description: String(data.get('description') ?? '').trim(),
      category: String(data.get('category')), color: String(data.get('color')), reminder: String(data.get('reminder') ?? ''),
    }, rule);
  }
  return <form onSubmit={event => void submit(event)}>
    <div className="dialog-heading"><div><p className="eyebrow">MAKE SPACE FOR GROWTH</p><h2 id="habit-editor-title">{existing ? 'Edit your habit' : 'A new beginning'}</h2></div><button type="button" className="icon-button" disabled={busy} aria-label="Close habit editor" onClick={onClose}><X size={21} /></button></div>
    <div hidden={confirmDelete}>
    <label>Habit name<input name="name" required maxLength={80} defaultValue={habit.name} placeholder="e.g. Go for a morning walk" autoFocus /></label>
    <label>A little intention <span>(optional)</span><input name="description" maxLength={160} defaultValue={habit.description} placeholder="What does this habit mean to you?" /></label>
    <div className="form-row"><label>Category<select name="category" defaultValue={habit.category}>{categories.map(category => <option key={category}>{category}</option>)}</select></label><label>Reminder time <span>(optional)</span><input type="time" name="reminder" defaultValue={habit.reminder} /></label></div>
    <label>Schedule<select aria-label="Schedule" value={scheduleType} onChange={event => {
      const type = event.target.value;
      if (type === 'daily' || type === 'weekdays' || type === 'weekly') setScheduleType(type);
    }}><option value="daily">Every day</option><option value="weekdays">Specific weekdays</option><option value="weekly">Weekly target</option></select></label>
    {scheduleType === 'weekdays' && <fieldset><legend>Scheduled weekdays</legend><div className="weekday-options">{[1, 2, 3, 4, 5, 6, 0].map(day => <label key={day}><input type="checkbox" checked={days.includes(day)} onChange={event => setDays(event.target.checked ? [...days, day] : days.filter(value => value !== day))} />{weekdayNames[day]}</label>)}</div></fieldset>}
    {scheduleType === 'weekly' && <label>Days per week<input name="times" type="number" min="1" max="7" step="1" required defaultValue={initial.schedule.type === 'weekly' ? initial.schedule.times : 3} /><span>Monday–Sunday. Complete the goal on distinct days; choose any days you like.</span></label>}
    <label>Goal type<select aria-label="Goal type" value={goalType} onChange={event => {
      if (event.target.value === 'check' || event.target.value === 'quantity') setGoalType(event.target.value);
    }}><option value="check">Simple check-in</option><option value="quantity">Quantity goal</option></select></label>
    {goalType === 'quantity' && <div className="form-row"><label>Daily amount target<input type="number" name="target" min="0.01" max="1000000" step="any" required defaultValue={initial.goal.type === 'quantity' ? initial.goal.target : 8} /></label><label>Unit<input name="unit" maxLength={24} required defaultValue={initial.goal.type === 'quantity' ? initial.goal.unit : 'glasses'} placeholder="minutes, pages, glasses…" /></label></div>}
    <fieldset><legend>Choose a color</legend><div className="color-options">{colors.map(color => <label key={color} className={color}><input type="radio" name="color" value={color} defaultChecked={habit.color === color} /><span>{color}</span></label>)}</div></fieldset>
    <p className="form-note">{existing ? 'Schedule and goal changes apply from today; earlier settings and progress are preserved. ' : ''}Weekly streaks count weeks; other streaks count scheduled check-ins. Reminders only run while the app is open and the habit is due.</p>
    </div>
    {(validation || error) && <p className="form-error" role="alert">{validation || error}</p>}
    {confirmDelete ? <section aria-labelledby="delete-confirmation-title">
      <h3 id="delete-confirmation-title">Delete {habit.name}?</h3>
      <p className="form-note">This permanently deletes the habit and all its check-ins, quantities, and history. This cannot be undone.</p>
      <div className="dialog-actions"><button ref={cancelDelete} type="button" className="secondary" disabled={busy} onClick={() => {
        setConfirmDelete(false);
      }}>Cancel deletion</button><button type="button" className="primary" disabled={busy} onClick={onDelete}><Trash2 size={16} />{busy ? 'Deleting…' : 'Delete habit'}</button></div>
    </section> : <div className="dialog-actions">{existing && <button ref={deleteButton} type="button" className="delete-button" disabled={busy} onClick={() => { setValidation(''); setConfirmDelete(true); }}><Trash2 size={16} />Delete</button>}<button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save habit'}<ArrowRight size={16} /></button></div>}
  </form>;
}
