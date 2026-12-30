import { useEffect, useState } from 'react';
import DateInput from './DateInput.jsx';

// HRMS task score — the widget on the employee's task page (and the manager's and Super
// Admin's lists) and the breakdown it opens. The client's rules:
//   Completion % = done ÷ due        On-time % = done on time ÷ due
//   Delayed %    = Completion − On time
//   The main score is the on-time %; completion sits beside it in under half the size.
//   green ≥ 90 · orange 75–89 · red < 75

export const BAND = {
  green: { fg: '#1e7e34', bg: '#e6f4ea', word: 'Green' },
  orange: { fg: '#b45309', bg: '#fff4e5', word: 'Orange' },
  red: { fg: '#c62828', bg: '#fdecea', word: 'Red' },
};
export const BAR_COMPLETION = '#3b7dd8';
export const BAR_ONTIME = '#f07c3e';

export const PERIODS = [
  { v: 'THIS_WEEK', l: 'This week' },
  { v: 'LAST_WEEK', l: 'Last week' },
  { v: 'THIS_MONTH', l: 'This month' },
  { v: 'LAST_MONTH', l: 'Last month' },
  { v: 'THIS_YEAR', l: 'This year' },
  { v: 'LAST_YEAR', l: 'Last year' },
  { v: 'CUSTOM', l: 'From – To…' },
];

export const bandOf = (pct) => (pct == null ? null : pct >= 90 ? 'green' : pct >= 75 ? 'orange' : 'red');
const pctText = (v) => (v == null ? '—' : `${Math.round(Number(v))}%`);

/** The big on-time number, the small completion beside it, and (if any) the 12-week score. */
export function ScoreBadge({ score, goal, onOpen, label = 'This week', size = 'lg' }) {
  const onTime = score ? score.onTimePct : null;
  const band = BAND[bandOf(onTime)] || null;
  const big = size === 'lg' ? 40 : 22;
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: 10, flexWrap: 'wrap' }}>
      <button type="button" onClick={onOpen} disabled={!onOpen} aria-label="Open the score breakdown"
        title={onOpen ? 'See how this score is made up' : undefined}
        style={{
          display: 'flex', alignItems: 'baseline', gap: 8, padding: size === 'lg' ? '10px 16px' : '4px 10px',
          borderRadius: 10, border: '1px solid ' + (band ? band.fg + '33' : 'var(--bd)'),
          background: band ? band.bg : '#f4f6f9', cursor: onOpen ? 'pointer' : 'default', textAlign: 'left',
        }}>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          {size === 'lg' && <span style={{ fontSize: 11, color: 'var(--i3)', fontWeight: 600 }}>{label} · on time</span>}
          {onTime == null
            ? <span style={{ fontSize: Math.floor(big * 0.45), fontWeight: 600, lineHeight: 1.6, color: 'var(--i3)', whiteSpace: 'nowrap' }}>nothing due</span>
            : <span style={{ fontSize: big, fontWeight: 800, lineHeight: 1.05, color: band ? band.fg : 'var(--i3)' }}>{pctText(onTime)}</span>}
        </span>
        {onTime != null && (
          <span style={{ fontSize: Math.floor(big * 0.42), color: 'var(--i2)', fontWeight: 600 }} title="Completion — done ÷ due">
            {pctText(score && score.completionPct)} <span style={{ fontWeight: 400, color: 'var(--i3)' }}>done</span>
          </span>
        )}
      </button>
      {goal && goal.cycleId ? (
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: size === 'lg' ? '10px 16px' : '4px 10px',
          borderRadius: 10, border: '1px solid #d9d2f5', background: '#f5f2ff' }} aria-label="12-week goal score">
          {size === 'lg' && <span style={{ fontSize: 11, color: '#5b4bb7', fontWeight: 600 }}>12-week goal · week {goal.currentWeek}</span>}
          <span style={{ fontSize: Math.floor(big * 0.7), fontWeight: 800, color: '#4a3aa8', lineHeight: 1.1 }}>
            {goal.overall == null ? '—' : `${Number(goal.overall)}%`}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function Tile({ title, value, sub, color }) {
  return (
    <div style={{ flex: '1 1 150px', background: '#f3f4f6', borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ fontSize: 12, color: 'var(--i2)' }}>{title}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.2 }}>{value}</div>
      <div style={{ fontSize: 11, color: color || 'var(--i3)' }}>{sub}</div>
    </div>
  );
}

