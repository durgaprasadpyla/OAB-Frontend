import { useCallback, useEffect, useMemo, useState } from 'react';
import { tasksApi, hrApi } from '../api.js';
import { ScoreBadge, ScoreBreakdown, BAND, bandOf } from './TaskScore.jsx';
import TaskForm, { taskBody, taskProblem } from './TaskForm.jsx';
import { TypeTag } from '../pages/MyTasks.jsx';
import { GoalEligibility } from '../pages/hr/EmployeeHrms.jsx';

// HRMS — Super Admin → Dashboard → Employees. Every current employee with the week's
// task score, the score till date and, for those on a 12-week goal, the week's tactic
// score and the overall 12-week score (professional goals only — the personal ones stay
// with the employee). Pick the radio button to see that person's HR checklist and
// delegated tasks (and change what, when, how often, the deadline), their scores over
// time, and their 12-week goals — the record an appraisal is read from.

const err = (e) => (e && e.message ? e.message : String(e));
const pct = (v) => (v == null ? '—' : `${Math.round(Number(v))}%`);
const PURPLE = '#4a3aa8';
const fmtDay = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const fmtTime = (hhmm) => {
  if (!hhmm) return 'end of day';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

function Pct({ v, size = 13 }) {
  const b = BAND[bandOf(v)];
  return <span style={{ fontWeight: 700, fontSize: size, color: b ? b.fg : 'var(--i3)' }}>{pct(v)}</span>;
}

function EditTask({ task, onClose, onSaved }) {
  const [form, setForm] = useState({ title: task.title || '', howTo: task.howTo || '', adhoc: !!task.adhoc, frequency: task.frequency || '', startDate: task.startDate || '', dueTime: task.dueTime || '' });
  const [msg, setMsg] = useState('');
  async function save() {
    const p = taskProblem(form);
    if (p) { setMsg(p); return; }
    try { await hrApi.updateTask(task.id, taskBody(form)); onSaved(); } catch (e) { setMsg(err(e)); }
  }
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9600, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 12px', overflow: 'auto' }} onClick={onClose}>
      <div role="dialog" aria-label="Edit task" onClick={(e) => e.stopPropagation()} style={{ background: 'var(--wh)', borderRadius: 12, maxWidth: 760, width: '100%', padding: '18px 20px' }}>
        <div className="ctitle">Edit task — {task.employeeName} <TypeTag label={task.typeLabel} /></div>
        {msg && <div className="al al-r">{msg}</div>}
        <TaskForm value={form} onChange={setForm} allowAdhoc={task.kind === 'DELEGATED'} idPrefix="sa-edit" />
        <div className="pg-sub">A change to how often, the date or the time counts from now on — what was already due keeps its score.</div>
        <div className="fbar" style={{ marginBottom: 0 }}>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={onClose}>Cancel</button>
          <button className="btn btn-g" onClick={save}>💾 Save</button>
        </div>
      </div>
    </div>
  );
}

