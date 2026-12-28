import { useCallback, useEffect, useState } from 'react';
import { tasksApi } from '../api.js';
import { ScoreBadge, ScoreBreakdown, BAND } from '../components/TaskScore.jsx';
import TaskForm, { EMPTY_TASK, taskBody, taskProblem } from '../components/TaskForm.jsx';
import Goals from './tasks/Goals.jsx';

// HRMS — the employee's task page (Dec 2026 brief).
//
//   Today          the checklist tasks HR gave, the tasks the reporting manager
//                  delegated (periodic and ad hoc), the late ones that can still be
//                  closed, what is coming up and tomorrow's nudges. Marking one done
//                  answers "Wow you completed this task on time today" — or with the
//                  delay in minutes.
//   My team        only for a reporting manager: the reportees' scores, delegating a
//                  task (periodic or ad hoc) and cancelling one.
//   12 week goal   only once the Super Admin made the employee eligible.
//
// The score at the top is the on-time % (the main score) with the completion % beside
// it in a smaller size, and the 12-week score next to them; clicking opens the breakdown.

const err = (e) => (e && e.message ? e.message : String(e));

function useLoad(fn, deps) {
  const [s, setS] = useState({ data: null, loading: true, error: '' });
  const run = useCallback(() => {
    let live = true;
    setS((x) => ({ ...x, loading: true, error: '' }));
    fn().then((d) => { if (live) setS({ data: d, loading: false, error: '' }); },
      (e) => { if (live) setS({ data: null, loading: false, error: err(e), status: e && e.status }); });
    return () => { live = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { ...s, reload: run };
}

const fmtDay = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }) : '');
const fmtTime = (hhmm) => {
  if (!hhmm) return 'end of day';
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
};
const minutes = (n) => {
  const v = Number(n) || 0;
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60), m = v % 60;
  if (h < 24) return `${h} h${m ? ' ' + m + ' min' : ''}`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ${h % 24} h`;
};

export const TYPE_TAG = {
  Checklist: { bg: '#e8effc', fg: '#1a4fa0' },
  Delegated: { bg: '#f3e8fd', fg: '#6b2fa3' },
  'Delegated ad hoc': { bg: '#fdf0e6', fg: '#a2501a' },
};
export function TypeTag({ label }) {
  const c = TYPE_TAG[label] || { bg: '#eee', fg: '#555' };
  return <span className="tag" style={{ background: c.bg, color: c.fg, fontSize: 10 }}>{label}</span>;
}

function StatusChip({ o }) {
  const map = {
    DONE_ON_TIME: ['✓ Done on time', BAND.green],
    DONE_LATE: [`✓ Done ${minutes(o.delayMin)} late`, BAND.orange],
    OVERDUE: [`Late by ${minutes(o.lateByMin)}`, BAND.red],
    MISSED: ['Not done', BAND.red],
    PENDING: [`Due by ${fmtTime(o.dueTime)}`, { fg: '#3b4a60', bg: '#eef2f7' }],
  };
  const [t, c] = map[o.status] || [o.status, { fg: '#555', bg: '#eee' }];
  return <span style={{ fontSize: 11, fontWeight: 700, color: c.fg, background: c.bg, borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap' }}>{t}</span>;
}

/** One occurrence of a task, with its Mark done button. */
function TaskRow({ o, onDone, busy, showDate }) {
  const done = o.status === 'DONE_ON_TIME' || o.status === 'DONE_LATE';
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 4px', borderBottom: '1px solid var(--bd)', opacity: done ? 0.8 : 1 }}>
      <div style={{ paddingTop: 2 }}>
        {done ? <span aria-label="done" style={{ fontSize: 18, color: o.onTime ? BAND.green.fg : BAND.orange.fg }}>✔</span>
          : <button className="btn btn-g" style={{ height: 28, fontSize: 12, padding: '0 10px' }} disabled={busy || !o.canMark}
              aria-label={`Mark done: ${o.title}${showDate ? ' (' + o.dueDate + ')' : ''}`} onClick={() => onDone(o)}>✓ Done</button>}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontSize: 14, textDecoration: done ? 'line-through' : 'none' }}>{o.title}</span>
          <TypeTag label={o.typeLabel} />
          <span className="tag tgr" style={{ fontSize: 10 }}>{o.frequencyLabel}</span>
          {o.coveringForName && <span className="tag ty" style={{ fontSize: 10 }} title="Your peer is on leave">Covering for {o.coveringForName}</span>}
        </div>
        <div style={{ fontSize: 12, color: 'var(--i2)', marginTop: 3 }}>
          <span style={{ color: 'var(--i3)' }}>How:</span> {o.howTo}
        </div>
        <div style={{ fontSize: 11, color: 'var(--i3)', marginTop: 2 }}>
          {showDate ? <>{fmtDay(o.dueDate)} · </> : null}by {fmtTime(o.dueTime)}
          {o.assignedBy ? <> · from {o.assignedBy}</> : null}
        </div>
      </div>
      <div><StatusChip o={o} /></div>
    </div>
  );
}

function Today({ board, reload }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function done(o) {
    setBusy(true);
    try {
      const r = await tasksApi.done(o.taskId, o.dueDate);
      setMsg({ ok: r.onTime, text: r.message, title: o.title });
      reload();
    } catch (e) { setMsg({ ok: false, error: true, text: err(e), title: o.title }); } finally { setBusy(false); }
  }
  const b = board;
  const todays = b.todays || [];
  const open = todays.filter((o) => o.status === 'PENDING' || o.status === 'OVERDUE');
  return (
    <>
      {msg && (
        <div className={'al ' + (msg.error ? 'al-r' : msg.ok ? 'al-g' : 'al-y')} role="status" style={{ fontSize: 14, alignItems: 'center' }}>
          <span style={{ fontSize: 20 }}>{msg.error ? '⚠️' : msg.ok ? '🎉' : '⏱'}</span>
          <span><b>{msg.title}</b> — {msg.text}</span>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={() => setMsg(null)}>OK</button>
        </div>
      )}
      {(b.nudges || []).map((n) => (
        <div key={n.taskId + n.dueDate} className="al al-b" style={{ alignItems: 'center' }}>🔔 <span>{n.message}</span></div>
      ))}
      {(b.overdue || []).length > 0 && (
        <div className="card" style={{ borderColor: '#f5a8a0' }}>
          <div className="ctitle" style={{ color: BAND.red.fg }}>Still open from earlier <span className="tag tr">{b.overdue.length}</span></div>
          <div className="pg-sub" style={{ marginTop: 0 }}>These were due earlier. Close them now — they count as done late; once the next one falls due they stay Not done.</div>
          {b.overdue.map((o) => <TaskRow key={o.taskId + o.dueDate} o={o} onDone={done} busy={busy} showDate />)}
        </div>
      )}
      <div className="card">
        <div className="ctitle">Today — {fmtDay(b.today)} <span className="tag tgr">{open.length} open of {todays.length}</span></div>
        {todays.length === 0
          ? <div style={{ padding: '16px 4px', color: 'var(--i3)' }}>Nothing due today. {b.upcoming && b.upcoming.length ? 'See what is coming up below.' : ''}</div>
          : todays.map((o) => <TaskRow key={o.taskId + o.dueDate} o={o} onDone={done} busy={busy} />)}
      </div>
      {(b.upcoming || []).length > 0 && (
        <div className="card">
          <div className="ctitle">Coming up this week <span className="tag tgr">{b.upcoming.length}</span></div>
          <div className="pg-sub" style={{ marginTop: 0 }}>Weekly, monthly and one-time tasks due in the next 7 days. Finishing one early counts as on time.</div>
          {b.upcoming.map((o) => <TaskRow key={o.taskId + o.dueDate} o={o} onDone={done} busy={busy} showDate />)}
        </div>
      )}
    </>
  );
}

/** The reporting manager's tab. */
function Team() {
  const team = useLoad(() => tasksApi.team({ period: 'THIS_WEEK' }), []);
  const [form, setForm] = useState({ ...EMPTY_TASK, employeeId: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [breakdown, setBreakdown] = useState(null);
  const [formErr, setFormErr] = useState('');   // shown beside the button, where the eye is
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };

  async function delegate() {
    if (!form.employeeId) { flash('r', 'Choose the reportee.'); return; }
    const p = taskProblem(form);
    setFormErr(p || '');
    if (p) return;
    setBusy(true);
    try {
      await tasksApi.delegate({ ...taskBody(form), employeeId: Number(form.employeeId) });
      const who = (team.data.reportees || []).find((r) => String(r.id) === String(form.employeeId));
      flash('g', `✅ Delegated to ${who ? who.fullName : 'the reportee'}.`);
      setForm({ ...EMPTY_TASK, employeeId: form.employeeId });
      team.reload();
    } catch (e) { setFormErr(err(e)); } finally { setBusy(false); }
  }
  async function cancel(t) {
    const reason = window.prompt(`Cancel "${t.title}" for ${t.employeeName}? It will no longer be due or counted.\n\nReason (optional):`, '');
    if (reason === null) return;
    try { await tasksApi.cancel(t.id, reason); flash('g', '✅ Task cancelled.'); team.reload(); } catch (e) { flash('r', err(e)); }
  }

  if (team.loading && !team.data) return <div className="pg-sub">Loading…</div>;
  if (team.error) return <div className="al al-r">{team.error}</div>;
  const reps = team.data.reportees || [];
  const delegated = team.data.delegated || [];
  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="card">
        <div className="ctitle">My reportees <span className="tag tgr">{reps.length}</span></div>
        <div className="pg-sub" style={{ marginTop: 0 }}>This week&rsquo;s task score of each person who reports to you. Click a score for the breakdown; pick the radio to delegate a task.</div>
        <div className="tw">
          <table>
            <thead><tr><th style={{ width: 30 }}></th><th>Employee</th><th>Department</th><th>Designation</th><th>This week</th></tr></thead>
            <tbody>
              {reps.map((r) => (
                <tr key={r.id} className={String(form.employeeId) === String(r.id) ? 'hi' : undefined}>
                  <td style={{ textAlign: 'center' }}><input type="radio" name="team-pick" aria-label={`Delegate to ${r.fullName}`} checked={String(form.employeeId) === String(r.id)} onChange={() => { setFormErr(''); setForm({ ...form, employeeId: String(r.id) }); }} /></td>
                  <td style={{ fontWeight: 600 }}>{r.fullName} <span className="tag tb" style={{ fontSize: 9 }}>{r.empCode}</span></td>
                  <td style={{ fontSize: 11 }}>{r.department || '-'}</td>
                  <td style={{ fontSize: 11 }}>{r.designation || '-'}</td>
                  <td><ScoreBadge size="sm" score={r.score} onOpen={() => setBreakdown(r)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="ctitle">Delegate a task {form.employeeId ? <>to <b>{(reps.find((r) => String(r.id) === String(form.employeeId)) || {}).fullName}</b></> : null}</div>
        {!form.employeeId ? <div className="pg-sub" style={{ marginTop: 0 }}>Pick a reportee above first.</div> : (
          <>
            <TaskForm value={form} onChange={(v) => { setFormErr(''); setForm({ ...v, employeeId: form.employeeId }); }} allowAdhoc idPrefix="dlg" />
            <div className="fbar" style={{ marginBottom: 0 }}>
              <span style={{ flex: 1 }} />
              {formErr && <span role="alert" style={{ color: 'var(--red)', fontSize: 12, fontWeight: 600 }}>{formErr}</span>}
              <button className="btn btn-g" onClick={delegate} disabled={busy}>{busy ? 'Saving…' : '➕ Delegate task'}</button>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="ctitle">Tasks I delegated <span className="tag tgr">{delegated.filter((t) => t.status === 'ACTIVE').length} live</span></div>
        <div className="tw sy" style={{ maxHeight: 360 }}>
          <table>
            <thead><tr><th>Employee</th><th>Task</th><th>Type</th><th>How often</th><th>Next due</th><th>Time</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {delegated.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>Nothing delegated yet</td></tr>
                : delegated.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{t.employeeName}</td>
                    <td><div style={{ fontWeight: 600 }}>{t.title}</div><div style={{ fontSize: 11, color: 'var(--i3)' }}>{t.howTo}</div></td>
                    <td><TypeTag label={t.typeLabel} /></td>
                    <td style={{ fontSize: 11 }}>{t.frequencyLabel}</td>
                    <td style={{ fontSize: 11 }}>{t.nextDue ? fmtDay(t.nextDue) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{t.dueTime ? fmtTime(t.dueTime) : '-'}</td>
                    <td>{t.status === 'ACTIVE' ? <span className="tag tg">Live</span>
                      : <span className="tag tr" title={t.cancelReason || ''}>{t.status === 'CANCELLED' ? 'Cancelled' : t.status}</span>}</td>
                    <td>{t.status === 'ACTIVE' && <button className="btn btn-s" style={{ height: 24, fontSize: 11, color: 'var(--red)' }} aria-label={`Cancel ${t.title}`} onClick={() => cancel(t)}>Cancel</button>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      {breakdown && <ScoreBreakdown title={`${breakdown.fullName} — task score`} load={(p) => tasksApi.reporteeScore(breakdown.id, p)} onClose={() => setBreakdown(null)} />}
    </>
  );
}

export default function MyTasks() {
  const me = useLoad(() => tasksApi.me(), []);
  const board = useLoad(() => (me.data && me.data.linked ? tasksApi.board() : Promise.resolve(null)), [me.data && me.data.linked]);
  const [tab, setTab] = useState('today');
  const [breakdown, setBreakdown] = useState(false);

  if (me.loading) return <div id="app"><div className="pg-sub" style={{ padding: 24 }}>Loading…</div></div>;
  if (me.error) return <div id="app"><div className="al al-r" style={{ margin: 16 }}>{me.error}</div></div>;
  if (!me.data.linked) {
    return (
      <div id="app">
        <div className="pg-ttl">My tasks</div>
        <div className="card" style={{ maxWidth: 620 }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Your login is not linked to an employee record yet.</div>
          <div style={{ fontSize: 13, color: 'var(--i2)' }}>Ask HR to open your employee details and link this login under <b>Task page login</b>. Your tasks and your score will show here after that.</div>
        </div>
      </div>
    );
  }
  const e = me.data.employee;
  const tabs = [
    { k: 'today', label: '✅ My tasks' },
    ...(me.data.reportees > 0 ? [{ k: 'team', label: `👥 My team (${me.data.reportees})` }] : []),
    ...(me.data.goalEligible ? [{ k: 'goals', label: '🎯 12 week goal' }] : []),
  ];
  const b = board.data;
  return (
    <div id="app">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="pg-ttl">Hello, {e.fullName}</div>
          <div className="pg-sub" style={{ marginBottom: 0 }}>{[e.designation, e.department].filter(Boolean).join(' · ')}{e.empCode ? ` · ${e.empCode}` : ''}</div>
        </div>
        {b && <ScoreBadge score={b.score && b.score.total ? { ...b.score.total } : null} goal={b.goal} onOpen={() => setBreakdown(true)} />}
      </div>
      {tabs.length > 1 && (
        <div className="step-bar" style={{ flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <div key={t.k} className={'step-tab' + (tab === t.k ? ' on' : '')} style={{ cursor: 'pointer' }} onClick={() => setTab(t.k)}>{t.label}</div>
          ))}
        </div>
      )}
      {tab === 'today' && (board.error ? <div className="al al-r">{board.error}</div>
        : !b ? <div className="pg-sub">Loading…</div> : <Today board={b} reload={board.reload} />)}
      {tab === 'team' && <Team />}
      {tab === 'goals' && <Goals onChange={board.reload} />}
      {breakdown && <ScoreBreakdown title="My task score" load={(p) => tasksApi.score(p)} onClose={() => setBreakdown(false)} />}
    </div>
  );
}