function Bars({ rows }) {
  const H = 110;
  return (
    <div>
      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--i2)', margin: '4px 0 6px' }}>
        <span><i style={{ display: 'inline-block', width: 10, height: 10, background: BAR_COMPLETION, marginRight: 4 }} />Completion %</span>
        <span><i style={{ display: 'inline-block', width: 10, height: 10, background: BAR_ONTIME, marginRight: 4 }} />On-time %</span>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        {rows.map((r) => (
          <div key={r.type} style={{ flex: 1, minWidth: 0 }}>
            <div style={{ height: H + 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4, borderBottom: '1px solid var(--bd)' }}>
              {[[r.completionPct, BAR_COMPLETION, 'Completion'], [r.onTimePct, BAR_ONTIME, 'On time']].map(([v, c, n]) => (
                <div key={n} style={{ width: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: 10, color: 'var(--i2)' }}>{v == null ? '' : Math.round(v)}</span>
                  <div title={`${n}: ${pctText(v)}`} style={{ width: 22, height: v == null ? 0 : Math.max(2, (H * v) / 100), background: c, borderRadius: '3px 3px 0 0' }} />
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--i2)', marginTop: 4 }}>{r.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tiles + bars + table for one score (the shape GET /api/tasks/score returns). */
export function ScoreDetail({ score }) {
  if (!score) return null;
  const t = score.total || {};
  const band = BAND[bandOf(t.onTimePct)];
  const rows = [...(score.rows || []), t];
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <Tile title="On time (score)" value={pctText(t.onTimePct)} sub={band ? band.word : 'Nothing due yet'} color={band && band.fg} />
        <Tile title="Done late" value={pctText(t.latePct)} sub={`${t.late || 0} task${t.late === 1 ? '' : 's'}`} />
        <Tile title="Not done" value={pctText(t.notDonePct)} sub={`${t.missed || 0} task${t.missed === 1 ? '' : 's'}`} />
        <Tile title="Completion" value={pctText(t.completionPct)} sub={`${(t.onTime || 0) + (t.late || 0)} of ${t.due || 0}`} />
      </div>
      <Bars rows={rows} />
      <div className="tw" style={{ marginTop: 12 }}>
        <table>
          <thead><tr>
            <th>Type</th><th style={{ textAlign: 'right' }}>Due</th><th style={{ textAlign: 'right' }}>On time</th>
            <th style={{ textAlign: 'right' }}>Late</th><th style={{ textAlign: 'right' }}>Missed</th><th style={{ textAlign: 'right' }}>Score</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => {
              const b = BAND[bandOf(r.onTimePct)];
              const total = r.type === 'TOTAL';
              return (
                <tr key={r.type} style={total ? { fontWeight: 700, borderTop: '2px solid var(--bd)' } : undefined}>
                  <td>{r.label}</td>
                  <td style={{ textAlign: 'right' }}>{r.due}</td>
                  <td style={{ textAlign: 'right' }}>{r.onTime}</td>
                  <td style={{ textAlign: 'right' }}>{r.late}</td>
                  <td style={{ textAlign: 'right' }}>{r.missed}</td>
                  <td style={{ textAlign: 'right', color: b ? b.fg : 'var(--i3)', fontWeight: 700 }}>{pctText(r.onTimePct)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="pg-sub" style={{ marginBottom: 0 }}>
        Each day of a daily task is one task. Tasks the manager cancelled and days on approved leave are not counted.
        Delayed = completion − on time.
      </div>
    </div>
  );
}

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function mondayOf(iso) {
  const d = new Date(iso + 'T00:00:00');
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d;
}

/**
 * The breakdown pop-up: a period dropdown (this week … last year, or From–To) and
 * ◀ ▶ to step through earlier weeks. `load(params)` fetches a score.
 */
export function ScoreBreakdown({ title, load, onClose, initialPeriod = 'THIS_WEEK' }) {
  const [period, setPeriod] = useState(initialPeriod);
  const [range, setRange] = useState({ from: '', to: '' });
  const [state, setState] = useState({ loading: true, error: '', score: null });

  useEffect(() => {
    if (period === 'CUSTOM' && (!range.from || !range.to)) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    load(period === 'CUSTOM' ? { period, from: range.from, to: range.to } : { period })
      .then((score) => { if (live) setState({ loading: false, error: '', score }); },
        (e) => { if (live) setState({ loading: false, error: e && e.message ? e.message : String(e), score: null }); });
    return () => { live = false; };
  }, [period, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps

  /** ◀ / ▶ one week from what is on screen. */
  function stepWeek(dir) {
    const base = state.score && state.score.from ? mondayOf(state.score.from) : mondayOf(isoDay(new Date()));
    base.setDate(base.getDate() + 7 * dir);
    const end = new Date(base); end.setDate(end.getDate() + 6);
    setRange({ from: isoDay(base), to: isoDay(end) });
    setPeriod('CUSTOM');
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9600, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '32px 12px' }}
      onClick={onClose}>
      <div role="dialog" aria-label="Score breakdown" onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--wh)', borderRadius: 12, maxWidth: 780, width: '100%', padding: '18px 20px', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>{title || 'Score'}</div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={() => stepWeek(-1)} aria-label="Previous week" title="Previous week">◀</button>
          <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Score period">
            {PERIODS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
          </select>
          <button className="btn btn-s" onClick={() => stepWeek(1)} aria-label="Next week" title="Next week">▶</button>
          <button className="btn btn-s" onClick={onClose}>✕ Close</button>
        </div>
        {period === 'CUSTOM' && (
          <div className="fbar">
            <label style={{ fontSize: 12 }}>From <DateInput value={range.from} aria-label="Score from" onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
            <label style={{ fontSize: 12 }}>To <DateInput value={range.to} aria-label="Score to" onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
          </div>
        )}
        {state.score && <div className="pg-sub" style={{ marginTop: 0 }}>{fmtRange(state.score.from, state.score.to)}</div>}
        {state.error ? <div className="al al-r">{state.error}</div>
          : state.loading && !state.score ? <div className="pg-sub">Loading…</div>
            : <ScoreDetail score={state.score} />}
      </div>
    </div>
  );
}

function fmtRange(a, b) {
  const f = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  if (!a) return '';
  return a === '2000-01-01' ? `Till ${f(b)}` : `${f(a)} – ${f(b)}`;
}
