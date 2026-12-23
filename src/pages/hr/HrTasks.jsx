import { useMemo, useState } from 'react';
import { hrApi } from '../../api.js';
import TaskForm, { EMPTY_TASK, taskBody, taskProblem } from '../../components/TaskForm.jsx';
import { TypeTag } from '../MyTasks.jsx';
import { useHr, Problem, err } from './ui.jsx';

// HRMS (Dec 2026) — the Tasks tab under HR: WHAT is to be done, by WHOM, HOW (the proof
// of completion) and WHEN (daily … annually, the date, the time — mandatory for daily).
// Pick the employee with the radio button, then add their checklist tasks. The tasks the
// reporting manager delegated show here too, read-only, so HR sees the whole load.

const fmtDay = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }) : '-');
const fmtTime = (hhmm) => {
  if (!hhmm) return 'end of day';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

export default function HrTasks({ canEditDelegated = false }) {
  const emps = useHr(() => hrApi.listEmployees({ current: 1 }), [], []);
  const tasks = useHr(() => hrApi.listTasks({}), [], []);
  const [sel, setSel] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ ...EMPTY_TASK });
  const [editing, setEditing] = useState(null);   // task being edited
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');   // shown beside the button, where the eye is
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };

  const countBy = useMemo(() => {
    const m = {};
    (tasks.data || []).forEach((t) => { m[t.employeeId] = (m[t.employeeId] || 0) + 1; });
    return m;
  }, [tasks.data]);
  const list = (emps.data || []).filter((e) => !q.trim()
    || [e.fullName, e.empCode, e.department, e.designation].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase())));
  const emp = (emps.data || []).find((e) => String(e.id) === sel);
  const mine = (tasks.data || []).filter((t) => String(t.employeeId) === sel);

  function pick(e) { setSel(String(e.id)); setEditing(null); setForm({ ...EMPTY_TASK }); setFormErr(''); }
  function edit(t) {
    setEditing(t);
    setFormErr('');
    setForm({ title: t.title || '', howTo: t.howTo || '', adhoc: !!t.adhoc, frequency: t.frequency || '', startDate: t.startDate || '', dueTime: t.dueTime || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function save() {
    const p = taskProblem(form);
    setFormErr(p || '');
    if (p) return;
    setBusy(true);
    try {
      if (editing) {
        await hrApi.updateTask(editing.id, taskBody(form));
        flash('g', '✅ Task updated. A change of schedule counts from now on — what was already due keeps its score.');
      } else {
        await hrApi.createTask({ ...taskBody(form), employeeId: emp.id });
        flash('g', `✅ Checklist task given to ${emp.fullName}.`);
      }
      setEditing(null);
      setForm({ ...EMPTY_TASK });
      tasks.reload();
    } catch (e) { setFormErr(err(e)); } finally { setBusy(false); }
  }
  async function cancel(t) {
    const reason = window.prompt(`Stop "${t.title}" for ${t.employeeName}? It will no longer fall due.\n\nReason (optional):`, '');
    if (reason === null) return;
    try { await hrApi.cancelTask(t.id, reason); flash('g', '✅ Task stopped.'); if (editing && editing.id === t.id) { setEditing(null); setForm({ ...EMPTY_TASK }); } tasks.reload(); }
    catch (e) { flash('r', err(e)); }
  }
  const editable = (t) => t.kind === 'CHECKLIST' || canEditDelegated;

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {/* Flex, not grid: index.css evens out every grid whose children are cards. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
        <div className="card" style={{ marginBottom: 0, flex: '0 1 300px', minWidth: 240 }}>
          <div className="ctitle">Employees <span className="tag tgr">{list.length}</span></div>
          <input placeholder="Search…" value={q} aria-label="Search employees for tasks" onChange={(e) => setQ(e.target.value)}
            style={{ width: '100%', height: 30, border: '1px solid var(--bd)', borderRadius: 7, padding: '0 9px', marginBottom: 8 }} />
          <Problem error={emps.error} />
          <div className="sy" style={{ maxHeight: 'calc(100vh - 330px)', overflow: 'auto' }}>
            {list.map((e) => (
              <label key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 6px', borderRadius: 7, cursor: 'pointer', background: sel === String(e.id) ? 'var(--gl)' : undefined }}>
                <input type="radio" name="task-emp" checked={sel === String(e.id)} aria-label={`Select ${e.fullName}`} onChange={() => pick(e)} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{e.fullName}</span>
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--i3)' }}>{[e.designation, e.department].filter(Boolean).join(' · ') || '—'}</span>
                </span>
                <span className="tag tgr" title="Live tasks">{countBy[e.id] || 0}</span>
              </label>
            ))}
          </div>
        </div>

        <div style={{ flex: '1 1 560px', minWidth: 0 }}>
          {!emp ? (
            <div className="card" style={{ color: 'var(--i3)', padding: 28, textAlign: 'center' }}>Select an employee on the left to see and give their tasks.</div>
          ) : (
            <>
              <div className="card">
                <div className="ctitle">{editing ? <>Edit task — <b>{editing.title}</b></> : <>Give a checklist task to <b>{emp.fullName}</b></>}</div>
                <TaskForm value={form} onChange={(v) => { setFormErr(''); setForm(v); }} allowAdhoc={!!(editing && editing.kind === 'DELEGATED')} idPrefix="hrt" />
                <div className="fbar" style={{ marginBottom: 0 }}>
                  <span style={{ flex: 1 }} />
                  {formErr && <span role="alert" style={{ color: 'var(--red)', fontSize: 12, fontWeight: 600 }}>{formErr}</span>}
                  {editing && <button className="btn btn-s" onClick={() => { setEditing(null); setForm({ ...EMPTY_TASK }); }}>Cancel edit</button>}
                  <button className="btn btn-g" onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? '💾 Save changes' : '➕ Add task'}</button>
                </div>
              </div>
              <div className="card">
                <div className="ctitle">{emp.fullName}&rsquo;s tasks <span className="tag tgr">{mine.length}</span></div>
                <Problem error={tasks.error} />
                <div className="tw">
                  <table>
                    <thead><tr><th>Task and proof</th><th>Type</th><th>When</th><th></th></tr></thead>
                    <tbody>
                      {mine.length === 0 ? <tr><td colSpan={4} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No tasks yet</td></tr>
                        : mine.map((t) => (
                          <tr key={t.id} className={editing && editing.id === t.id ? 'hi' : undefined}>
                            <td style={{ minWidth: 190 }}>
                              <div style={{ fontWeight: 600 }}>{t.title}</div>
                              <div style={{ fontSize: 11, color: 'var(--i2)' }}><span style={{ color: 'var(--i3)' }}>How:</span> {t.howTo}</div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}><TypeTag label={t.typeLabel} />{t.kind === 'DELEGATED' && <div style={{ fontSize: 10, color: 'var(--i3)' }}>from {t.assignedByName}</div>}</td>
                            <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                              <div><b>{t.frequencyLabel}</b> · by {fmtTime(t.dueTime)}</div>
                              <div style={{ color: 'var(--i3)' }}>next {fmtDay(t.nextDue)}</div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {editable(t) && <>
                                <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} aria-label={`Edit ${t.title}`} onClick={() => edit(t)}>✎ Edit</button>
                                <button className="btn btn-s" style={{ height: 24, fontSize: 11, marginLeft: 4, color: 'var(--red)' }} aria-label={`Stop ${t.title}`} onClick={() => cancel(t)}>Stop</button>
                              </>}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
