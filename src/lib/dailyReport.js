// Client 28.12: the Blown, Lamination, Slitting and Pouching daily reports. The form itself comes
// from the server (DailyReportForms); here is the arithmetic, so totals show while typing. The
// server works everything out again on saving, and that is what is kept.

const blank = (v) => v === '' || v === null || v === undefined || Number.isNaN(Number(v));
const n = (v) => (blank(v) ? 0 : Number(v));
const r3 = (v) => Math.round((v + Number.EPSILON) * 1000) / 1000 + 0;   // + 0 so that nothing left over is 0, never −0

export function minutesBetween(a, b) {
  const p = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const s = p(a), e = p(b);
  if (s === null || e === null) return null;
  return e >= s ? e - s : e + 1440 - s;   // a night shift crosses midnight
}

/** One calculated box: sum, diff (a − b), diffs (pairs of readings) or minutes. Null while it has nothing to work from. */
export function calcBox({ op, of }, v) {
  if (op === 'minutes') return minutesBetween(v[of[0]], v[of[1]]);
  if (op === 'diff') return blank(v[of[0]]) ? null : r3(n(v[of[0]]) - n(v[of[1]]));
  let t = null;
  if (op === 'diffs') {
    for (let i = 0; i + 1 < of.length; i += 2) if (!blank(v[of[i]]) && !blank(v[of[i + 1]])) t = (t || 0) + n(v[of[i]]) - n(v[of[i + 1]]);
  } else of.forEach((k) => { if (!blank(v[k])) t = (t || 0) + n(v[k]); });
  return t === null ? null : r3(t);
}

/** The values with every calculated box filled in, in the order the form lists them. */
export function withCalcs(boxes, values) {
  const out = { ...values };
  boxes.forEach((b) => { if (b.calc) out[b.key] = calcBox(b.calc, out); });
  return out;
}

const sections = (form, kind) => form.sections.filter((s) => s.kind === kind);

/** Everything typed, with the calculated boxes. */
export function computed(form, f) {
  let fields = f.fields;
  sections(form, 'fields').forEach((s) => { fields = withCalcs(s.fields, fields); });
  const tables = {};
  sections(form, 'table').forEach((s) => { tables[s.key] = (f.tables[s.key] || []).map((x) => withCalcs(s.columns, x)); });
  return { fields, tables, wastage: f.wastage || {} };
}

export const colTotal = (rows, key) => r3((rows || []).reduce((a, x) => a + n(x[key]), 0));

/** Same sums as the server (DailyReportForms.totals), on computed() data. */
export function formTotals(code, d) {
  const T = (t, k) => colTotal(d.tables[t], k);
  let waste = r3(Object.values(d.wastage).reduce((a, v) => a + n(v), 0));
  const t = { downtimeMin: T('downtime', 'minutes') };
  if (code === 'BLOWN') {
    waste = r3(waste + T('wasteRows', 'kg'));
    const input = T('materials', 'consumed'), out = T('outputs', 'kg');
    return { ...t, inputKg: input, outputKg: out, outputMetres: T('outputs', 'metres'), wastageKg: waste, balanceKg: input ? r3(input - out - waste) : null };
  }
  if (code === 'LAMINATION') {
    const used1Kg = r3(T('sub1', 'kg') - n(d.fields.sub1Balance)), used2Kg = r3(T('sub2', 'kg') - n(d.fields.sub2Balance));
    const input = r3(used1Kg + used2Kg + n(d.fields.adhesiveUsed)), out = T('outputs', 'kg');
    return { ...t, used1Kg, used2Kg, inputKg: input, outputKg: out, outputMetres: T('outputs', 'metres'), wastageKg: waste,
      balanceKg: blank(d.fields.adhesiveUsed) ? null : r3(input - out - waste) };
  }
  if (code === 'SLITTING') {
    const input = T('inputs', 'kg'), out = T('outputs', 'kg');
    return { ...t, inputKg: input, outputKg: out, inputMetres: T('inputs', 'metres'), wastageKg: waste, balanceKg: r3(input - out - waste) };
  }
  const counterNos = T('rolls', 'total'), acceptedNos = T('rolls', 'accepted'), holdNos = T('rolls', 'hold'), rejectedNos = T('rolls', 'rejected');
  return { ...t, counterNos, acceptedNos, holdNos, rejectedNos, openNos: r3(counterNos - acceptedNos - holdNos - rejectedNos), wastageKg: waste };
}

/** The figures shown as boxes: [label, value, unit, wrong?]. */
export function totalCards(code, t, d) {
  const neg = (v) => v !== null && v < 0;
  if (code === 'BLOWN') return [['RM used', t.inputKg, 'kg'], ['Total net weight', t.outputKg, 'kg'], ['Output', t.outputMetres, 'm'], ['Wastage', t.wastageKg, 'kg'], ['Balance', t.balanceKg, 'kg', neg(t.balanceKg)], ['Total downtime', t.downtimeMin, 'min']];
  if (code === 'LAMINATION') return [['Substrate 1 used', t.used1Kg, 'kg', neg(t.used1Kg)], ['Substrate 2 used', t.used2Kg, 'kg', neg(t.used2Kg)], ['Laminated output', t.outputKg, 'kg'], ['Output', t.outputMetres, 'm'], ['Wastage', t.wastageKg, 'kg'], ['Balance', t.balanceKg, 'kg', neg(t.balanceKg)]];
  if (code === 'SLITTING') return [['Total input', t.inputKg, 'kg'], ['Total output', t.outputKg, 'kg'], ['Wastage', n(d.wastage.wastage), 'kg'], ['Trimming', n(d.wastage.trimming), 'kg'], ['Balance', t.balanceKg, 'kg', neg(t.balanceKg)], ['Input', t.inputMetres, 'm']];
  return [['Total counter', t.counterNos, 'Nos'], ['Total OK pouches', t.acceptedNos, 'Nos'], ['Hold', t.holdNos, 'Nos'], ['Total waste pouches', t.rejectedNos, 'Nos'], ['Not accounted', t.openNos, 'Nos', neg(t.openNos)], ['Wastage', t.wastageKg, 'kg']];
}

/** What stops the report from being submitted, in words. */
export function blocker(code, t) {
  if (code === 'SLITTING' && t.balanceKg < 0) return 'Output, wastage and trimming are more than the input — check the weights before submitting.';
  if (code === 'LAMINATION' && (t.used1Kg < 0 || t.used2Kg < 0)) return 'A substrate balance is more than its rolls weigh — check the weights before submitting.';
  if (code === 'POUCHING' && t.openNos < 0) return 'Accepted, hold and rejected add up to more than the total quantity — check the counts before submitting.';
  return null;
}

/** The daily report form of a production order's department, or null when it has none. Same rule as the server. */
export function dailyForm(p) {
  const forms = [[/^print/i, 'PRINTING', 'Printing', 'BLM/PRD/F/05'], [/^blow/i, 'BLOWN', 'Blown Film', 'BLM/PRD/F/01'], [/^laminat/i, 'LAMINATION', 'Lamination', 'BLM/PRD/F/08'],
    [/^slit/i, 'SLITTING', 'Slitting', 'BLM/PRD/F/10'], [/^pouch/i, 'POUCHING', 'Pouching', 'BLM/PRD/F/12']];
  for (const v of [p.operationKey, p.department]) {
    const f = forms.find(([re]) => re.test(v || ''));
    if (f) return { code: f[1], name: f[2], docNo: f[3] };
  }
  return null;
}
