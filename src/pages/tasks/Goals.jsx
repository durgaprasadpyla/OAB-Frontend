import { useCallback, useEffect, useMemo, useState } from 'react';
import { tasksApi } from '../../api.js';

// HRMS — the 12-week goal tab (only for an employee the Super Admin made eligible).
//
//   • Goals 1 … n, each Professional or Personal; tactics under each goal with when they
//     are due (a given week, every week, daily, monthly) and whether it is a LAG (a win)
//     or a lead (the effort that brings the win).
//   • Goals and tactics are frozen for the week: they open for editing on Mondays (and
//     before the 12-week year starts).
//   • "Score this week" opens only on Saturday: a yes / no for every tactic due this
//     week → the week's score. A one-week tactic not done carries forward until it is.
//   • The overall score is the average of the weeks; several goals are averaged.
//   • Personal goals and their score are seen only here — never by the Super Admin.

const err = (e) => (e && e.message ? e.message : String(e));
const fmt = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const pct = (v) => (v == null ? '—' : `${Number(v)}%`);
const PURPLE = '#4a3aa8';

const DUE_KINDS = [
  { v: 'WEEK', l: 'In a given week' },
  { v: 'EVERY_WEEK', l: 'Every week' },
  { v: 'DAILY', l: 'Daily' },
  { v: 'MONTHLY', l: 'Monthly (weeks 4, 8, 12)' },
];

function TacticAdder({ goalId, onSaved, onError }) {
  const [t, setT] = useState({ title: '', dueKind: 'EVERY_WEEK', dueWeek: '1', lag: false });
  const [busy, setBusy] = useState(false);
  async function add() {
    if (!t.title.trim()) { onError('Write the tactic.'); return; }
    setBusy(true);
    try {
      const page = await tasksApi.addTactic(goalId, { title: t.title.trim(), dueKind: t.dueKind, dueWeek: t.dueKind === 'WEEK' ? Number(t.dueWeek) : null, lag: t.lag });
      setT({ title: '', dueKind: t.dueKind, dueWeek: t.dueWeek, lag: false });
      onSaved(page);
    } catch (e) { onError(err(e)); } finally { setBusy(false); }
  }
  return (
    <div className="fbar" style={{ marginTop: 8, marginBottom: 0 }}>
      <input style={{ flex: '2 1 220px' }} placeholder="New tactic — e.g. Call 10 prospects" value={t.title} aria-label="New tactic" onChange={(e) => setT({ ...t, title: e.target.value })} />
      <select value={t.dueKind} aria-label="Tactic due" onChange={(e) => setT({ ...t, dueKind: e.target.value })}>
        {DUE_KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
      </select>
      {t.dueKind === 'WEEK' && (
        <select value={t.dueWeek} aria-label="Tactic week" onChange={(e) => setT({ ...t, dueWeek: e.target.value })}>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Week {i + 1}</option>)}
        </select>
      )}
      <label className="cb" title="A lag is the win itself; leads are the efforts that bring it"><input type="checkbox" checked={t.lag} onChange={(e) => setT({ ...t, lag: e.target.checked })} /><span>Lag (a win)</span></label>
      <button className="btn btn-s" onClick={add} disabled={busy}>＋ Add tactic</button>
    </div>
  );
}

