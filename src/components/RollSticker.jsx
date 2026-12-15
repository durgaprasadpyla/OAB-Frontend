import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { code128Bars, isCode128B } from '../lib/barcode.js';
import { rollStickerApi } from '../lib/rollStickerApi.js';
import { COMPANY_LOGO } from '../lib/companyLogo.js';

// BloomFlex V2 roll stickers.
//
// One sticker per physical roll / can: who made it (BLOOMFLEX), its internal code as a
// badge, a Code 128 barcode and in plain text, the item identity from the Item Master,
// supplier + batch, rack, expiry and the CURRENT quantity — a sticker is reprinted
// after a return with what is left on the roll, never with what was received.
//
// Printing: the stickers are copied into a print-only container on <body>; while the
// browser prints, every other child of <body> is hidden, so only the stickers come out
// (several per page; a sticker is never split across a page break).

// 15.12: the client's "New Sticker Format - STOCK" — a bordered grid: logo + internal
// code, item code, then the description block (film / paper / inks: description,
// micron and sub-group; everything else: description only), quantity + location,
// supplier + batch, GRN + inward date, and the four status boxes with the roll's own
// status ticked.
const STICKER_CSS = `
.bf-sticker{width:100mm;max-width:100%;background:#fff;color:#111;font-size:10px;line-height:1.25;box-sizing:border-box}
.bf-stk{width:100%;border-collapse:collapse;table-layout:fixed;border:1.5px solid #111}
.bf-stk td{border:1px solid #111;padding:3px 5px;vertical-align:middle;overflow-wrap:anywhere}
.bf-stk .k{font-weight:800;font-size:9px;letter-spacing:.02em;text-transform:uppercase}
.bf-stk .v{font-weight:600;font-size:10.5px}
.bf-stk .hdr{font-weight:800;font-size:9px;text-transform:uppercase;text-align:center;background:#f1f3f5}
.bf-stk .c{text-align:center}
.bf-stk .logo{text-align:center;padding:4px}
.bf-stk .logo img{max-width:100%;max-height:13mm;display:block;margin:0 auto}
.bf-stk .ic-k{font-weight:800;font-size:11px;text-align:center;text-transform:uppercase}
.bf-stk .ic-v{text-align:center;padding:3px 4px}
.bf-sticker-code{font-family:monospace;font-weight:800;font-size:15px;letter-spacing:1px}
.bf-stk .ic-v svg{display:block;width:100%;height:26px;margin-top:2px}
.bf-stk .st{text-align:center;font-weight:800;font-size:9px;text-transform:uppercase;padding:5px 2px}
.bf-stk .st .box{display:inline-block;width:10px;height:10px;border:1.3px solid #111;margin-right:3px;vertical-align:-1px;text-align:center;line-height:9px;font-size:10px}
.bf-stk .st.on{background:#e9ecef}
.bf-sticker-grid{display:flex;flex-wrap:wrap;gap:12px}
.bf-sticker-print{display:none}
@media print{
  body.bf-printing-stickers>*:not(.bf-sticker-print){display:none!important}
  body.bf-printing-stickers .bf-sticker-print{display:block;position:static}
  /* the Operations print sheet hides "body *" — the stickers must stay visible */
  body.bf-printing-stickers .bf-sticker-print,body.bf-printing-stickers .bf-sticker-print *{visibility:visible!important}
  body.bf-printing-stickers{background:#fff}
  .bf-sticker-print .bf-sticker-grid{gap:5mm}
  .bf-sticker-print .bf-sticker{break-inside:avoid;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;

export function StickerStyles() {
  return <style>{STICKER_CSS}</style>;
}

const fmtQty = (v) => (v == null || v === '' || !Number.isFinite(Number(v))
  ? '—' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 }));
const fmtDay = (v) => {
  const s = String(v || '').slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (s || '—');
};
const dash = (v) => (v == null || String(v).trim() === '' ? '—' : v);

/** Film, paper and inks carry description + micron + sub-group; every other item, description only. */
export function stickerHasMicron(u) {
  // the material type decides; the sub-group only when no material type is recorded
  const t = String((u && (u.materialType || u.subGroup)) || '').toLowerCase();
  return /film|paper|ink/.test(t);
}

/** A Code 128 (set B) barcode as inline SVG; a plain message when the text cannot be encoded. */
export function Barcode({ value, height = 46 }) {
  if (!isCode128B(value)) {
    return <div style={{ color: 'var(--red)', fontSize: 11 }}>No barcode — the code must be printable ASCII.</div>;
  }
  const { bars, width } = code128Bars(value);
  return (
    <svg role="img" aria-label={`Code 128 barcode ${value}`} viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" data-modules={width}>
      <rect width={width} height={height} fill="#fff" />
      <g fill="#000">{bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={height} />)}</g>
    </svg>
  );
}

const STICKER_STATUSES = [['MOVING', 'Moving'], ['NON_MOVING', 'Non moving'], ['QC_HOLD', 'QC hold'], ['REJECTED', 'Rejected']];

/** The label of one roll. `unit` is a roll as GET /api/stores/units/by-code returns it. */
export function RollSticker({ unit, preview = false }) {
  const u = unit || {};
  const code = u.internalCode || '';
  const batch = u.batchCode || u.supplierCode || '';
  const status = String(u.status || 'MOVING').toUpperCase();
  return (
    <div className="bf-sticker" data-testid={preview ? 'roll-sticker-preview' : 'roll-sticker'} aria-label={preview ? 'Sticker preview' : `Sticker ${code}`}>
      <table className="bf-stk">
        <colgroup><col style={{ width: '27%' }} /><col style={{ width: '25%' }} /><col style={{ width: '20%' }} /><col style={{ width: '28%' }} /></colgroup>
        <tbody>
          <tr>
            <td className="logo"><img src={COMPANY_LOGO} alt="BLOOMFLEX" /></td>
            <td className="ic-k">Internal code</td>
            <td className="ic-v" colSpan={2}>
              <div className="bf-sticker-code">{code || '—'}</div>
              {code ? <Barcode value={code} /> : null}
            </td>
          </tr>
          <tr><td className="k">Item code</td><td className="v" colSpan={3} style={{ fontSize: 13, fontWeight: 800 }}>{dash(u.itemCode)}</td></tr>
          {stickerHasMicron(u) ? (
            <>
              <tr><td className="hdr" colSpan={2}>Description</td><td className="hdr">Micron</td><td className="hdr">Sub-group</td></tr>
              <tr><td className="v" colSpan={2}>{dash(u.itemName)}</td><td className="v c">{dash(u.microns)}</td><td className="v c">{dash(u.subGroup)}</td></tr>
            </>
          ) : (
            <tr><td className="k">Description</td><td className="v" colSpan={3}>{dash(u.itemName)}</td></tr>
          )}
          <tr><td className="k">Quantity</td><td className="v">{`${fmtQty(u.qtyRemaining)} ${u.uom || ''}`.trim()}</td><td className="k">Location</td><td className="v">{dash(u.location)}</td></tr>
          <tr><td className="k">Supplier name</td><td className="v">{dash(u.supplier)}</td><td className="k">Batch code</td><td className="v">{dash(batch)}</td></tr>
          <tr><td className="k">GRN no</td><td className="v">{dash(u.grnNo)}</td><td className="k">Inward date</td><td className="v">{u.receivedAt ? fmtDay(u.receivedAt) : '—'}</td></tr>
          <tr>
            {STICKER_STATUSES.map(([v, label]) => (
              <td key={v} className={'st' + (status === v ? ' on' : '')} aria-label={`${label}${status === v ? ' (this roll)' : ''}`}>
                <span className="box">{status === v ? '✓' : ''}</span>{label}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * Print the given rolls' stickers — and nothing else on the page. The page size is set
 * for the stickers while they print (the Operations sheet otherwise forces A4 landscape)
 * and put back afterwards.
 */
export function printStickers() {
  const body = document.body;
  body.classList.add('bf-printing-stickers');
  const page = document.createElement('style');
  page.setAttribute('data-bf-sticker-page', '');
  page.textContent = '@page{size:auto;margin:6mm}';
  document.head.appendChild(page);
  const done = () => {
    body.classList.remove('bf-printing-stickers');
    if (page.parentNode) page.parentNode.removeChild(page);
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  try { window.print(); } catch { done(); }
}

/**
 * A modal of roll stickers read FRESH from the server (so the quantity is what is on
 * the roll now), with one button that prints them all.
 *
 * Pass `codes` (internal codes) — or `units` already read by code.
 */
export function RollStickerModal({ codes, units: given, title = '🏷 Roll stickers', intro, onClose }) {
  const [units, setUnits] = useState(given || null);
  const [err, setErr] = useState('');
  const key = (codes || []).join('|');

  useEffect(() => {
    if (given) { setUnits(given); return undefined; }
    let alive = true;
    setUnits(null); setErr('');
    Promise.all((codes || []).map((c) => rollStickerApi.unitByCode(c).catch((e) => ({ internalCode: c, _error: e.message }))))
      .then((rows) => {
        if (!alive) return;
        const failed = rows.filter((r) => r && r._error);
        if (failed.length) setErr(`Could not read ${failed.map((r) => r.internalCode).join(', ')}: ${failed[0]._error}`);
        setUnits(rows.filter((r) => r && !r._error));
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, given]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const n = units ? units.length : 0;
  // Its own overlay (the Modal look) so it also opens above the roll-trace popup (z 9600).
  return createPortal(
    <div onClick={(e) => e.stopPropagation()} style={{ position: 'fixed', inset: 0, zIndex: 9700, background: 'rgba(15,23,42,.55)', display: 'flex',
      alignItems: 'flex-start', justifyContent: 'center', padding: '32px 16px', overflowY: 'auto' }}>
      <div className="card" role="dialog" aria-modal="true" aria-label={title}
        style={{ width: 'min(920px,96vw)', margin: '0 auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="ctitle" style={{ margin: 0 }}>{title}</div>
          <button className="btn btn-s" onClick={onClose} aria-label="Close">✕</button>
        </div>
      <StickerStyles />
      {intro && <div className="al al-g" style={{ marginBottom: 10 }}>{intro}</div>}
      {err && <div className="al al-r" style={{ marginBottom: 10 }}>{err}</div>}
      {!units ? <div className="pg-sub">Reading the rolls…</div> : (
        <div className="bf-sticker-grid">
          {units.map((u) => <RollSticker key={u.id || u.internalCode} unit={u} />)}
        </div>
      )}
      {units && n > 0 && typeof document !== 'undefined' && createPortal(
        <div className="bf-sticker-print" aria-hidden="true">
          <div className="bf-sticker-grid">{units.map((u) => <RollSticker key={u.id || u.internalCode} unit={u} />)}</div>
        </div>,
        document.body,
      )}
        <div className="act">
          <button className="btn btn-s" onClick={onClose}>Close</button>
          <button className="btn btn-g" disabled={!n} onClick={printStickers}>
            🖨 {n === 1 ? 'Print sticker' : `Print all ${n} stickers`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** "🏷 Sticker" — the reprint action beside a roll: opens its sticker with the current quantity. */
export function StickerButton({ code, label = '🏷 Sticker', style }) {
  const [open, setOpen] = useState(false);
  if (!code) return null;
  return (
    <>
      <button type="button" className="btn btn-s" title={`Show / print the sticker of ${code} with its current quantity`}
        style={{ height: 22, fontSize: 10.5, padding: '0 6px', ...style }}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={`Sticker ${code}`}>{label}</button>
      {open && <RollStickerModal codes={[code]} title={`🏷 Sticker · ${code}`} onClose={() => setOpen(false)} />}
    </>
  );
}
