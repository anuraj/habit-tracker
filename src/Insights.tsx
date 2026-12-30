import { ArrowLeft, ArrowRight } from 'lucide-react';
import { displayDate, shiftDate } from './dates';
import { weekStart, weeklyInsights } from './habits';
import type { Habit } from './storage';

export default function Insights({ habits, today, start, onWeek }: { habits: Habit[]; today: string; start: string; onWeek: (day: string) => void }) {
  const insights = weeklyInsights(habits, start, today);
  const trends = Array.from({ length: 4 }, (_, index) => {
    const from = shiftDate(start, (index - 3) * 7);
    return { from, ...weeklyInsights(habits, from, today) };
  });
  return <section className="insights-panel" aria-label="Weekly insights">
    <div className="section-title"><h2>Weekly insights</h2><div className="week-navigation"><button aria-label="Previous week" onClick={() => onWeek(shiftDate(start, -7))}><ArrowLeft size={18} /></button><span>{displayDate(start, { month: 'short', day: 'numeric' })} – {displayDate(shiftDate(start, 6), { month: 'short', day: 'numeric', year: 'numeric' })}</span><button aria-label="Next week" disabled={start >= weekStart(today)} onClick={() => onWeek(shiftDate(start, 7))}><ArrowRight size={18} /></button></div></div>
    <div className="insight-stats"><div><span>Consistency score</span><strong>{insights.rate === null ? '—' : `${insights.rate}%`}</strong><small>{insights.completed} / {insights.expected} scheduled goals</small></div><div><span>Strongest habit</span><strong>{insights.strongest?.habit.name ?? 'Not yet'}</strong><small>{insights.strongest ? `${insights.strongest.rate}% of its goals met` : 'Your first check-in starts the story'}</small></div><div><span>Most active day</span><strong>{insights.busiest ?? 'Not yet'}</strong><small>Based on completed daily goals</small></div></div>
    <div className="insight-columns"><section><h3>Four-week trend</h3><div className="trend-bars">{trends.map(week => <div key={week.from}><span>{displayDate(week.from, { month: 'short', day: 'numeric' })}</span><div className="trend-track"><span style={{ transform: `scaleX(${(week.rate ?? 0) / 100})` }} /></div><strong>{week.rate === null ? '—' : `${week.rate}%`}</strong></div>)}</div></section><section><h3>Check-ins by day</h3><div className="weekday-chart">{insights.weekdays.map(day => <div key={day.day}><span>{displayDate(day.day, { weekday: 'short' })}</span><strong>{day.count}</strong></div>)}</div></section></div>
    <section className="habit-breakdown"><h3>Habit consistency</h3>{insights.rows.length ? insights.rows.map(row => <div key={row.habit.id}><span>{row.habit.name}</span><span>{row.completed} / {row.expected} goals</span><strong>{row.rate}%</strong></div>) : <p>No scheduled goals this week. Add a habit or explore another week.</p>}</section>
    <p className="insight-note">Weeks run Monday–Sunday. Daily schedules count elapsed scheduled days; weekly targets count the planned goal for the whole week. Paused days are excluded, and short weeks use the available active days.</p>
  </section>;
}
