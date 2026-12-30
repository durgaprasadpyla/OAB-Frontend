import { num } from './calc.js';
import { getUOM } from './pricing.js';

/**
 * 30.12: a roll is ORDERED in metres but INVOICED in Kgs. The kg used to be taken straight
 * off the metre balance (500 kg reduced it by 500 m). The kg is what is billed; the metres
 * below are what comes off the order:
 *
 *   metres = kg × 1000 ÷ (film width in m × GSM)
 *
 * — the client's own sheet formula, the reverse of calcKg's.
 */
export function needsMetres(row, invoiceUnit) {
  return getUOM(row && row.dispatchForm) === 'Mtrs' && String(invoiceUnit || '').trim().toLowerCase() === 'kgs';
}

/** Metres for `kg`, or null when they cannot be worked out and must be typed. */
export function metresForKg(row, jss, kg) {
  // A shrink-sleeve order tagged Roll may hold pieces, not metres (see calcMetres) — never guess.
  if (String((jss && jss.jobType) || (row && row.jobType) || '').toLowerCase().trim() === 'shrink sleeve') return null;
  const fw = num((jss && jss.filmWidth) || (row && row.filmWidth));
  const gsm = num((jss && jss.gsm) || (row && row.gsm));
  if (!(fw > 0 && gsm > 0)) return null;
  return Math.round((num(kg) * 1000) / ((fw / 1000) * gsm));
}

/**
 * What one invoice line takes off the order: { convert, qty, auto }. `typed` is the figure
 * entered by hand and wins. A worked-out figure up to 5% over the balance (a roll weighing
 * a little more than the formula) just closes the balance.
 */
export function balanceQtyFor(row, jss, invoiceUnit, qty, typed, available) {
  if (!needsMetres(row, invoiceUnit)) return { convert: false, qty: num(qty), auto: null };
  let auto = num(qty) > 0 ? metresForKg(row, jss, qty) : null;
  if (auto != null && auto > available && auto <= available * 1.05) auto = available;
  const own = String(typed ?? '').trim();
  return { convert: true, auto, qty: own ? Math.round(num(own)) : (auto || 0) };
}
