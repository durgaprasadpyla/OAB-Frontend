import { useCallback, useEffect, useMemo, useState } from 'react';
import { tasksApi } from '../api.js';
import { TypeTag } from './MyTasks.jsx';

// HRMS — the coordinator's board: every employee's tasks in one place, by colour.
//   red     delayed and not completed
//   orange  nearing the deadline (due within 24 hours) and not completed
//   yellow  due in the coming 3 days
//   green   completed
// The board covers the last 7 days and the next 3; it refreshes every two minutes.

const COLOURS = [
  { k: 'red', label: 'Delayed — not done', fg: '#b71c1c', bg: '#fdecea', bar: '#e53935' },
  { k: 'orange', label: 'Nearing deadline', fg: '#a24a00', bg: '#fff1e0', bar: '#fb8c00' },
  { k: 'yellow', label: 'Due in the next 3 days', fg: '#7a5a00', bg: '#fff9db', bar: '#fbc02d' },
  { k: 'green', label: 'Completed', fg: '#1b5e20', bg: '#e8f5e9', bar: '#43a047' },
];
const C = Object.fromEntries(COLOURS.map((c) => [c.k, c]));

const err = (e) => (e && e.message ? e.message : String(e));
const when = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' });
};
const ago = (min) => {
  const v = Number(min) || 0;
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60);
  return h < 24 ? `${h} h ${v % 60} min` : `${Math.floor(h / 24)} d ${h % 24} h`;
};

export default function Coordinator() {
  const [filters, setFilters] = useState({ departmentId: '', employeeId: '' });
  const [only, setOnly] = useState('');          // '' = every colour
  const [q, setQ] = useState('');
  const [state, setState] = useState({ data: null, error: '', loading: true });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    tasksApi.coordinator({ departmentId: filters.departmentId || undefined, employeeId: filters.employeeId || undefined })
      .then((d) => setState({ data: d, error: '', loading: false }), (e) => setState({ data: null, error: err(e), loading: false }));
  }, [filters.departmentId, filters.employeeId]);
  useEffect(() => { load(); const t = setInterval(load, 120000); return () => clearInterval(t); }, [load]);

  const items = (state.data && state.data.items) || [];
  const depts = (state.data && state.data.departments) || [];
  const people = useMemo(() => {
    const m = new Map();
    items.forEach((i) => m.set(i.employeeId, i.employeeName));
    return [...m.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  }, [items]);
  const shown = items.filter((i) => (!only || i.colour === only)
    && (!q.trim() || [i.title, i.employeeName, i.department, i.assignedBy].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase()))));
  const counts = (state.data && state.data.counts) || {};

  return (
    <div id="app">
      <div className="pg-ttl">Task board</div>
      <div className="pg-sub">Everyone&rsquo;s checklist and delegated tasks — the last 7 days and the next 3. Refreshes every 2 minutes.</div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
        {COLOURS.map((c) => (
          <button key={c.k} type="button" onClick={() => setOnly(only === c.k ? '' : c.k)} aria-pressed={only === c.k}
            style={{ textAlign: 'left', border: `2px solid ${only === c.k ? c.bar : 'transparent'}`, background: c.bg, borderRadius: 10, padding: '10px 14px', cursor: 'pointer' }}>
            <div style={{ fontSize: 12, color: c.fg, fontWeight: 600 }}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: c.bar, marginRight: 6 }} />{c.label}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: c.fg }}>{counts[c.k] || 0}</div>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="fbar">
          <select value={filters.departmentId} aria-label="Department" onChange={(e) => setFilters({ departmentId: e.target.value, employeeId: '' })}>
            <option value="">All departments</option>
            {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={filters.employeeId} aria-label="Employee" onChange={(e) => setFilters({ ...filters, employeeId: e.target.value })}>
            <option value="">All employees</option>
            {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <input placeholder="Search task / person…" value={q} aria-label="Search tasks" onChange={(e) => setQ(e.target.value)} />
          {only && <button className="btn btn-s" onClick={() => setOnly('')}>✕ {C[only].label}</button>}
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={load}>↻ Refresh</button>
        </div>
        {state.error && <div className="al al-r">{state.error}</div>}
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 330px)' }}>
          <table>
            <thead><tr><th style={{ width: 8 }}></th><th>Employee</th><th>Task</th><th>Type</th><th>Due</th><th>Status</th><th>Given by</th></tr></thead>
            <tbody>
              {state.loading && !state.data ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: 18 }}>Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>Nothing to show</td></tr>
                  : shown.map((i) => {
                    const c = C[i.colour];
                    return (
                      <tr key={`${i.taskId}-${i.dueDate}-${i.employeeId}`} style={{ background: c.bg }}>
                        <td style={{ background: c.bar, padding: 0 }} aria-label={c.label} />
                        <td style={{ fontWeight: 600 }}>{i.employeeName}<div style={{ fontSize: 10, color: 'var(--i3)', fontWeight: 400 }}>{i.department || ''}</div></td>
                        <td><div style={{ fontWeight: 600 }}>{i.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--i3)' }}>{i.howTo}</div>
                          {i.coveringForName && <span className="tag ty" style={{ fontSize: 9 }}>covering for {i.coveringForName}</span>}</td>
                        <td><TypeTag label={i.typeLabel} /><div style={{ fontSize: 10, color: 'var(--i3)' }}>{i.frequencyLabel}</div></td>
                        <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{when(i.dueAt)}</td>
                        <td style={{ fontSize: 11, fontWeight: 700, color: c.fg, whiteSpace: 'nowrap' }}>
                          {i.colour === 'green' ? (i.onTime ? '✓ On time' : `✓ ${ago(i.delayMin)} late`)
                            : i.colour === 'red' ? `${ago(i.lateByMin)} overdue` : i.colour === 'orange' ? 'Due soon' : 'Coming up'}
                        </td>
                        <td style={{ fontSize: 11 }}>{i.assignedBy || '-'}</td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
