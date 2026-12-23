import { useEffect, useState } from 'react';
import { hrApi, tasksApi } from '../../api.js';
import { err } from './ui.jsx';

// HRMS (Dec 2026) — the employee form's new sections.
//
//   Equipment assigned     Laptop · Mobile phone · Keypad phone · Printer · Others (say what)
//   Soft assignments       Email ID · OAB tool access · Any other login (each a text)
//   Peer                   who does the tasks while the employee is on leave — a current
//                          employee of the same department
//   Task page login        the login that opens the employee's task page
//   12-week goal           Super Admin only: "Eligible for a 12 week goal" + the start date

export const ASSET_ITEMS = ['Laptop', 'Mobile phone', 'Keypad phone', 'Printer', 'Others'];
export const ACCESS_KINDS = [
  { kind: 'Email ID', label: 'Email ID', placeholder: 'e.g. ravi@bloomflex.com' },
  { kind: 'OAB tool access', label: 'OAB tool access', placeholder: 'login name / role in this tool' },
  { kind: 'Other login', label: 'Any other login', placeholder: 'e.g. Tally user, GST portal' },
];

const sub = (t) => <div className="ctitle" style={{ fontSize: 11, margin: '10px 0 4px' }}>{t}</div>;

/** Checkboxes per item; a checked item gets a text for its model / serial (Others: what it is). */
export function EquipmentFields({ assets, onChange }) {
  const list = assets || [];
  const rowOf = (item) => list.filter((a) => a.item === item);
  function toggle(item, on) {
    if (on) onChange([...list, { item, detail: '' }]);
    else onChange(list.filter((a) => a.item !== item));
  }
  function setDetail(idx, item, v) {
    let n = -1;
    onChange(list.map((a) => { if (a.item === item) { n += 1; if (n === idx) return { ...a, detail: v }; } return a; }));
  }
  return (
    <>
      {sub('Equipment assigned')}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8, alignItems: 'start' }}>
        {ASSET_ITEMS.map((item) => {
          const rows = rowOf(item);
          const on = rows.length > 0;
          return (
            <div key={item} className="fg" style={{ background: on ? '#f4f8fd' : 'transparent', border: '1px solid ' + (on ? '#cfe0f3' : 'var(--bd)'), borderRadius: 8, padding: '6px 8px', marginBottom: 0 }}>
              <label className="cb" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                <input type="checkbox" checked={on} aria-label={item} onChange={(e) => toggle(item, e.target.checked)} /><span>{item}</span>
              </label>
              {rows.map((a, i) => (
                <input key={a.id || i} style={{ marginTop: 4 }} value={a.detail || ''} aria-label={item === 'Others' ? 'Other equipment' : `${item} details`}
                  placeholder={item === 'Others' ? 'Which item? *' : 'Model / serial no. (optional)'} onChange={(e) => setDetail(i, item, e.target.value)} />
              ))}
              {on && (
                <button type="button" className="btn btn-s" style={{ height: 20, fontSize: 10, marginTop: 4, padding: '0 6px', alignSelf: 'flex-start' }}
                  onClick={() => onChange([...list, { item, detail: '' }])}>＋ another</button>
              )}
              {returnedNote(rows)}
            </div>
          );
        })}
      </div>
    </>
  );
}
function returnedNote(rows) {
  const back = rows.filter((a) => a.returned);
  return back.length ? <div style={{ fontSize: 10, color: '#1e7e34', marginTop: 2 }}>✓ {back.length} returned</div> : null;
}

/** Three text fields; stored as rows (kind, value). */
export function AccessFields({ access, onChange }) {
  const list = access || [];
  const valueOf = (kind) => (list.find((a) => a.kind === kind) || {}).value || '';
  function set(kind, value) {
    const has = list.some((a) => a.kind === kind);
    onChange(has ? list.map((a) => (a.kind === kind ? { ...a, value } : a)) : [...list, { kind, value }]);
  }
  return (
    <>
      {sub('Soft assignments')}
      <div className="g4" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        {ACCESS_KINDS.map((k) => (
          <div key={k.kind} className="fg">
            <label>{k.label}{(list.find((a) => a.kind === k.kind) || {}).disabled ? <span style={{ color: 'var(--red)', marginLeft: 6 }}>disabled</span> : null}</label>
            <input value={valueOf(k.kind)} placeholder={k.placeholder} aria-label={k.label} onChange={(e) => set(k.kind, e.target.value)} />
          </div>
        ))}
      </div>
    </>
  );
}

/** Body pieces for the save: only rows with something in them; ids kept so answers survive. */
export function hrmsBody(editing) {
  const out = {};
  out.assets = (editing.assets || []).filter((a) => a.item).map((a) => ({ ...(a.id ? { id: a.id } : {}), item: a.item, detail: (a.detail || '').trim() || null }));
  out.access = (editing.access || []).filter((a) => String(a.value || '').trim()).map((a) => ({ ...(a.id ? { id: a.id } : {}), kind: a.kind, value: String(a.value).trim() }));
  out.peerEmployeeId = editing.peerEmployeeId ? Number(editing.peerEmployeeId) : null;
  const n = (v) => (v === '' || v == null ? null : Number(v));
  out.clEntitled = n(editing.clEntitled);
  out.elEntitled = n(editing.elEntitled);
  return out;
}

