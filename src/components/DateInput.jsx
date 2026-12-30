import { useEffect, useRef, useState } from 'react';

/*
 * Client 30.12: "date format should be date, month and year". A browser's own date box
 * (<input type="date">) shows the order of the browser's language — month/day/year on an
 * English (US) Chrome — and a page cannot change that. This box always reads and takes
 * DD/MM/YYYY, with a 📅 button for the browser's calendar. It is a drop-in for
 * <input type="date">: the value and onChange stay ISO (YYYY-MM-DD), as the server keeps it.
 */

/** "2026-12-24" -> "24/12/2026"; anything else -> "". */
export function isoToDmy(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').slice(0, 10));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/**
 * What was typed -> ISO; "" for an empty box; null while it is not a whole, real date.
 * Takes 24/12/2026, 24-12-2026, 24.12.2026, 4/1/2026, 24122026 and the ISO 2026-12-24.
 */
export function dmyToIso(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  let r, d, m, y;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [, y, m, d] = r;
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) [, d, m, y] = r;
  else if ((r = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) [, d, m, y] = r;
  else return null;
  const yy = Number(y), mm = Number(m), dd = Number(d);
  if (yy < 1900 || yy > 2200) return null;
  const dt = new Date(Date.UTC(yy, mm - 1, dd));
  if (dt.getUTCFullYear() !== yy || dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd) return null;
  return `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export default function DateInput({ value, onChange, min, max, disabled, className, style, placeholder, block, ...rest }) {
  const iso = value || '';
  const [text, setText] = useState(isoToDmy(iso));
  const [bad, setBad] = useState(false);
  const picker = useRef(null);

  // Follow a value set from outside (a load, a reset, the calendar) — not the one being typed.
  useEffect(() => {
    setText((t) => (dmyToIso(t) === iso ? t : isoToDmy(iso)));
    setBad(false);
  }, [iso]);

  const send = (v) => { if (onChange) onChange({ target: { value: v }, currentTarget: { value: v } }); };

  function typed(e) {
    // digits and separators only; a slash typed right after one put in by itself counts once
    let t = e.target.value.replace(/[^\d/.-]/g, '').replace(/([/.-])[/.-]+/g, '$1').slice(0, 10);
    // 24 -> 24/ and 24/12 -> 24/12/ as the digits go in (not while deleting)
    if (t.length > text.length && (/^\d{2}$/.test(t) || /^\d{1,2}\/\d{2}$/.test(t))) t += '/';
    setText(t);
    const v = dmyToIso(t);
    if (v === null) return;
    setBad(false);
    if (v !== iso) send(v);
  }

  function left() {
    const v = dmyToIso(text);
    if (v === null) { setBad(true); return; }
    setText(isoToDmy(v));          // 4/1/2026 -> 04/01/2026
  }

  function openCalendar() {
    const p = picker.current;
    if (!p || disabled) return;
    try { if (p.showPicker) { p.showPicker(); return; } } catch { /* fall through */ }
    p.focus(); p.click();
  }

  return (
    <span className={'date-in' + (block ? ' date-in-block' : '')}>
      <input {...rest} type="text" inputMode="numeric" autoComplete="off" value={text} disabled={disabled}
        placeholder={placeholder || 'DD/MM/YYYY'} className={className}
        style={{ ...(style || {}), ...(bad ? { borderColor: 'var(--red)' } : {}) }}
        aria-invalid={bad || undefined} title={bad ? 'Type the date as DD/MM/YYYY' : rest.title}
        onChange={typed} onBlur={left} />
      <button type="button" className="date-in-btn" tabIndex={-1} disabled={disabled}
        aria-label="Open the calendar" title="Pick from the calendar" onClick={openCalendar}>📅</button>
      <input ref={picker} type="date" className="date-in-pick" tabIndex={-1} aria-hidden="true"
        value={iso} min={min} max={max} disabled={disabled}
        onChange={(e) => { setText(isoToDmy(e.target.value)); setBad(false); send(e.target.value); }} />
    </span>
  );
}
