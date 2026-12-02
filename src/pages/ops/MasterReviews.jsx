// Post-production master data reconfirmation (V6 §8): after each completed operation QC
// compares actuals with the BOM, route and machine data sheet. "Changes required" opens
// a new JSS version (pending approval) for the tabs named; released orders keep theirs.
import { useState } from 'react';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, useLoad, num, TAB_LABEL } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function MasterReviews() {
  const st = useLoad(() => v6.reviews(), []);
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [f, setF] = useState({ result: 'RECONFIRMED', notes: '', tabs: [] });
  const rows = Array.isArray(st.data) ? st.data : [];
  return (
    <V2Page crumb="BLOOMFLEX / MASTER REVIEWS" title="Post-production master data confirmation"
      subtitle="QC reconfirms BOM, route and machine data sheet against actuals after each completed production order.">
      <V2Metrics items={[{ label: 'Reviews due', value: num(rows.filter((r) => r.status === 'PENDING').length), tone: 'warn' },
        { label: 'Reconfirmed', value: num(rows.filter((r) => r.status === 'RECONFIRMED').length), tone: 'good' },
        { label: 'Revision requested', value: num(rows.filter((r) => r.status === 'CHANGED').length) }]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <V2Panel title="QC master review register">
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.id} empty="Complete a production order to create a review task." cols={[
            { label: 'Order', render: (r) => <><b>{r.poNo}</b><div className="v6-muted">{r.operationKey}</div></> },
            { label: 'JSS version used', render: (r) => `${r.spec} v${r.jssVersion}` },
            { label: 'Actual good / waste / accepted', render: (r) => `${num(r.reportedGood)} / ${num(r.reportedWaste)} / ${num(r.acceptedQty)}` },
            { label: 'Notes', key: 'notes' }, { label: 'Status', render: (r) => <Status value={r.status} /> },
            { label: '', render: (r) => r.status === 'PENDING' ? <button className="btn btn-g" onClick={() => { setF({ result: 'RECONFIRMED', notes: '', tabs: [] }); setDlg(r); }}>QC reconfirm</button> : (r.reviewedBy ? `by ${r.reviewedBy}` : '') }]} />
        </Loading>
      </V2Panel>
      <Confirm open={!!dlg} title={dlg ? `Master data review · ${dlg.poNo}` : ''} busy={act.busy}
        disabled={!f.notes.trim() || (f.result === 'CHANGED' && !f.tabs.length)} confirmLabel="Submit review"
        onClose={() => setDlg(null)}
        onConfirm={async () => { const r = await act.run(() => v6.review(dlg.id, f), f.result === 'CHANGED' ? 'A new JSS version now needs approval.' : 'Reconfirmation recorded.'); if (r) { setDlg(null); st.reload(); } }}>
        <Field label="Result"><select aria-label="Review result" value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })}>
          <option value="RECONFIRMED">No changes — reconfirm master</option><option value="CHANGED">Changes required — new JSS version</option></select></Field>
        {f.result === 'CHANGED' && <div className="v6-row">{['SPEC', 'ROUTE', 'BOM', 'MDS'].map((t) => (
          <label key={t} className="v6-muted"><input type="checkbox" checked={f.tabs.includes(t)} onChange={(e) => setF({ ...f, tabs: e.target.checked ? [...f.tabs, t] : f.tabs.filter((x) => x !== t) })} /> {TAB_LABEL[t]}</label>))}</div>}
        <Field label="Comparison / changes noted (required)"><textarea rows={3} aria-label="Review notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </Confirm>
    </V2Page>
  );
}
