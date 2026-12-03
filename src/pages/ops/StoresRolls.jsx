// Stores & rolls for production orders (V6 §7): issue whole physical rolls against an
// operation production order, take partial returns back onto the SAME roll id (and
// reprint its label at the new quantity from the Stores desk), and follow any roll's
// history. Receiving (GRN), labels, splitting and stock counts stay on the Stores desk.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { V2Page, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, num, idemKey, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function StoresRolls() {
  const { role } = useAuth();
  const { can } = usePerms();
  const pos = useLoad(() => v6.pos('RELEASED,MATERIAL_ISSUED,RUNNING,PAUSED,QC_HOLD,QC_CLEARED'), []);
  const [poId, setPoId] = useState('');
  const [roll, setRoll] = useState('');
  const [hist, setHist] = useState(null);
  const act = useAction();
  return (
    <V2Page crumb="BLOOMFLEX / STORES & ROLLS" title="Stores · permanent roll identity"
      subtitle="One physical roll keeps one barcode through receipt, issue and return — only its quantity and location change."
      actions={['stores', 'superadmin'].includes(role) ? <Link className="btn btn-s" to="/stores">Stores desk (GRN, labels, counts)</Link> : null}>
      <V2Note tone="blue">Whole rolls are issued against one production order. When part of a roll comes back it returns to the same roll id; consumption = issued − returned. Only a roll physically cut into separate rolls gets new child ids (split return on the Stores desk).</V2Note>
      <div className="v6-grid12">
        <V2Panel title="Production orders needing material">
          <div style={{ padding: 10 }}>
            <Loading state={pos}>
              {(pos.data || []).map((p) => (
                <button key={p.id} className={'v6-pick' + (String(p.id) === String(poId) ? ' active' : '')} onClick={() => setPoId(p.id)}>
                  <b>{p.poNo} · {p.operationKey}</b><small>{p.so} · {p.machineCode} · {p.planDate}</small><Status value={p.status} />
                </button>))}
              {!(pos.data || []).length && <div className="v6-empty">No released production orders.</div>}
            </Loading>
          </div>
        </V2Panel>
        <div>
          {poId ? <PoMaterial key={poId} id={poId} canIssue={can('MAT_ISSUE')} onChanged={pos.reload} /> : <div className="v6-empty">Pick a production order.</div>}
          <V2Panel title="Roll history" right={<div className="v6-row">
            <input className="v6-cell" style={{ width: 160 }} placeholder="Scan / type roll id" aria-label="Roll id" value={roll} onChange={(e) => setRoll(e.target.value)} />
            <button className="btn btn-s" disabled={!roll.trim()} onClick={async () => { const r = await act.run(() => v6.report('roll-history', { roll: roll.trim() })); setHist(r || null); }}>Show</button></div>}>
            <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
            {hist && <div style={{ padding: 12 }}>
              <div className="v6-row" style={{ marginBottom: 8 }}><b>{hist.rollId}</b><span className="v6-muted">{hist.itemCode} · {hist.itemName} · {hist.supplier || ''} · batch {hist.batch || '—'}</span>
                <span>received {num(hist.received, 2)} {hist.uom} · now <b>{num(hist.current, 2)} {hist.uom}</b> · {hist.location || '—'}</span></div>
              <Table rows={hist.events} cols={[{ label: 'When', render: (e) => String(e.ts || '').replace('T', ' ').slice(0, 16) }, { label: 'Event', key: 'type' },
                { label: 'Qty', render: (e) => num(e.qty, 2) }, { label: 'Production order', key: 'poNo' }, { label: 'SO', key: 'so' },
                { label: 'Slip / return', render: (e) => e.returnNo || e.lineNo || e.slipNo || e.rollId || '' }, { label: 'By', key: 'actor' }]} />
            </div>}
          </V2Panel>
        </div>
      </div>
    </V2Page>
  );
}