function GoalCard({ g, cycle, onPage, onError }) {
  const editable = cycle.editable;
  async function call(p) { try { onPage(await p); } catch (e) { onError(err(e)); } }
  function rename() {
    const v = window.prompt('Goal', g.title);
    if (v && v.trim() && v.trim() !== g.title) call(tasksApi.updateGoal(g.id, { title: v.trim() }));
  }
  function renameTactic(t) {
    const v = window.prompt('Tactic', t.title);
    if (v && v.trim() && v.trim() !== t.title) call(tasksApi.updateTactic(t.id, { title: v.trim() }));
  }
  const personal = g.type === 'PERSONAL';
  return (
    <div className="card" style={{ borderLeft: `4px solid ${personal ? '#9aa5b5' : PURPLE}` }}>
      <div className="fbar" style={{ marginBottom: 6 }}>
        <span className="tag" style={{ background: personal ? '#eef1f5' : '#efeafe', color: personal ? '#4b5563' : PURPLE }}>Goal {g.seq} · {personal ? 'Personal' : 'Professional'}</span>
        <span style={{ fontWeight: 700, fontSize: 15 }}>{g.title}</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: 'var(--i2)' }}>Score so far <b style={{ color: PURPLE }}>{pct(g.overall)}</b></span>
        {editable && <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={rename}>✎ Edit</button>}
        {editable && <button className="btn btn-s" style={{ height: 24, fontSize: 11, color: 'var(--red)' }} aria-label={`Remove goal ${g.title}`}
          onClick={() => { if (window.confirm(`Remove the goal "${g.title}" and its tactics?`)) call(tasksApi.removeGoal(g.id)); }}>✕</button>}
      </div>
      <div className="tw">
        <table>
          <thead><tr><th>Tactic</th><th>Due</th><th>Lead / Lag</th><th>This week</th><th>Done in weeks</th>{editable && <th></th>}</tr></thead>
          <tbody>
            {(g.tactics || []).length === 0 ? <tr><td colSpan={editable ? 6 : 5} style={{ color: 'var(--i3)', textAlign: 'center', padding: 10 }}>No tactics yet{editable ? ' — add the first one below' : ''}</td></tr>
              : g.tactics.map((t) => (
                <tr key={t.id}>
                  <td style={{ fontWeight: 600 }}>{t.title}</td>
                  <td style={{ fontSize: 11 }}>{t.dueLabel}</td>
                  <td>{t.lag ? <span className="tag" style={{ background: '#e6f4ea', color: '#1e7e34' }}>LAG · win</span> : <span className="tag tgr">Lead</span>}</td>
                  <td style={{ fontSize: 11 }}>{t.dueThisWeek ? <b>Due</b> : <span style={{ color: 'var(--i3)' }}>—</span>}</td>
                  <td style={{ fontSize: 11 }}>{(t.doneWeeks || []).length ? t.doneWeeks.map((w) => `W${w}`).join(', ') : '—'}</td>
                  {editable && (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn btn-s" style={{ height: 22, fontSize: 10, padding: '0 6px' }} onClick={() => renameTactic(t)}>✎</button>
                      <button className="btn btn-s" style={{ height: 22, fontSize: 10, padding: '0 6px', marginLeft: 4, color: 'var(--red)' }} aria-label={`Remove tactic ${t.title}`}
                        onClick={() => { if (window.confirm(`Remove the tactic "${t.title}"?`)) call(tasksApi.removeTactic(t.id)); }}>✕</button>
                    </td>
                  )}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {editable && <TacticAdder goalId={g.id} onSaved={onPage} onError={onError} />}
      {cycle.canMarkComplete && (
        <div className="fbar" style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }} role="radiogroup" aria-label={`Is ${g.title} complete`}>
          <b>Goal complete?</b>
          <label className="cb"><input type="radio" name={`done-${g.id}`} checked={g.completed === true} onChange={() => call(tasksApi.completeGoal(g.id, true))} /><span>Yes</span></label>
          <label className="cb"><input type="radio" name={`done-${g.id}`} checked={g.completed === false} onChange={() => call(tasksApi.completeGoal(g.id, false))} /><span>No</span></label>
        </div>
      )}
    </div>
  );
}

