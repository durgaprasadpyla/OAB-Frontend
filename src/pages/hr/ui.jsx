import { useCallback, useEffect, useState } from 'react';
import DateInput from '../../components/DateInput.jsx';

// Small building blocks shared by the HR workspace (HR.jsx) and its HRMS tabs
// (leave, tasks, the exit checklist, the employee form's extra sections).

export const err = (e) => (e && e.message ? e.message : String(e));

export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Shared async-load helper: returns {data, loading, error, reload}. */
export function useHr(fn, deps, initial) {
  const [state, setState] = useState({ data: initial, loading: true, error: '' });
  const run = useCallback(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    fn().then(
      (d) => { if (live) setState({ data: d, loading: false, error: '' }); },
      (e) => { if (live) setState({ data: initial, loading: false, error: err(e) }); },
    );
    return () => { live = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { ...state, reload: run };
}

/** A 403 from the HR API means "your role may not see this", not an outage. */
export function Problem({ error }) {
  if (!error) return null;
  const forbidden = /403|forbidden/i.test(error);
  return (
    <div className={'al al-' + (forbidden ? 'y' : 'r')}>
      {forbidden ? 'You do not have permission to view HR data.' : 'Could not load: ' + error}
    </div>
  );
}

export function Field({ label, v, on, type = 'text', disabled, placeholder, ariaLabel }) {
  return (
    <div className="fg">
      <label>{label}</label>
      {type === 'date'
        ? <DateInput value={v ?? ''} disabled={disabled} placeholder={placeholder}
            aria-label={ariaLabel || label.replace(' *', '')} onChange={(e) => on(e.target.value)} />
        : <input type={type} value={v ?? ''} disabled={disabled} placeholder={placeholder}
            aria-label={ariaLabel || label.replace(' *', '')} onChange={(e) => on(e.target.value)} />}
    </div>
  );
}

export function Select({ label, v, on, opts, disabled, hint }) {
  const norm = opts.map((o) => (typeof o === 'string' ? { v: o, l: o } : o));
  return (
    <div className="fg">
      <label>{label}</label>
      <select value={v ?? ''} aria-label={label.replace(' *', '')} disabled={disabled} onChange={(e) => on(e.target.value)}>
        <option value="">—</option>
        {norm.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
      {hint ? <div className="pg-sub" style={{ margin: '2px 0 0' }}>{hint}</div> : null}
    </div>
  );
}

export const nn = (v) => (v == null || v === '' ? '-' : v);

// Modal chrome for the salary-history pop-up — mirrors the app's other overlays.
export const ovlStyle = { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9600, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '32px 12px' };
export const sheetStyle = { background: 'var(--wh)', borderRadius: 12, maxWidth: 820, width: '100%', padding: '20px 22px', boxShadow: '0 20px 60px rgba(0,0,0,.3)', margin: 'auto' };


/** "3 years 4 months" between two ISO dates. */
export function experienceText(fromIso, toIso) {
  if (!fromIso) return '-';
  const a = new Date(String(fromIso).slice(0, 10) + 'T00:00:00');
  const b = toIso ? new Date(String(toIso).slice(0, 10) + 'T00:00:00') : new Date();
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return '-';
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months -= 1;
  const y = Math.floor(months / 12), m = months % 12;
  return `${y} year${y === 1 ? '' : 's'} ${m} month${m === 1 ? '' : 's'}`;
}
