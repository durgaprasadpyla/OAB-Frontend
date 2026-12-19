// Client 19.12 — an alternate material for ONE production order (e.g. 625 mm film instead of
// the BOM's 600 mm). Agreed with the client: any Item Master item may be used (other width,
// micron or speciality), a remark is required, QC and the Production Manager BOTH approve
// (two different people), and the extra width is its own waste item ("Alt. material trim").
// Once both approve, this production order's material line becomes the alternate — the
// material check, the per-part card and the stores issue follow it. The JSS BOM is unchanged.
import { useEffect, useMemo, useState } from 'react';
import { V2Panel } from '../../components/V2Ui.jsx';
import { masterApi } from '../../api.js';
import { v6, num, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Status, Table, useAction } from './ui.jsx';

const OPEN = ['DRAFT', 'RELEASED', 'MATERIAL_ISSUED', 'RUNNING', 'PAUSED'];

/** The first "NNN MM" in an item name — its width, when the name carries one. */
export function widthFromName(name) {
  const m = /(\d+(?:\.\d+)?)\s*mm\b/i.exec(String(name || ''));
  return m ? Number(m[1]) : null;
}

/** Trim = alternate qty × (alternate width − BOM width) ÷ alternate width; 0 unless wider. */
export function trimOf(altQty, stdW, altW) {
  const q = Number(altQty), s = Number(stdW), a = Number(altW);
  if (!(q > 0) || !(s > 0) || !(a > 0) || a <= s) return 0;
  return Math.round((q * (a - s) / a) * 1000) / 1000;
}

