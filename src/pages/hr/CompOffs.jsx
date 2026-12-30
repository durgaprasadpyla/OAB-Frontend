import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { hrApi } from '../../api.js';
import { fmtDate, today } from '../../lib/format.js';
import { err, num, ovlStyle, sheetStyle } from './ui.jsx';
import DateInput from '../../components/DateInput.jsx';

// Comp offs (client feedback, Dec 25): "Comp offs should be added by the HR in the employee
// details with the remarks. When we press on the comp offs, the number should give me the
// detailed remarks entered by the HR in a popup. This popup should be printable and it
// should have the employee name, reporting manager, the department name and the designation."
//
// A comp off is earned by working on a weekly off or a holiday (marked P on the attendance
// grid) and is taken later as a CO day — usually in the next week.

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const days = (v) => { const n = num(v); return Number.isInteger(n) ? String(n) : n.toFixed(1); };
const longDay = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const range = (a, b) => (a === b ? longDay(a) : `${longDay(a)} – ${longDay(b)}`);

const SHEET_CSS = `
.cos{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12px;text-align:left}
.cos table th,.cos table td{text-align:left;text-transform:none;letter-spacing:0;white-space:normal;height:auto;color:#111;font-size:12px}
.cos table td{background:#fff !important}
.cos h1{font-size:18px;margin:0 0 2px;letter-spacing:.02em}
.cos .sub{font-size:11px;color:#555;margin-bottom:12px}
.cos table{border-collapse:collapse;width:100%;margin-bottom:12px}
.cos .who td{padding:4px 8px;border:1px solid #ccc}
.cos .who th{padding:4px 8px;border:1px solid #ccc;background:#f4f4f1;text-align:left;width:22%;font-weight:600}
.cos .list th{background:#f4f4f1;border:1px solid #ccc;padding:5px 8px;text-align:left;font-size:11px}
.cos .list td{border:1px solid #ccc;padding:5px 8px;vertical-align:top}
.cos table .r{text-align:right}
.cos .h2{font-weight:700;font-size:13px;margin:6px 0 4px}
.cos .tot{font-weight:700}
.cos .none{color:#777;font-style:italic}
`;

/** The comp-off sheet as HTML — the popup and the printout are the same page. Every value escaped. */
export function compOffSheetHtml(d) {
  const e = d.employee || {};
  const given = d.given || [];
  const taken = d.taken || [];
  const g = given.length
    ? given.map((c) => `<tr><td>${esc(longDay(c.workedOn))}</td><td class="r">${esc(days(c.days))}</td><td>${esc(c.note || '-')}</td><td>${esc(fmtDate(c.creditDate))}</td><td>${esc(c.createdBy || '')}</td></tr>`).join('')
    : '<tr><td colspan="5" class="none">No comp off given yet</td></tr>';
  const t = taken.length
    ? taken.map((x) => `<tr><td>${esc(range(x.fromDate, x.toDate))}</td><td class="r">${esc(days(x.days))}</td><td>${esc(x.reason || '-')}</td></tr>`).join('')
    : '<tr><td colspan="3" class="none">None taken yet</td></tr>';
  return `<div class="cos">
  <h1>BLOOMFLEX PVT.LTD — Comp offs</h1>
  <div class="sub">Printed ${esc(fmtDate(today()))}</div>
  <table class="who">
    <tr><th>Employee name</th><td>${esc(e.fullName)}</td><th>Employee ID</th><td>${esc(e.empCode)}</td></tr>
    <tr><th>Department</th><td>${esc(e.department || '-')}</td><th>Designation</th><td>${esc(e.designation || '-')}</td></tr>
    <tr><th>Reporting manager</th><td>${esc(e.reportingManager || '-')}</td><th>Comp offs available</th><td class="tot">${esc(days(d.available))}</td></tr>
  </table>
  <div class="h2">Comp offs given — ${esc(days(d.credited))} day${num(d.credited) === 1 ? '' : 's'}</div>
  <table class="list"><thead><tr><th style="width:24%">Day worked</th><th class="r" style="width:8%">Days</th><th>Remarks</th><th style="width:12%">Added on</th><th style="width:12%">Added by</th></tr></thead><tbody>${g}</tbody></table>
  <div class="h2">Comp offs taken — ${esc(days(d.takenDays))} day${num(d.takenDays) === 1 ? '' : 's'}</div>
  <table class="list"><thead><tr><th style="width:36%">Taken on</th><th class="r" style="width:8%">Days</th><th>Reason</th></tr></thead><tbody>${t}</tbody></table>
</div>`;
}