function PoMaterial({ id, canIssue, onChanged }) {
  const st = useLoad(() => v6.po(id), [id]);
  const p = st.data;
  const units = useLoad(async () => {
    if (!p) return [];
    const lists = await Promise.all((p.materials || []).map((m) => api(`/api/stores/items/${m.itemId}/units`).catch(() => [])));
    return lists.flat();
  }, [p && p.id, p && p.materials && p.materials.length]);
  const act = useAction();
  const [pick, setPick] = useState([]);
  const [dlg, setDlg] = useState(null);
  const [ret, setRet] = useState({ qty: '', location: '' });
  const outLines = (p && p.issues || []).filter((t) => t.kind === 'ISSUE');
  const back = (txnId) => (p.issues || []).filter((t) => t.kind === 'RETURN' && t.parentTxnId === txnId).reduce((a, t) => a + Number(t.qty), 0);

  return (
    <Loading state={st}>
      {p && (<>
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        <V2Panel title={`${p.poNo} · ${p.operationKey}`} sub={`${p.so} · JSS ${p.spec} v${p.jssVersion} · ${num(p.plannedQty)} units`}>
          <Table rows={p.materials} empty="This operation has no BOM material." cols={[{ label: 'Item', key: 'itemCode' }, { label: 'Material', key: 'itemName' },
            { label: 'Required', render: (m) => `${num(m.requiredQty, 3)} ${m.uom || ''}` }]} />
        </V2Panel>
        {canIssue && (p.materials || []).length > 0 && ['RELEASED', 'MATERIAL_ISSUED', 'RUNNING', 'PAUSED'].includes(p.status) && (
          <V2Panel title="Issue whole rolls" right={<button className="btn btn-g" disabled={!pick.length} onClick={() => setDlg({ kind: 'issue', key: idemKey('iss') })}>Issue {pick.length || ''} roll(s) →</button>}>
            <Loading state={units}>
              <Table rows={units.data} rowKey={(u) => u.id} empty="No stock of these materials." cols={[
                { label: '', render: (u) => <input type="checkbox" aria-label={`Pick ${u.internalCode}`} checked={pick.includes(u.id)} onChange={(e) => setPick(e.target.checked ? [...pick, u.id] : pick.filter((x) => x !== u.id))} /> },
                { label: 'Roll id', render: (u) => <b>{u.internalCode}</b> }, { label: 'Item', render: (u) => (p.materials.find((m) => m.itemId === u.itemId) || {}).itemCode },
                { label: 'Current qty', render: (u) => `${num(u.qtyRemaining, 2)} ${u.uom || ''}` }, { label: 'Batch', key: 'batchCode' }, { label: 'Location', key: 'location' },
                { label: 'Status', key: 'status' }]} />
            </Loading>
          </V2Panel>)}
        <V2Panel title="Issued to this production order">
          <Table rows={outLines} rowKey={(t) => t.txnId} empty="Nothing issued yet." cols={[
            { label: 'Roll', render: (t) => <b>{t.rollId}</b> }, { label: 'Issue line', key: 'lineNo' }, { label: 'Issued', render: (t) => `${num(t.qty, 2)} ${t.uom || ''}` },
            { label: 'Returned', render: (t) => num(back(t.txnId), 2) }, { label: 'Roll now', render: (t) => num(t.rollQtyNow, 2) },
            { label: '', render: (t) => canIssue && back(t.txnId) < Number(t.qty) ? <button className="btn btn-s" onClick={() => { setRet({ qty: '', location: '' }); setDlg({ kind: 'return', t, key: idemKey('ret') }); }}>Receive return</button> : null }]} />
          <Table rows={p.consumption} empty="" cols={[{ label: 'Roll', key: 'rollId' }, { label: 'Issued', render: (c) => num(c.issued, 3) }, { label: 'Returned', render: (c) => num(c.returned, 3) },
            { label: 'Consumed', render: (c) => <b>{num(c.consumed, 3)} {c.uom || ''}</b> }]} />
        </V2Panel>
        <Confirm open={!!dlg && dlg.kind === 'issue'} title={`Issue to ${p.poNo}`} busy={act.busy} confirmLabel="Issue whole rolls" onClose={() => setDlg(null)}
          onConfirm={async () => {
            const lines = pick.map((uid) => { const u = units.data.find((x) => x.id === uid); return { unitId: uid, qty: Number(u.qtyRemaining) }; });
            const r = await act.run(() => v6.issue(p.id, lines, dlg.key), 'Rolls issued; barcodes unchanged.');
            if (r) { setDlg(null); setPick([]); st.reload(); units.reload(); onChanged(); }
          }}>
          <p>The whole current quantity of each picked roll leaves stores against {p.poNo} ({p.so}). The roll ids stay the same.</p>
        </Confirm>
        <Confirm open={!!dlg && dlg.kind === 'return'} title={dlg && dlg.t ? `Return · ${dlg.t.rollId}` : ''} busy={act.busy} confirmLabel="Receive & relabel"
          disabled={!(Number(ret.qty) >= 0) || ret.qty === ''} onClose={() => setDlg(null)}
          onConfirm={async () => {
            const r = await act.run(() => v6.returnRoll(p.id, dlg.t.txnId, Number(ret.qty), ret.location || undefined, dlg.key), `Same roll ${dlg.t.rollId} back in stores — reprint its label at the new quantity on the Stores desk.`);
            if (r) { setDlg(null); st.reload(); units.reload(); }
          }}>
          {dlg && dlg.t && <>
            <p className="v6-muted">Issued {num(dlg.t.qty, 2)} {dlg.t.uom}; {num(back(dlg.t.txnId), 2)} already back. Consumption = issued − returned.</p>
            <div className="v6-form">
              <Field label="Physically returned quantity"><input type="number" min="0" aria-label="Returned quantity" value={ret.qty} onChange={(e) => setRet({ ...ret, qty: e.target.value })} /></Field>
              <Field label="Rack / location"><input aria-label="Location" value={ret.location} onChange={(e) => setRet({ ...ret, location: e.target.value })} /></Field>
            </div>
          </>}
        </Confirm>
      </>)}
    </Loading>
  );
}