function Detail({ row, onChanged }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const load = useCallback(() => { tasksApi.adminEmployee(row.id).then(setD, (e) => setError(err(e))); }, [row.id]);
  useEffect(() => { setD(null); setError(''); load(); }, [load]);
  async function stop(t) {
    const reason = window.prompt(`Stop "${t.title}" for ${t.employeeName}? It will no longer fall due.\n\nReason (optional):`, '');
    if (reason === null) return;
    try { await hrApi.cancelTask(t.id, reason); load(); onChanged(); } catch (e) { window.alert(err(e)); }
  }
  if (error) return <div className="al al-r">{error}</div>;
  if (!d) return <div className="card pg-sub">Loading…</div>;
  const periods = [['THIS_WEEK', 'This week'], ['LAST_WEEK', 'Last week'], ['THIS_MONTH', 'This month'], ['LAST_MONTH', 'Last month'], ['TILL_DATE', 'Till date']];
  const g = d.goals || {};
  const prof = g.professional || {};
  return (
    <>
      <div className="card" style={{ borderColor: '#9cc3ec' }}>
        <div className="ctitle">{row.fullName} <span className="tag tb" style={{ fontSize: 9 }}>{row.empCode}</span> <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--i3)' }}>{[row.designation, row.department].filter(Boolean).join(' · ')}{row.reportingManager ? ` · reports to ${row.reportingManager}` : ''}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
          {periods.map(([k, l]) => {
            const s = (d.scores || {})[k] || {};
            const t = s.total || {};
            const b = BAND[bandOf(t.onTimePct)];
            return (
              <button key={k} type="button" onClick={() => setBreakdown(k)} style={{ textAlign: 'left', border: '1px solid var(--bd)', borderRadius: 10, padding: '8px 12px', background: b ? b.bg : '#f6f7f9', cursor: 'pointer' }}>
                <div style={{ fontSize: 11, color: 'var(--i3)' }}>{l}</div>
                {t.onTimePct == null
                  ? <div style={{ fontSize: 12, color: 'var(--i3)', padding: '4px 0' }}>nothing due</div>
                  : <div><Pct v={t.onTimePct} size={20} /> <span style={{ fontSize: 11, color: 'var(--i2)' }}>{pct(t.completionPct)} done</span></div>}
                <div style={{ fontSize: 10, color: 'var(--i3)' }}>{t.due || 0} due · {t.missed || 0} missed</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="ctitle">Tasks <span className="tag tgr">{(d.tasks || []).length}</span></div>
        <div className="tw">
          <table>
            <thead><tr><th>What</th><th>How (proof)</th><th>Type</th><th>How often</th><th>Next due</th><th>By</th><th>Given by</th><th></th></tr></thead>
            <tbody>
              {(d.tasks || []).length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No live tasks</td></tr>
                : d.tasks.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{t.title}</td>
                    <td style={{ fontSize: 11 }}>{t.howTo}</td>
                    <td><TypeTag label={t.typeLabel} /></td>
                    <td style={{ fontSize: 11 }}>{t.frequencyLabel}</td>
                    <td style={{ fontSize: 11 }}>{fmtDay(t.nextDue)}</td>
                    <td style={{ fontSize: 11 }}>{fmtTime(t.dueTime)}</td>
                    <td style={{ fontSize: 11 }}>{t.assignedByName || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} aria-label={`Edit ${t.title}`} onClick={() => setEdit(t)}>✎ Edit</button>
                      <button className="btn btn-s" style={{ height: 24, fontSize: 11, marginLeft: 4, color: 'var(--red)' }} aria-label={`Stop ${t.title}`} onClick={() => stop(t)}>Stop</button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <GoalEligibility emp={{ ...row, goalEligible: d.employee.goalEligible }} onChanged={() => { load(); onChanged(); }} />
        {g.cycle && (
          <>
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0 10px' }}>
              <div><div style={{ fontSize: 11, color: PURPLE }}>Professional 12-week score</div><div style={{ fontSize: 28, fontWeight: 800, color: PURPLE }}>{prof.overall == null ? '—' : `${prof.overall}%`}</div></div>
              <div><div style={{ fontSize: 11, color: 'var(--i3)' }}>Week {g.cycle.currentWeek} score</div><div style={{ fontSize: 18, fontWeight: 700 }}>{prof.currentWeekScore == null ? '—' : `${prof.currentWeekScore}%`}</div></div>
              <div style={{ display: 'flex', gap: 4 }}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => {
                  const s = (prof.weeks || []).find((x) => x.week === w);
                  return <div key={w} title={`Week ${w}`} style={{ width: 34, textAlign: 'center', fontSize: 10, borderRadius: 5, padding: '3px 0', background: s ? '#efeafe' : '#f3f4f6', color: s ? PURPLE : 'var(--i3)', outline: w === g.cycle.currentWeek ? `2px solid ${PURPLE}` : 'none' }}>W{w}<br />{s ? Math.round(Number(s.score)) : '·'}</div>;
                })}
              </div>
            </div>
            {(g.goals || []).map((goal) => {
              const ef = (g.effort || []).find((x) => x.goalId === goal.id) || {};
              return (
                <div key={goal.id} style={{ border: '1px solid var(--bd)', borderLeft: `4px solid ${PURPLE}`, borderRadius: 8, padding: '8px 12px', marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <b>Goal {goal.seq}: {goal.title}</b>
                    <span style={{ fontSize: 12, color: PURPLE }}>score {goal.overall == null ? '—' : `${goal.overall}%`}</span>
                    <span style={{ fontSize: 11, color: 'var(--i2)' }} title="Lead tactics done for each lag (win) completed">
                      Lead effort per win: <b>{ef.leadPerLag == null ? '—' : ef.leadPerLag}</b> ({ef.leadDone || 0} leads done · {ef.lagDone || 0} of {ef.lagDue || 0} wins)
                    </span>
                    {goal.completed === true && <span className="tag tg">Completed</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--i2)', marginTop: 4 }}>
                    {(goal.tactics || []).map((t) => (
                      <span key={t.id} style={{ display: 'inline-block', marginRight: 12 }}>{t.lag ? '🏁' : '•'} {t.title} <span style={{ color: 'var(--i3)' }}>({t.dueLabel})</span></span>
                    ))}
                  </div>
                </div>
              );
            })}
            {(g.goals || []).length === 0 && <div className="pg-sub">No professional goals written yet.</div>}
          </>
        )}
        {(g.history || []).length > 0 && (
          <>
            <div className="ctitle" style={{ fontSize: 12, marginTop: 8 }}>Completed 12-week years</div>
            <table>
              <tbody>
                {g.history.map((h) => (
                  <tr key={h.id}><td style={{ fontSize: 11 }}>{fmtDay(h.startDate)} – {fmtDay(h.endDate)}</td>
                    <td style={{ fontSize: 11 }}>{(h.goals || []).map((x) => x.title + (x.completed ? ' ✓' : '')).join(' · ')}</td>
                    <td style={{ fontWeight: 700, color: PURPLE, textAlign: 'right' }}>{h.professional == null ? '—' : `${h.professional}%`}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      {edit && <EditTask task={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); onChanged(); }} />}
      {breakdown && <ScoreBreakdown title={`${row.fullName} — task score`} initialPeriod={breakdown} load={(p) => tasksApi.adminScore(row.id, p)} onClose={() => setBreakdown(null)} />}
    </>
  );
}

export default function EmployeesScores() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState('');
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const load = useCallback(() => { tasksApi.adminEmployees().then(setRows, (e) => setError(err(e))); }, []);
  useEffect(load, [load]);
  const depts = useMemo(() => [...new Set((rows || []).map((r) => r.department).filter(Boolean))].sort(), [rows]);
  const shown = (rows || []).filter((r) => (!dept || r.department === dept)
    && (!q.trim() || [r.fullName, r.empCode, r.designation, r.reportingManager].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase()))));
  const row = (rows || []).find((r) => String(r.id) === sel);
  return (
    <div>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>👥 Employees <span className="tag tgr">{shown.length}</span></div>
          <input placeholder="Search name / manager…" value={q} aria-label="Search employees" onChange={(e) => setQ(e.target.value)} />
          <select value={dept} aria-label="Department" onChange={(e) => setDept(e.target.value)}>
            <option value="">All departments</option>
            {depts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <span style={{ flex: 1 }} />
          <span className="pg-sub" style={{ margin: 0 }}>On-time % is the score · <span style={{ color: BAND.green.fg }}>≥ 90</span> · <span style={{ color: BAND.orange.fg }}>75–89</span> · <span style={{ color: BAND.red.fg }}>&lt; 75</span></span>
          <button className="btn btn-s" onClick={load}>↻</button>
        </div>
        {error && <div className="al al-r">{error}</div>}
        <div className="tw sy" style={{ maxHeight: sel ? 300 : 'calc(100vh - 300px)' }}>
          <table>
            <thead><tr>
              <th style={{ width: 30 }}></th><th>Employee</th><th>Department</th><th>Reporting manager</th>
              <th style={{ textAlign: 'right' }}>Live tasks</th><th>This week</th><th>Till date</th>
              <th style={{ textAlign: 'right' }}>12-week · this week</th><th style={{ textAlign: 'right' }}>12-week · overall</th>
            </tr></thead>
            <tbody>
              {!rows ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No employees</td></tr>
                  : shown.map((r) => (
                    <tr key={r.id} className={sel === String(r.id) ? 'hi' : undefined}>
                      <td style={{ textAlign: 'center' }}><input type="radio" name="sa-emp" checked={sel === String(r.id)} aria-label={`Select ${r.fullName}`} onChange={() => setSel(String(r.id))} /></td>
                      <td style={{ fontWeight: 600 }}>{r.fullName} <span className="tag tb" style={{ fontSize: 9 }}>{r.empCode}</span><div style={{ fontSize: 10, color: 'var(--i3)', fontWeight: 400 }}>{r.designation || ''}</div></td>
                      <td style={{ fontSize: 11 }}>{r.department || '-'}</td>
                      <td style={{ fontSize: 11 }}>{r.reportingManager || '-'}</td>
                      <td style={{ textAlign: 'right' }}>{r.liveTasks}</td>
                      <td><ScoreBadge size="sm" score={r.week && r.week.total} /></td>
                      <td>{r.tillDate && r.tillDate.total && r.tillDate.total.onTimePct != null
                        ? <><Pct v={r.tillDate.total.onTimePct} /> <span style={{ fontSize: 10, color: 'var(--i3)' }}>{pct(r.tillDate.total.completionPct)} done</span></>
                        : <span style={{ fontSize: 11, color: 'var(--i3)', whiteSpace: 'nowrap' }}>nothing due</span>}</td>
                      <td style={{ textAlign: 'right', color: PURPLE }}>{r.goalEligible ? (r.goal && r.goal.weekScore != null ? `${r.goal.weekScore}%` : '—') : <span style={{ color: 'var(--i3)', fontSize: 11 }}>not on a goal</span>}</td>
                      <td style={{ textAlign: 'right', color: PURPLE, fontWeight: 700 }}>{r.goalEligible ? (r.goal && r.goal.overall != null ? `${r.goal.overall}%` : '—') : ''}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
      {row && <Detail key={row.id} row={row} onChanged={load} />}
    </div>
  );
}
