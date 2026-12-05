// "If the JSS number and PO qty are the same for two SOs, ask him to verify the PO
// number of the earlier SO created and pop-up the same before creating a new SO."
//
// The same spec ordered again for exactly the same quantity is usually the same customer
// PO entered twice — under a different PO number than the duplicate-PO check can catch.
// Before the sale orders are created, every line is checked against the SOs already on
// the OAB (both sheets, open or closed); the operator sees the earlier SO's PO number
// and decides.

import { fmtDate } from './format.js';

const key = (v) => String(v == null ? '' : v).trim().toLowerCase();
const qtyOf = (v) => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };

/** Every SO row on the OAB, both sheets. */
function allRows(oab) {
  const sheets = (oab && oab.OAB) || {};
  return ['SF', 'OT'].flatMap((k) => (Array.isArray(sheets[k]) ? sheets[k] : []));
}

/**
 * `[{ spec, qty, earlier: [row, …] }]` — the lines about to be created whose spec and PO
 * quantity both match an existing SO, the most recently created first.
 */
export function sameSpecQty(oab, items) {
  const rows = allRows(oab);
  const out = [];
  (items || []).forEach((it) => {
    const spec = key(it && it.spec);
    const qty = qtyOf(it && it.poQty);
    if (!spec || !(qty > 0)) return;
    const earlier = rows
      .filter((r) => r && key(r.spec) === spec && qtyOf(r.poQty) === qty)
      .sort((a, b) => String(b.poDate || '').localeCompare(String(a.poDate || '')) || String(b.so || '').localeCompare(String(a.so || ''), undefined, { numeric: true }));
    if (earlier.length) out.push({ spec: String(earlier[0].spec || it.spec).trim(), qty, earlier });
  });
  return out;
}

/** The pop-up text for those matches. */
export function sameSpecQtyMessage(matches, newPoNum) {
  const lines = matches.map((m) => {
    const e = m.earlier[0];
    const more = m.earlier.length > 1 ? ` (and ${m.earlier.length - 1} more SO${m.earlier.length > 2 ? 's' : ''})` : '';
    return `• JSS ${m.spec}, PO qty ${m.qty.toLocaleString('en-IN')} — already on SO ${e.so}: `
      + `PO ${e.poNum || '—'}${e.poDate ? ` dated ${fmtDate(e.poDate)}` : ''}, ${e.customer || '—'}${more}`;
  });
  return 'Please verify the PO number before creating this SO.\n\n'
    + 'The same JSS number and PO quantity are already on an earlier SO:\n'
    + lines.join('\n')
    + `\n\nThis SO's PO number: ${String(newPoNum || '').trim() || '—'}`
    + '\n\nIs this a new order? OK to create the SO, Cancel to go back and check.';
}