export function printCompOffs(d) {
  const win = window.open('', '_blank', 'width=900,height=900');
  if (!win) return false;
  win.document.write(`<!DOCTYPE html><html><head><title>Comp offs — ${esc(d.employee && d.employee.fullName)}</title><style>${SHEET_CSS}
@page{size:A4 portrait;margin:12mm} body{margin:0;padding:12px;background:#fff}</style></head><body>${compOffSheetHtml(d)}</body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
  return true;
}

/** Dialogs open from inside table cells: draw them on the page body so the table's styles stay out. */
const onBody = (node) => (typeof document !== 'undefined' && document.body ? createPortal(node, document.body) : node);

/** The popup behind every comp-off number: each comp off with its remarks, each one taken; printable. */
export function CompOffSheet({ employeeId, onClose }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    hrApi.compOffs(employeeId).then((x) => { if (live) setD(x); }).catch((e) => { if (live) setError(err(e)); });
    return () => { live = false; };
  }, [employeeId]);
  return onBody(
    <div style={{ ...ovlStyle, zIndex: 9800 }} onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div style={{ ...sheetStyle, maxWidth: 820 }} role="dialog" aria-modal="true" aria-label="Comp offs" onClick={(e) => e.stopPropagation()}>
        <style>{SHEET_CSS}</style>
        <div className="fbar" style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Comp offs{d ? ` — ${d.employee.fullName}` : ''}</div>
          <span style={{ flex: 1 }} />
          {d && <button className="btn btn-s" onClick={() => { if (!printCompOffs(d)) setError('The browser blocked the print window — allow pop-ups for this site.'); }}>🖨 Print</button>}
          <button className="btn btn-s" onClick={onClose}>Close</button>
        </div>
        {error && <div className="al al-r">{error}</div>}
        {!d && !error ? <div style={{ padding: 20, textAlign: 'center', color: 'var(--i3)' }}>Loading…</div>
          : d && <div dangerouslySetInnerHTML={{ __html: compOffSheetHtml(d) }} />}
      </div>
    </div>
  );
}

/** A comp-off number that opens the sheet: "2" → click → the remarks. */
export function CompOffCount({ employeeId, value, label }) {
  const [open, setOpen] = useState(false);
  const n = num(value);
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} title="See the comp offs with HR's remarks"
        aria-label={label || `Comp offs ${days(n)} — see the remarks`}
        style={{ fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 700, border: 'none', background: 'none', padding: '0 2px', cursor: 'pointer', color: n <= 0 ? 'var(--i2)' : 'var(--g)', textDecoration: 'underline dotted', textUnderlineOffset: 3 }}>
        {days(n)}
      </button>
      {open && <CompOffSheet employeeId={employeeId} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Give one comp off: the day worked, the days and HR's remarks (required). */
export function GiveCompOff({ employee, workedOn = '', onDone, onClose }) {
  const [f, setF] = useState({ workedOn, days: '1', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (!f.workedOn) { setError('Give the day worked.'); return; }
    if (!(num(f.days) > 0)) { setError('Days must be more than 0.'); return; }
    if (!f.note.trim()) { setError('Give the remarks — what the day\'s work was.'); return; }
    setBusy(true); setError('');
    try {
      const fresh = await hrApi.addLeaveCredit({ employeeId: employee.id, code: 'CO', days: Number(f.days), workedOn: f.workedOn, note: f.note.trim() });
      if (onDone) onDone(fresh);
    } catch (e) { setError(err(e)); } finally { setBusy(false); }
  }
  return onBody(
    <div style={{ ...ovlStyle, zIndex: 9800 }} onClick={(e) => { e.stopPropagation(); if (!busy) onClose(); }}>
      <div style={{ ...sheetStyle, maxWidth: 480 }} role="dialog" aria-modal="true" aria-label="Give a comp off" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Give a comp off — {employee.fullName}</div>
        <div className="pg-sub" style={{ marginTop: 0 }}>For working on a weekly off or a holiday. It is taken later as a CO day on the attendance grid or Leave details.</div>
        {error && <div className="al al-r">{error}</div>}
        <div className="g2">
          <div className="fg"><label htmlFor="gco-worked">Day worked *</label><DateInput id="gco-worked" value={f.workedOn} max={today()} onChange={(e) => setF({ ...f, workedOn: e.target.value })} /></div>
          <div className="fg"><label htmlFor="gco-days">Days *</label><input id="gco-days" type="number" min="0.5" step="0.5" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></div>
        </div>
        <div className="fg"><label htmlFor="gco-note">Remarks *</label>
          <textarea id="gco-note" rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Came in on Sunday for an urgent dispatch" style={{ width: '100%', resize: 'vertical' }} />
        </div>
        <div className="fbar" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
          <button className="btn btn-s" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-g" onClick={save} disabled={busy}>{busy ? 'Saving…' : '＋ Give comp off'}</button>
        </div>
      </div>
    </div>
  );
}

/** Employee details → Comp offs: what was given (with the remarks), taken and is left; give one; remove one. */
export function CompOffSection({ emp, onChanged }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [giving, setGiving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    hrApi.compOffs(emp.id).then(setD).catch((e) => setError(err(e)));
  }, [emp.id]);
  useEffect(() => { load(); }, [load]);
  async function remove(c) {
    if (!window.confirm(`Remove the comp off for ${longDay(c.workedOn)}?`)) return;
    try { await hrApi.deleteLeaveCredit(c.id); setMsg('Comp off removed.'); load(); if (onChanged) onChanged(); } catch (e) { setError(err(e)); }
  }
  const given = (d && d.given) || [];
  return (
    <div>
      <div className="ctitle" style={{ fontSize: 11, margin: '10px 0 4px' }}>Comp offs</div>
      {error && <div className="al al-r">{error}</div>}
      {msg && <div className="al al-g">{msg}</div>}
      <div className="fbar" style={{ gap: 16, marginBottom: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, color: 'var(--i2)' }}>Given <b>{d ? days(d.credited) : '…'}</b></span>
        <span style={{ fontSize: 12, color: 'var(--i2)' }}>Taken <b>{d ? days(d.takenDays) : '…'}</b></span>
        <span style={{ fontSize: 12, color: 'var(--i2)' }}>Available{' '}
          {d ? <button type="button" onClick={() => setSheet(true)} aria-label={`Comp offs available ${days(d.available)} — see the remarks`}
            style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontWeight: 800, fontSize: 13, color: 'var(--g)', textDecoration: 'underline dotted' }}>{days(d.available)}</button> : '…'}
        </span>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={() => setSheet(true)} disabled={!d}>📄 Remarks / print</button>
        <button className="btn btn-g" onClick={() => setGiving(true)}>＋ Give a comp off</button>
      </div>
      {given.length > 0 && (
        <div className="tw" style={{ maxHeight: 200, marginBottom: 8 }}>
          <table style={{ fontSize: 12 }}>
            <thead><tr><th>Day worked</th><th style={{ textAlign: 'right' }}>Days</th><th>Remarks</th><th>Added on</th><th>By</th><th /></tr></thead>
            <tbody>
              {given.map((c) => (
                <tr key={c.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{longDay(c.workedOn)}</td>
                  <td style={{ textAlign: 'right' }}>{days(c.days)}</td>
                  <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{c.note || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(c.creditDate)}</td>
                  <td style={{ color: 'var(--i3)' }}>{c.createdBy}</td>
                  <td><button className="btn btn-s" style={{ height: 24, padding: '0 8px' }} onClick={() => remove(c)} aria-label={`Remove comp off ${c.workedOn}`}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {giving && <GiveCompOff employee={emp} onClose={() => setGiving(false)}
        onDone={() => { setGiving(false); setMsg('✅ Comp off given.'); load(); if (onChanged) onChanged(); }} />}
      {sheet && <CompOffSheet employeeId={emp.id} onClose={() => setSheet(false)} />}
    </div>
  );
}
