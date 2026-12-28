// The JSS BOM as the client's route-flow note draws it: under each operation, the item the
// previous operation made (Printing → A31048/PRINTING → Lamination) followed by the materials QC entered.
//
// The previous operation's item is worked out from the route by the server (itemFlow). It is
// shown with the BOM but is not a BOM line: it is never saved, approved or edited here.

/** BOM lines with one row per incoming item added, in route order; `makes` on each operation's first row. */
export function withFlowRows(lines, stages, flow) {
  const own = Array.isArray(lines) ? lines : [];
  const steps = Array.isArray(flow) ? flow : [];
  const route = Array.isArray(stages) ? stages : [];
  if (!own.length || !steps.length || !route.length) return own;
  const taken = new Set();
  const out = [];
  for (const s of route) {
    const f = steps.find((x) => x.seq === s.seq) || {};
    const rows = [
      ...(f.inputItems || []).map((code) => ({ stageSeq: s.seq, departmentName: s.departmentName, itemCode: code, fromPrevious: true })),
      // a line saved before stages existed carries no stageSeq: it belongs to its department's first pass
      ...own.filter((l) => !taken.has(l) && (l.stageSeq === s.seq || (l.stageSeq == null && l.departmentId === s.departmentId))),
    ];
    rows.forEach((r) => taken.add(r));
    if (!rows.length && f.outputItem) rows.push({ stageSeq: s.seq, departmentName: s.departmentName });
    rows.forEach((r, i) => out.push(i === 0 && f.outputItem ? { ...r, makes: f.outputItem } : r));
  }
  return [...out, ...own.filter((l) => !taken.has(l))];
}