/** The task page login: create one (role "employee", own password on first sign-in) or link an existing one. */
export function TaskLogin({ emp, onChanged }) {
  const [mode, setMode] = useState('create');
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!emp || !emp.id) return null;
  async function link() {
    if (!u.trim()) { setMsg({ t: 'r', text: 'Give the login name.' }); return; }
    if (mode === 'create' && p.length < 6) { setMsg({ t: 'r', text: 'The first password needs at least 6 characters.' }); return; }
    setBusy(true);
    try {
      const r = await hrApi.linkLogin(emp.id, { username: u.trim(), password: mode === 'create' ? p : null });
      setMsg({ t: 'g', text: mode === 'create' ? `✅ Login "${r.username}" created — ${emp.firstName || emp.fullName} sets a new password at the first sign-in.` : `✅ Linked to "${r.username}".` });
      setU(''); setP('');
      onChanged(r.username);
    } catch (e) { setMsg({ t: 'r', text: err(e) }); } finally { setBusy(false); }
  }
  async function unlink() {
    if (!window.confirm(`Unlink the login "${emp.loginUsername}"? It stays as a login, but stops opening ${emp.fullName}'s tasks.`)) return;
    try { await hrApi.unlinkLogin(emp.id); onChanged(null); setMsg(null); } catch (e) { setMsg({ t: 'r', text: err(e) }); }
  }
  return (
    <>
      {sub('Task page login')}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {emp.loginUsername ? (
        <div className="fbar" style={{ marginBottom: 4 }}>
          <span style={{ fontSize: 13 }}>Signs in as <b>{emp.loginUsername}</b> to see their tasks{emp.reportees ? ' and their team' : ''}.</span>
          <button type="button" className="btn btn-s" onClick={unlink}>Unlink</button>
        </div>
      ) : (
        <div className="fbar" style={{ marginBottom: 4 }}>
          <label className="cb"><input type="radio" name="tl-mode" checked={mode === 'create'} onChange={() => setMode('create')} /><span>New login</span></label>
          <label className="cb"><input type="radio" name="tl-mode" checked={mode === 'link'} onChange={() => setMode('link')} /><span>Existing login (e.g. a manager&rsquo;s)</span></label>
          <input placeholder="login name" value={u} aria-label="Task login name" onChange={(e) => setU(e.target.value)} style={{ width: 150 }} />
          {mode === 'create' && <input type="password" placeholder="first password" value={p} aria-label="Task login password" onChange={(e) => setP(e.target.value)} style={{ width: 150 }} autoComplete="new-password" />}
          <button type="button" className="btn btn-s" onClick={link} disabled={busy}>{mode === 'create' ? 'Create login' : 'Link'}</button>
        </div>
      )}
      <div className="pg-sub" style={{ marginTop: 0 }}>Optional — an employee with a login sees and closes their own tasks; without one HR and the manager still track them.</div>
    </>
  );
}

/** Super Admin only: "Eligible for a 12-week goal" + the start date. */
export function GoalEligibility({ emp, onChanged }) {
  const [on, setOn] = useState(!!emp.goalEligible);
  const [start, setStart] = useState('');
  const [msg, setMsg] = useState(null);
  const [cycle, setCycle] = useState(null);
  useEffect(() => {
    setOn(!!emp.goalEligible); setMsg(null);
    if (!emp.id) return;
    tasksApi.adminEmployee(emp.id).then((d) => {
      const c = d && d.goals && d.goals.cycle;
      setCycle(c || null);
      setStart(c ? c.startDate : '');
    }, () => setCycle(null));
  }, [emp.id, emp.goalEligible]);
  if (!emp.id) return null;
  async function save(restart = false) {
    if (on && !start) { setMsg({ t: 'r', text: 'Pick the start date of the 12-week year.' }); return; }
    try {
      const page = await tasksApi.setGoal(emp.id, { eligible: on, startDate: on ? start : null, restart });
      setCycle(page.cycle || null);
      setMsg({ t: 'g', text: on ? `✅ ${emp.fullName} has the 12 week goal tab from ${new Date(start + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}.` : '✅ 12-week goal switched off.' });
      onChanged && onChanged(on);
    } catch (e) {
      const t = err(e);
      if (/restart/i.test(t) && window.confirm(`${t}\n\nRestart the 12-week year from the new date? The current one is kept in the history.`)) { save(true); return; }
      setMsg({ t: 'r', text: t });
    }
  }
  return (
    <>
      {sub('12-week goal (Super Admin)')}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="fbar" style={{ marginBottom: 4 }}>
        <label className="cb"><input type="checkbox" checked={on} aria-label="Eligible for a 12 week goal" onChange={(e) => setOn(e.target.checked)} /><span>Eligible for a 12 week goal</span></label>
        {on && <label style={{ fontSize: 12 }}>Start date <input type="date" value={start || ''} aria-label="12 week goal start date" onChange={(e) => setStart(e.target.value)} /></label>}
        <button type="button" className="btn btn-s" onClick={() => save(false)}>Save</button>
        {cycle && <span className="pg-sub" style={{ margin: 0 }}>Current year: week {cycle.currentWeek} of 12, ends {new Date(cycle.endDate + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>}
      </div>
    </>
  );
}
