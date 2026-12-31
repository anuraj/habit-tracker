import { useEffect, useState } from 'react';
import { Bell, Check, Flame, Flower2, Leaf, Minus, MoreHorizontal, Plus } from 'lucide-react';
import { displayDate } from './dates';
import { amountOn, completedOn, habitStreaks, ruleOn, scheduledOn, scheduleLabel, weeklyQuota } from './habits';
import type { Habit } from './storage';

type Props = {
  habit: Habit; day: string; today: string; week: string[]; busy: boolean;
  onToggle: (id: string, day: string) => void;
  onQuantity: (id: string, day: string, value: number, relative?: boolean) => void;
  onEdit: (habit: Habit) => void;
};
function QuantityControl({ habit, day, busy, onQuantity }: Pick<Props, 'habit' | 'day' | 'busy' | 'onQuantity'>) {
  const amount = amountOn(habit, day);
  const [draft, setDraft] = useState(String(amount));
  useEffect(() => setDraft(String(amount)), [amount, day]);
  const goal = ruleOn(habit, day).goal;
  if (goal.type !== 'quantity') return null;
  return <form className="quantity-control" onSubmit={event => {
    event.preventDefault();
    onQuantity(habit.id, day, Number(draft));
  }}>
    <button type="button" disabled={busy || amount <= 0} aria-label={`Decrease ${habit.name} amount`} onClick={() => onQuantity(habit.id, day, -Math.min(1, amount), true)}><Minus size={15} /></button>
    <label><span className="sr-only">{habit.name} amount for {day}</span><input type="number" min="0" max="1000000" step="any" required value={draft} disabled={busy} onChange={event => setDraft(event.target.value)} /></label>
    <button type="button" disabled={busy || amount >= 1_000_000} aria-label={`Increase ${habit.name} amount`} onClick={() => onQuantity(habit.id, day, 1, true)}><Plus size={15} /></button>
    <span>/ {goal.target} {goal.unit}</span><button type="submit" disabled={busy}>Save amount</button>
    <div className="quantity-track" role="progressbar" aria-label={`${habit.name} quantity progress`} aria-valuenow={Math.min(100, Math.round(amount / goal.target * 100))} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${Math.min(1, amount / goal.target)})` }} /></div>
  </form>;
}
export default function HabitCard({ habit, day, today, week, busy, onToggle, onQuantity, onEdit }: Props) {
  const done = completedOn(habit, day);
  const rule = ruleOn(habit, day);
  const streak = habitStreaks(habit, today);
  const weekly = rule.schedule.type === 'weekly' ? weeklyQuota(habit, day) : null;
  const canChange = day <= today && (scheduledOn(habit, day) || done || amountOn(habit, day) > 0);
  return <article className={`habit-card ${done ? 'is-complete' : ''}`} data-habit-id={habit.id} tabIndex={-1}>
    <button className={`check-button ${done ? 'checked' : ''}`} aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name} for ${day}`} aria-pressed={done} disabled={busy || !canChange} onClick={() => onToggle(habit.id, day)}><Check size={20} /></button>
    <span className={`habit-symbol ${habit.color}`}>{habit.category === 'Movement' ? <Flame size={23} /> : habit.category === 'Mindfulness' ? <Flower2 size={23} /> : <Leaf size={23} />}</span>
    <div className="habit-info"><h3>{habit.name}</h3><p>{habit.description || 'One small step, every day.'}</p><div className="habit-meta"><span className={`category ${habit.color}`}>{habit.category}</span><span className={streak.current ? 'streak has-streak' : 'streak'}><Flame size={13} />{streak.current} {streak.unit} streak</span>{habit.reminder && <span className="reminder-time"><Bell size={12} />{habit.reminder}</span>}</div>
      <p className="schedule-detail">{scheduleLabel(rule.schedule)}{weekly && ` · ${weekly.completed}/${weekly.expected} this week${weekly.expected > 0 && weekly.completed >= weekly.expected && !done ? ' · target met' : ''}`}</p>
      {rule.goal.type === 'quantity' && canChange && <QuantityControl habit={habit} day={day} busy={busy} onQuantity={onQuantity} />}
    </div>
    <div className="week-dots" aria-label={`Recent history for ${habit.name}`}>{week.map(value => {
      const completed = completedOn(habit, value);
      const enabled = value <= today && (scheduledOn(habit, value) || completed || amountOn(habit, value) > 0);
      return <div key={value}><span>{displayDate(value, { weekday: 'narrow' })}</span><button disabled={busy || !enabled} className={`${completed ? 'done' : ''} ${value === day ? 'today' : ''}`} aria-label={`${habit.name}, ${value}, ${completed ? 'completed; undo' : enabled ? 'not completed; complete' : 'not scheduled'}`} aria-pressed={completed} onClick={() => onToggle(habit.id, value)}>{completed ? <Check size={13} /> : <span className="dot" />}</button></div>;
    })}</div>
    <button className="edit-button" aria-label={`Edit ${habit.name}`} disabled={busy} onClick={() => onEdit(habit)}><MoreHorizontal size={21} /></button>
  </article>;
}