/** The Saturday card: yes / no per tactic → "3 of 4 = 75%". */
function WeekCard({ onClose, onSaved }) {
  const [card, setCard] = useState(null);
  const [ans, setAns] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    tasksApi.weekCard().then((c) => {
      setCard(c);
      const a = {};
      (c.tactics || []).forEach((t) => { if (t.done != null) a[t.id] = t.done; });
      setAns(a);
    }, (e) => setMsg(err(e)));
  }, []);
  const rows = (card && card.tactics) || [];
  const answered = rows.filter((t) => ans[t.id] != null).length;
  const yes = rows.filter((t) => ans[t.id] === true).length;
  async function save() {
    if (answered < rows.length) { setMsg('Answer yes or no for every tactic.'); return; }
    setBusy(true);
    try {
      const page = await tasksApi.scoreWeek(rows.map((t) => ({ tacticId: t.id, done: ans[t.id] })));
      onSaved(page);
    } catch (e) { setMsg(err(e)); } finally { setBusy(false); }
  }
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9600, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '32px 12px' }} onClick={onClose}>
      <div role="dialog" aria-label="Score this week" onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--wh)', borderRadius: 12, maxWidth: 680, width: '100%', padding: '18px 20px', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
        <div className="ctitle">Score week {card ? card.week : ''}{card && card.cycle && card.cycle.currentWeekFrom ? ` · ${fmt(card.cycle.currentWeekFrom)} – ${fmt(card.cycle.currentWeekTo)}` : ''}</div>
        {msg && <div className="al al-r">{msg}</div>}
        {!card ? <div className="pg-sub">Loading…</div> : rows.length === 0 ? <div className="pg-sub">No tactic is due this week.</div> : (
          <table>
            <thead><tr><th>Goal and tactic</th><th style={{ width: 150 }}>Done?</th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td><b>{t.goalTitle}:</b> {t.title} {t.lag ? <span className="tag" style={{ background: '#e6f4ea', color: '#1e7e34', fontSize: 9 }}>LAG</span> : null}
                    {t.goalType === 'PERSONAL' ? <span className="tag tgr" style={{ fontSize: 9, marginLeft: 4 }}>personal</span> : null}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 12 }} role="radiogroup" aria-label={`Done: ${t.title}`}>
                      <label className="cb"><input type="radio" name={`wk-${t.id}`} checked={ans[t.id] === true} onChange={() => setAns({ ...ans, [t.id]: true })} /><span>✅ Yes</span></label>
                      <label className="cb"><input type="radio" name={`wk-${t.id}`} checked={ans[t.id] === false} onChange={() => setAns({ ...ans, [t.id]: false })} /><span>❌ No</span></label>
                    </div>
                  </td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, borderTop: '2px solid var(--bd)' }}>
                <td>Week score</td>
                <td>{answered ? `${yes} of ${rows.length} = ${Math.round((yes * 100) / rows.length)}%` : '—'}</td>
              </tr>
            </tbody>
          </table>
        )}
        <div className="pg-sub">Professional and personal goals are scored apart; with several goals the week is their average.</div>
        <div className="fbar" style={{ marginBottom: 0 }}>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={onClose}>Close</button>
          <button className="btn btn-g" onClick={save} disabled={busy || !rows.length}>{busy ? 'Saving…' : '💾 Save week score'}</button>
        </div>
      </div>
    </div>
  );
}