const when = (ts) => (ts ? new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function useAlternates(poId) {
  const [rows, setRows] = useState([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    if (poId) v6.alternates(poId).then((r) => { if (live) setRows(Array.isArray(r) ? r : []); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [poId, tick]);
  return { rows, reload: () => setTick((t) => t + 1) };
}

export default function AlternateMaterial({ p, alts, onChanged }) {
  const { can } = usePerms();
  const act = useAction();
  const [form, setForm] = useState(null);
  const [items, setItems] = useState([]);
  const [close, setClose] = useState(null);
  const open = OPEN.includes(p.status);
  const canRequest = can('ALT_REQUEST') && open && (p.materials || []).length > 0;

  useEffect(() => {
    if (!canRequest || items.length) return;
    masterApi.listItems().then((r) => setItems((Array.isArray(r) ? r : []).filter((x) => x.active !== false))).catch(() => setItems([]));
  }, [canRequest, items.length]);

  const std = form ? (p.materials || []).find((m) => String(m.itemId) === String(form.stdItemId)) : null;
  // the Item Master's own width first, else the "NNN mm" in the name
  const widthOf = (itemId, name) => { const it = items.find((x) => String(x.id) === String(itemId)); return it && Number(it.widthMm) > 0 ? Number(it.widthMm) : widthFromName(name); };
  const alt = form ? items.find((it) => String(it.code || '').toLowerCase() === String(form.altCode || '').trim().toLowerCase()) : null;
  const trim = form ? (form.trimEdited ? form.trimQty : trimOf(form.altQty, form.stdWidth, form.altWidth)) : 0;
  const busyStd = useMemo(() => new Set(alts.filter((a) => a.status === 'PENDING' || a.status === 'APPROVED').map((a) => String(a.stdItemId))), [alts]);

  function start() {
    const first = (p.materials || []).find((m) => !busyStd.has(String(m.itemId)));
    setForm({ stdItemId: first ? String(first.itemId) : '', altCode: '', altQty: first ? String(first.requiredQty ?? '') : '',
      stdWidth: first ? (widthOf(first.itemId, first.itemName) ?? '') : '', altWidth: '', trimQty: '', trimEdited: false, remark: '' });
  }
  function pickStd(id) {
    const m = (p.materials || []).find((x) => String(x.itemId) === String(id));
    setForm({ ...form, stdItemId: id, altQty: m ? String(m.requiredQty ?? '') : '', stdWidth: m ? (widthOf(m.itemId, m.itemName) ?? '') : '' });
  }
  function pickAlt(code) {
    const it = items.find((x) => String(x.code || '').toLowerCase() === code.trim().toLowerCase());
    setForm({ ...form, altCode: code, altWidth: it ? (Number(it.widthMm) > 0 ? Number(it.widthMm) : (widthFromName(it.name) ?? form.altWidth)) : form.altWidth });
  }
  const missing = !form ? [] : [
    !std && 'the BOM material', !alt && 'the alternate item', alt && std && String(alt.id) === String(std.itemId) && 'a different item',
    !(Number(form.altQty) > 0) && 'the quantity', !form.remark.trim() && 'the remark'].filter(Boolean);

  async function submit() {
    const body = { stdItemId: Number(form.stdItemId), altItemId: alt.id, altRequiredQty: Number(form.altQty), remark: form.remark.trim(),
      stdWidthMm: form.stdWidth === '' ? undefined : Number(form.stdWidth), altWidthMm: form.altWidth === '' ? undefined : Number(form.altWidth),
      trimQty: Number(trim) || 0 };
    const r = await act.run(() => v6.requestAlternate(p.id, body), `Alternate requested — waiting for QC and the Production Manager to approve.`);
    if (r) { setForm(null); onChanged(); }
  }
  async function approve(a, side) {
    const r = await act.run(() => v6.alternateAction(a.id, 'approve', { side }),
      side === 'QC' ? 'QC approval given.' : 'Production Manager approval given.');
    if (r) { onChanged(); if (r.status === 'APPROVED') act.setMsg({ text: `Both approvals in — ${p.poNo} now uses ${r.altItemCode} instead of ${r.stdItemCode}.` }); }
  }
  async function doClose() {
    const r = await act.run(() => v6.alternateAction(close.a.id, close.kind, { reason: close.reason }),
      close.kind === 'reject' ? 'Alternate rejected.' : 'Alternate withdrawn — the order uses the BOM material again.');
    if (r) { setClose(null); onChanged(); }
  }

  const approval = (a, side) => {
    const by = side === 'QC' ? a.qcBy : a.pmBy, at = side === 'QC' ? a.qcAt : a.pmAt;
    if (by) return <span className="v6-alt-ok">✓ {by}<small>{when(at)}</small></span>;
    if (a.status !== 'PENDING') return <span className="v6-muted">—</span>;
    return can(side === 'QC' ? 'ALT_APPROVE_QC' : 'ALT_APPROVE_PM')
      ? <button className="btn btn-g btn-sm" disabled={act.busy} onClick={() => approve(a, side)}>Approve as {side}</button>
      : <span className="v6-muted">Waiting</span>;
  };

  return (
    <V2Panel title="Alternate material — this production order only"
      sub="Use a different item for this order (another width, micron or speciality). The JSS BOM does not change. QC and the Production Manager both approve; a remark is required."
      right={canRequest ? <button className="btn btn-s" onClick={start}>＋ Use alternate material</button> : null}>
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <Table rows={alts} empty="No alternate material on this production order." cols={[
        { label: 'Change', render: (a) => (<span className="v6-alt-change">
          <span><b>{a.stdItemCode}</b> <small>{a.stdItemName}</small></span>
          <span className="arrow" aria-hidden="true">→</span>
          <span><b>{a.altItemCode}</b> <small>{a.altItemName}</small></span></span>) },
        { label: 'Quantity · width · trim', render: (a) => (<span className="v6-alt-qty">
          <b>{num(a.altRequiredQty, 3)} {a.altUom || ''}</b>
          {(a.stdWidthMm || a.altWidthMm) ? <small>{num(a.stdWidthMm) || '—'} → {num(a.altWidthMm) || '—'} mm</small> : null}
          {Number(a.trimQty) > 0 ? <small className="trim">trim {num(a.trimQty, 3)} {a.altUom || ''} (waste)</small> : null}</span>) },
        { label: 'Remark', render: (a) => <span className="v6-alt-remark">{a.remark}</span> },
        { label: 'QC', render: (a) => approval(a, 'QC') },
        { label: 'Production Manager', render: (a) => approval(a, 'PM') },
        { label: 'Status', render: (a) => (<div className="v6-alt-status">
          <Status value={a.status} />
          {a.closeReason && <small className="v6-muted">{a.closedBy}: {a.closeReason}</small>}
          <span className="v6-row" style={{ gap: 4 }}>
            {a.status === 'PENDING' && (can('ALT_APPROVE_QC') || can('ALT_APPROVE_PM')) &&
              <button className="btn btn-s btn-sm" onClick={() => setClose({ a, kind: 'reject', reason: '' })}>Reject</button>}
            {(a.status === 'PENDING' || a.status === 'APPROVED') && can('ALT_REQUEST') && open &&
              <button className="btn btn-s btn-sm" onClick={() => setClose({ a, kind: 'withdraw', reason: '' })}>Withdraw</button>}
          </span></div>) },
      ]} />

      <Confirm open={!!form} title={`Use an alternate material on ${p.poNo}`} busy={act.busy} confirmLabel="Request approval"
        disabled={missing.length > 0} onClose={() => setForm(null)} onConfirm={submit}>
        {form && <>
          <div className="v6-form">
            <Field label="BOM material to replace">
              <select aria-label="BOM material to replace" value={form.stdItemId} onChange={(e) => pickStd(e.target.value)}>
                <option value="">— pick —</option>
                {(p.materials || []).map((m) => (
                  <option key={m.itemId} value={m.itemId} disabled={busyStd.has(String(m.itemId))}>
                    {m.itemCode} · {m.itemName} · {num(m.requiredQty, 3)} {m.uom || ''}{busyStd.has(String(m.itemId)) ? ' (alternate already requested)' : ''}
                  </option>))}
              </select>
            </Field>
            <Field label="Alternate item (code)" hint={alt ? `${alt.name} · ${alt.uom || ''}${alt.microns ? ` · ${alt.microns} mic` : ''}` : items.length ? 'Type or pick a code from the Item Master' : 'Loading the Item Master…'}>
              <input list="alt-item-codes" aria-label="Alternate item code" value={form.altCode} placeholder="e.g. BLM045" onChange={(e) => pickAlt(e.target.value)}
                style={form.altCode && !alt ? { borderColor: 'var(--red)' } : null} />
              <datalist id="alt-item-codes">
                {items.map((it) => <option key={it.id} value={it.code}>{[it.name, it.materialType, it.microns ? it.microns + ' mic' : ''].filter(Boolean).join(' · ')}</option>)}
              </datalist>
            </Field>
            <Field label={`Quantity needed${alt && alt.uom ? ` (${alt.uom})` : ''}`} hint={std ? `BOM: ${num(std.requiredQty, 3)} ${std.uom || ''}` : ''}>
              <input type="number" min="0" step="any" aria-label="Alternate quantity" value={form.altQty} onChange={(e) => setForm({ ...form, altQty: e.target.value })} />
            </Field>
          </div>
          <div className="v6-form">
            <Field label="BOM width (mm)"><input type="number" min="0" step="any" aria-label="BOM width" value={form.stdWidth}
              onChange={(e) => setForm({ ...form, stdWidth: e.target.value, trimEdited: false })} /></Field>
            <Field label="Alternate width (mm)"><input type="number" min="0" step="any" aria-label="Alternate width" value={form.altWidth}
              onChange={(e) => setForm({ ...form, altWidth: e.target.value, trimEdited: false })} /></Field>
            <Field label="Trim — separate waste item" hint="quantity × (alternate width − BOM width) ÷ alternate width">
              <input type="number" min="0" step="any" aria-label="Trim" value={trim}
                onChange={(e) => setForm({ ...form, trimQty: e.target.value, trimEdited: true })} />
            </Field>
          </div>
          <Field label="Remark (required)">
            <textarea rows={2} aria-label="Alternate remark" value={form.remark} placeholder="Why the alternate is used, e.g. 600 mm out of stock — using 625 mm"
              onChange={(e) => setForm({ ...form, remark: e.target.value })} />
          </Field>
          {missing.length > 0 && <p className="v6-muted" role="status">Still needed: {missing.join(', ')}.</p>}
        </>}
      </Confirm>

      <Confirm open={!!close} danger title={close ? (close.kind === 'reject' ? `Reject alternate ${close.a.altItemCode}` : `Withdraw alternate ${close.a.altItemCode}`) : ''}
        busy={act.busy} confirmLabel={close && close.kind === 'reject' ? 'Reject' : 'Withdraw'} disabled={!close || !close.reason.trim()}
        onClose={() => setClose(null)} onConfirm={doClose}>
        {close && <>
          {close.kind === 'withdraw' && close.a.status === 'APPROVED' &&
            <p className="v6-muted">The order goes back to {close.a.stdItemCode}. Any {close.a.altItemCode} issued must be returned to stores first.</p>}
          <Field label="Reason (required)"><textarea rows={2} aria-label="Close reason" value={close.reason} onChange={(e) => setClose({ ...close, reason: e.target.value })} /></Field>
        </>}
      </Confirm>
    </V2Panel>
  );
}
