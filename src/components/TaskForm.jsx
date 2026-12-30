// HRMS: one form for a task — WHAT is to be done, HOW (the proof of completion) and
// WHEN (how often, the date, the time). HR's checklist tasks, the reporting manager's
// delegated ones (which may also be ad hoc — a one-off) and the Super Admin's edits all
// use it. The server re-checks every rule; the form only says them early.

import DateInput from './DateInput.jsx';

export const FREQUENCIES = [
  { v: 'DAILY', l: 'Daily' },
  { v: 'WEEKLY', l: 'Weekly' },
  { v: 'BIWEEKLY', l: 'Bi-weekly' },
  { v: 'MONTHLY', l: 'Monthly' },
  { v: 'BIMONTHLY', l: 'Bi-monthly' },
  { v: 'QUARTERLY', l: 'Quarterly' },
  { v: 'HALF_YEARLY', l: 'Bi-annually' },
  { v: 'YEARLY', l: 'Annually' },
];

export const EMPTY_TASK = { title: '', howTo: '', adhoc: false, frequency: '', startDate: '', dueTime: '' };

/** What the date field means for this frequency. */
function dateLabel(t) {
  if (t.adhoc) return 'Due on *';
  switch (t.frequency) {
    case 'DAILY': return 'Starting from';
    case 'WEEKLY': case 'BIWEEKLY': return 'First due on (sets the weekday) *';
    case 'MONTHLY': case 'BIMONTHLY': case 'QUARTERLY': case 'HALF_YEARLY': return 'Due on (sets the day of the month) *';
    case 'YEARLY': return 'Due on (sets the date of the year) *';
    default: return 'First due on *';
  }
}

/** A plain-words check before saving; null when the task can go to the server. */
export function taskProblem(t) {
  if (!String(t.title || '').trim()) return 'Say what the task is.';
  if (!String(t.howTo || '').trim()) return 'Say how it should be done — the proof of completion.';
  if (!t.adhoc && !t.frequency) return 'Choose how often it is due.';
  if (!t.adhoc && t.frequency === 'DAILY' && !t.dueTime) return 'A daily task needs the time by which it must be done.';
  if ((t.adhoc || t.frequency !== 'DAILY') && !t.startDate) return t.adhoc ? 'Give the date it is due.' : 'Give the date it is first due.';
  return null;
}

/** The body the API takes. */
export function taskBody(t) {
  const b = { title: t.title.trim(), howTo: t.howTo.trim(), adhoc: !!t.adhoc, dueTime: t.dueTime || null };
  if (!t.adhoc) b.frequency = t.frequency;
  if (t.startDate) b.startDate = t.startDate;
  return b;
}

export default function TaskForm({ value, onChange, allowAdhoc = false, idPrefix = 'task' }) {
  const t = value;
  const set = (patch) => onChange({ ...t, ...patch });
  return (
    <div>
      <div className="g4" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,2fr)' }}>
        <div className="fg">
          <label htmlFor={`${idPrefix}-what`}>What is to be done *</label>
          <input id={`${idPrefix}-what`} value={t.title} placeholder="e.g. Check the boiler pressure" onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div className="fg">
          <label htmlFor={`${idPrefix}-how`}>How it should be done — proof of completion *</label>
          <input id={`${idPrefix}-how`} value={t.howTo} placeholder="e.g. Photo of the gauge in the plant WhatsApp group" onChange={(e) => set({ howTo: e.target.value })} />
        </div>
      </div>
      {allowAdhoc && (
        <div style={{ display: 'flex', gap: 18, fontSize: 12, margin: '2px 0 8px' }} role="radiogroup" aria-label="Periodic or ad hoc">
          <label className="cb"><input type="radio" name={`${idPrefix}-kind`} checked={!t.adhoc} onChange={() => set({ adhoc: false })} /><span>Periodic (repeats)</span></label>
          <label className="cb"><input type="radio" name={`${idPrefix}-kind`} checked={!!t.adhoc} onChange={() => set({ adhoc: true, frequency: '' })} /><span>Ad hoc (one time)</span></label>
        </div>
      )}
      <div className="g4">
        {!t.adhoc && (
          <div className="fg">
            <label htmlFor={`${idPrefix}-freq`}>How often *</label>
            <select id={`${idPrefix}-freq`} value={t.frequency} onChange={(e) => set({ frequency: e.target.value })}>
              <option value="">—</option>
              {FREQUENCIES.map((f) => <option key={f.v} value={f.v}>{f.l}</option>)}
            </select>
          </div>
        )}
        <div className="fg">
          <label htmlFor={`${idPrefix}-date`}>{dateLabel(t)}</label>
          <DateInput id={`${idPrefix}-date`} value={t.startDate || ''} onChange={(e) => set({ startDate: e.target.value })} />
        </div>
        <div className="fg">
          <label htmlFor={`${idPrefix}-time`}>{t.frequency === 'DAILY' ? 'Done by (time) *' : 'Done by (time)'}</label>
          <input id={`${idPrefix}-time`} type="time" value={t.dueTime || ''} onChange={(e) => set({ dueTime: e.target.value })} />
        </div>
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        {t.frequency === 'DAILY'
          ? 'Daily tasks fall due Monday to Saturday (Sunday is off). The time is mandatory.'
          : t.adhoc ? 'A one-time task: it shows on the due date and stays until it is done.'
            : 'With no time given, the task is due by the end of that day.'}
      </div>
    </div>
  );
}