function WeekStrip({ title, score, current, muted }) {
  const byWeek = useMemo(() => {
    const m = {};
    ((score && score.weeks) || []).forEach((w) => { m[w.week] = w.score; });
    return m;
  }, [score]);
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 11, color: 'var(--i3)', marginBottom: 3 }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0,1fr))', gap: 4 }}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => {
          const v = byWeek[w];
          return (
            <div key={w} title={`Week ${w}: ${pct(v)}`} style={{
              textAlign: 'center', borderRadius: 6, padding: '4px 0', fontSize: muted ? 10 : 11,
              background: v == null ? '#f3f4f6' : muted ? '#eef1f5' : '#efeafe',
              color: v == null ? 'var(--i3)' : muted ? '#4b5563' : PURPLE,
              outline: w === current ? `2px solid ${PURPLE}` : 'none', fontWeight: w === current ? 700 : 500,
            }}>
              <div style={{ fontSize: 9, opacity: 0.8 }}>W{w}</div>{v == null ? '·' : Math.round(Number(v))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Goals({ onChange }) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState(null);
  const [draft, setDraft] = useState({ title: '', type: 'PROFESSIONAL' });
  const [scoring, setScoring] = useState(false);
  const load = useCallback(() => { tasksApi.goals().then(setPage, (e) => setError(err(e))); }, []);
  useEffect(load, [load]);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 3500); };
  const onPage = (p) => { setPage(p); if (onChange) onChange(); };

  async function addGoal() {
    if (!draft.title.trim()) { flash('r', 'Write the goal.'); return; }
    try { onPage(await tasksApi.addGoal({ title: draft.title.trim(), type: draft.type })); setDraft({ title: '', type: draft.type }); flash('g', '✅ Goal added — now add its tactics.'); }
    catch (e) { flash('r', err(e)); }
  }

  if (error) return <div className="al al-r">{error}</div>;
  if (!page) return <div className="pg-sub">Loading…</div>;
  const c = page.cycle;
  if (!c) return <div className="card">Your 12-week year has no start date yet — the Super Admin sets it.</div>;
  const prof = page.professional || {};
  const pers = page.personal || {};
  const goals = page.goals || [];
  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="card" style={{ background: 'linear-gradient(135deg,#f7f5ff,#fff)' }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="ctitle" style={{ margin: 0 }}>My 12-week year</div>
            <div style={{ fontSize: 12, color: 'var(--i2)' }}>{fmt(c.weekOneMonday)} – {fmt(c.endDate)}
              {c.currentWeek >= 1 && c.currentWeek <= 12 ? <> · <b>Week {c.currentWeek} of 12</b></> : c.currentWeek < 1 ? ' · starts soon' : ' · finished'}</div>
            <div style={{ fontSize: 11, marginTop: 4, color: c.editable ? '#1e7e34' : 'var(--i3)' }}>
              {c.editable ? '✎ Goals and tactics can be changed today.' : `🔒 ${c.editBlock}`}
            </div>
          </div>
          <div style={{ textAlign: 'center' }} aria-label="Professional 12-week score">
            <div style={{ fontSize: 11, color: PURPLE, fontWeight: 700 }}>Professional</div>
            <div style={{ fontSize: 34, fontWeight: 800, color: PURPLE, lineHeight: 1.1 }}>{pct(prof.overall)}</div>
            <div style={{ fontSize: 11, color: 'var(--i3)' }}>this week {pct(prof.currentWeekScore)}</div>
          </div>
          <div style={{ textAlign: 'center' }} aria-label="Personal 12-week score">
            <div style={{ fontSize: 10, color: '#4b5563' }}>Personal · only you see this</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#4b5563' }}>{pct(pers.overall)}</div>
          </div>
          <div>
            <button className="btn btn-g" disabled={!c.scoringOpen} onClick={() => setScoring(true)} title={c.scoringOpen ? '' : c.scoreBlock}>📝 Score for this week</button>
            {!c.scoringOpen && <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 3, maxWidth: 170 }}>{c.scoreBlock}</div>}
          </div>
        </div>
        <WeekStrip title="Professional — score by week" score={prof} current={c.currentWeek} />
        <WeekStrip title="Personal — score by week" score={pers} current={c.currentWeek} muted />
      </div>

      {goals.map((g) => <GoalCard key={g.id} g={g} cycle={c} onPage={onPage} onError={(t) => flash('r', t)} />)}

      {c.editable && (
        <div className="card">
          <div className="ctitle">Add a goal</div>
          <div className="fbar" style={{ marginBottom: 0 }}>
            <input style={{ flex: '2 1 260px' }} placeholder="e.g. Win 3 new export customers" value={draft.title} aria-label="New goal" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <label className="cb"><input type="radio" name="goal-type" checked={draft.type === 'PROFESSIONAL'} onChange={() => setDraft({ ...draft, type: 'PROFESSIONAL' })} /><span>Professional</span></label>
            <label className="cb"><input type="radio" name="goal-type" checked={draft.type === 'PERSONAL'} onChange={() => setDraft({ ...draft, type: 'PERSONAL' })} /><span>Personal</span></label>
            <button className="btn btn-g" onClick={addGoal}>＋ Add goal</button>
          </div>
        </div>
      )}
      {!goals.length && !c.editable && <div className="card" style={{ color: 'var(--i3)' }}>No goals yet. Goals are added on a Monday.</div>}

      {(page.history || []).length > 0 && (
        <div className="card">
          <div className="ctitle">Completed 12-week years</div>
          <table>
            <thead><tr><th>Period</th><th>Goals</th><th style={{ textAlign: 'right' }}>Professional</th><th style={{ textAlign: 'right' }}>Personal</th></tr></thead>
            <tbody>
              {page.history.map((h) => (
                <tr key={h.id}>
                  <td style={{ fontSize: 11 }}>{fmt(h.startDate)} – {fmt(h.endDate)}</td>
                  <td style={{ fontSize: 11 }}>{(h.goals || []).map((g) => `${g.title}${g.completed ? ' ✓' : ''}`).join(' · ') || '—'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: PURPLE }}>{pct(h.professional)}</td>
                  <td style={{ textAlign: 'right' }}>{pct(h.personal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {scoring && <WeekCard onClose={() => setScoring(false)} onSaved={(p) => { setScoring(false); onPage(p); flash('g', '✅ Week scored.'); }} />}
    </>
  );
}
