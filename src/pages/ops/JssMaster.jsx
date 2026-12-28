// JSS Master — the four-tab controlled master (V6 §3): Specifications, Route, BOM and
// Machine Data Sheet, each approved on its own; Gate 1 (Specifications + Route) opens
// new sales orders, Gate 2 (BOM + Machine Data Sheet) opens production release.
// 15.12: a new JSS is added, and a JSS's specification edited, right here (JssSpecEditor).
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { V2Page, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, num, TAB_LABEL } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';
import JssSpecEditor, { JSS_WRITERS } from './JssSpecEditor.jsx';
import SpecReference from '../../components/SpecReference.jsx';
import { withFlowRows } from '../../lib/bomFlow.js';

const TABS = ['SPEC', 'ROUTE', 'BOM', 'MDS'];
const APPROVE_PERM = { SPEC: 'JSS_APPROVE_SPEC', ROUTE: 'JSS_APPROVE_ROUTE', BOM: 'JSS_APPROVE_BOM', MDS: 'JSS_APPROVE_MDS' };
const HIDE_SPEC = new Set(['spec', 'specSheet', 'fromSku', 'fromCsa']);
// 10.12b: "where in super admin login will the approval request be present?" — the
// tabs someone has submitted and nobody has decided yet.
export const submittedTabs = (r) => Object.entries((r && r.tabs) || {}).filter(([, s]) => s === 'SUBMITTED').map(([t]) => t);

export default function JssMaster() {
  const { role } = useAuth();
  const reg = useLoad(() => v6.jssRegister(), []);
  const me = useLoad(() => v6.me(), [role]);
  const [q, setQ] = useState('');
  // 15.12: other screens link here as ?spec=A1339&tab=BOM so the user lands on the tab to approve.
  const [params] = useSearchParams();
  const [spec, setSpec] = useState(params.get('spec') || '');
  const [awaiting, setAwaiting] = useState(false);
  const [adding, setAdding] = useState(false);     // 15.12: the New JSS form is open
  const [flash, setFlash] = useState(null);         // what the last add / edit did
  const awaitingCount = useMemo(() => (reg.data || []).filter((r) => submittedTabs(r).length).length, [reg.data]);
  // submitted JSS first, so a request for approval is never buried among the 200+ others
  const list = useMemo(() => (reg.data || [])
    .filter((r) => !q || `${r.spec} ${r.customer} ${r.jobName}`.toLowerCase().includes(q.toLowerCase()))
    .filter((r) => !awaiting || submittedTabs(r).length)
    .map((r, i) => [r, i])
    .sort((a, b) => (submittedTabs(b[0]).length ? 1 : 0) - (submittedTabs(a[0]).length ? 1 : 0) || a[1] - b[1])
    .map(([r]) => r), [reg.data, q, awaiting]);
  useEffect(() => { if (!spec && list.length) setSpec(list[0].spec); }, [list, spec]);
  const perms = (me.data && me.data.permissions) || [];
  // the logins that may write the JSS master add and edit here
  const canWrite = JSS_WRITERS.includes(role);
  function added(code, text) {
    setAdding(false); setQ(''); setAwaiting(false);
    setSpec(code); setFlash({ text });
    reg.reload();
  }

  return (
    <V2Page crumb="BLOOMFLEX / JSS MASTER" title="JSS · controlled master"
      subtitle="Specifications → Route → BOM → Machine Data Sheet. Each tab is approved on its own; approvals open sales orders and production release.">
      <div className="v6-grid12">
        <V2Panel title="Job specification register" sub={reg.data ? `${reg.data.length} JSS` : ''}
          right={canWrite && !adding ? <button type="button" className="btn btn-g btn-s" onClick={() => { setAdding(true); setFlash(null); }}>＋ New JSS</button> : null}>
          <div style={{ padding: 10 }}>
            <input className="v6-cell" placeholder="Search JSS, customer, job" aria-label="Search JSS" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
            <button type="button" className={'btn btn-s' + (awaiting ? ' btn-g' : '')} aria-pressed={awaiting} aria-label="Awaiting approval"
              onClick={() => { setAwaiting((a) => !a); setSpec(''); }} style={{ marginBottom: 8, width: '100%' }}
              title="JSS with a tab submitted for approval and not yet approved or rejected">
              ⏳ Awaiting approval ({awaitingCount}){awaiting ? ' — showing only these' : ''}
            </button>
            <Loading state={reg}>
              <div style={{ maxHeight: '70vh', overflow: 'auto' }}>
                {list.slice(0, 300).map((r) => (
                  <button key={r.spec} className={'v6-pick' + (r.spec === spec && !adding ? ' active' : '')} onClick={() => { setSpec(r.spec); setAdding(false); setFlash(null); }}>
                    <b>{r.spec} · {r.customer || '—'}</b>
                    <small>{r.jobName || ''}</small>
                    <small>{r.activeVersion ? `v${r.activeVersion} active` : 'not yet approved'}{r.latestVersion && r.latestVersion !== r.activeVersion ? ` · v${r.latestVersion} pending` : ''}</small>
                    {submittedTabs(r).length > 0 && <small style={{ color: 'var(--amb, #b45309)', fontWeight: 700 }}>⏳ awaiting approval: {submittedTabs(r).map((t) => TAB_LABEL[t] || t).join(', ')}</small>}
                  </button>
                ))}
                {!list.length && <div className="v6-empty">{awaiting ? 'Nothing is waiting for approval.' : 'No JSS found.'}</div>}
              </div>
            </Loading>
          </div>
        </V2Panel>
        <div>
          <Banner msg={flash} onClose={() => setFlash(null)} />
          {adding ? (
            <V2Panel title="New JSS" sub="Fill in the specification — the JSS number is given when you add it. Route, BOM and Machine Data Sheet follow on its tabs.">
              <div style={{ padding: 14 }}>
                <JssSpecEditor onSaved={added} onCancel={() => setAdding(false)} />
              </div>
            </V2Panel>
          ) : spec ? <JssDetail key={spec} spec={spec} startTab={spec === params.get('spec') ? params.get('tab') : null} perms={perms} me={me.data} canWrite={canWrite}
            onChanged={reg.reload} onFlash={setFlash} /> : <div className="v6-empty">Pick a JSS.</div>}
        </div>
      </div>
    </V2Page>
  );
}

function JssDetail({ spec, startTab, perms, me, canWrite, onChanged, onFlash }) {
  const st = useLoad(() => v6.jss(spec), [spec]);
  const [tab, setTab] = useState(['SPEC', 'ROUTE', 'BOM', 'MDS'].includes(startTab) ? startTab : 'SPEC');
  const [editing, setEditing] = useState(false);   // 15.12: the specification is being edited here
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [remarks, setRemarks] = useState('');
  const d = st.data;
  const latest = d && d.versions && d.versions[d.versions.length - 1];
  const tabRow = (t) => (latest ? latest.tabs.find((x) => x.tab === t) : null) || { status: 'PENDING' };
  const can = (p) => perms.includes(p);
  // 10.12: "the Plan Login should request for approval and somebody else … should be able
  // to approve it." Whoever submitted a tab does not see Approve / Reject on it (the
  // server refuses it too); the Super Admin is the exception so nothing is ever stranded.
  const mine = (t) => {
    const by = String(tabRow(t).preparedBy || '').toLowerCase();
    return !!by && !!me && by === String(me.user || '').toLowerCase() && me.role !== 'superadmin';
  };
  const canDecide = (t) => can(APPROVE_PERM[t]) && tabRow(t).status === 'SUBMITTED' && !mine(t);

  async function decide() {
    const r = await act.run(() => v6.jssDecide(spec, dlg.tab, dlg.action, remarks), `${TAB_LABEL[dlg.tab]}: ${dlg.action === 'approve' ? 'approved' : dlg.action === 'reject' ? 'rejected' : 'submitted for approval'}.`);
    if (r) { setDlg(null); setRemarks(''); st.reload(); onChanged(); }
  }

  return (
    <Loading state={st}>
      {d && (<>
        <V2Panel>
          <div style={{ padding: 14 }}>
            <div className="v6-between">
              <div>
                <h2 style={{ margin: 0 }}>{spec} · {(d.jss && d.jss.jobName) || ''}</h2>
                <div className="v6-muted">{(d.jss && d.jss.customer) || ''} · {d.activeVersion ? `v${d.activeVersion} active` : 'no approved version yet'}
                  {d.latestVersion && d.latestVersion !== d.activeVersion ? ` · v${d.latestVersion} awaiting approval` : ''}</div>
              </div>
              {canWrite && !editing && <button type="button" className="btn btn-s" onClick={() => { setEditing(true); setTab('SPEC'); onFlash(null); }}>✎ Edit JSS</button>}
            </div>
            <div className="v6-tabs" role="tablist" style={{ marginTop: 12 }}>
              {TABS.map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} className={'v6-tab' + (tab === t ? ' active' : '')} onClick={() => setTab(t)}>
                  <span>{TAB_LABEL[t]}</span><Status value={tabRow(t).status} />
                </button>
              ))}
            </div>
            <div className="v6-gates v6-gates-3">
              <div className={'v6-gate' + (d.gate1.open ? '' : ' no')}><b>Gate 1 · Specifications + Route</b>{d.gate1.open ? 'Approved — sales orders permitted' : d.gate1.reason}</div>
              {/* Client 15.12: the BOM opens the material check; the Machine Data Sheet opens planning. */}
              {d.gateBom && <div className={'v6-gate' + (d.gateBom.open ? '' : ' no')}><b>Material check · BOM</b>{d.gateBom.open ? 'Approved — material check and allocation permitted' : d.gateBom.reason}</div>}
              <div className={'v6-gate' + (d.gate2.open ? '' : ' no')}><b>Gate 2 · BOM + Machine Data Sheet</b>{d.gate2.open ? 'Approved — planning and production release permitted' : d.gate2.reason}</div>
            </div>
          </div>
        </V2Panel>
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        <V2Panel title={TAB_LABEL[tab]} sub={latest ? `Version ${latest.versionNo} · ${latest.status.toLowerCase()}` : ''}
          right={<div className="v6-row">
            {can('JSS_PREPARE') && ['PENDING', 'REJECTED'].includes(tabRow(tab).status) && <button className="btn btn-s" onClick={() => setDlg({ tab, action: 'submit' })}>Submit for approval</button>}
            {canDecide(tab) && <>
              <button className="btn btn-r" onClick={() => setDlg({ tab, action: 'reject' })}>Reject</button>
              <button className="btn btn-g" onClick={() => setDlg({ tab, action: 'approve' })}>✓ Approve this tab</button>
            </>}
          </div>}>
          <div style={{ padding: 14 }}>
            <ApprovalLine row={tabRow(tab)} />
            {tabRow(tab).status === 'SUBMITTED' && !canDecide(tab) && (
              <V2Note>Submitted for approval{tabRow(tab).preparedBy ? ` by ${tabRow(tab).preparedBy}` : ''} — waiting for {mine(tab) ? 'someone else with approval rights (the Super Admin)' : 'the Super Admin (or whoever holds approval for this tab)'} to approve or reject it.</V2Note>
            )}
            {tab === 'SPEC' && (editing ? (<>
              {tabRow('SPEC').status === 'APPROVED' && (
                <V2Note>These specifications are approved. Saving a change sends the Specifications tab back for approval, and new sales orders for {spec} wait until it is approved again.</V2Note>
              )}
              <JssSpecEditor spec={spec} onCancel={() => setEditing(false)}
                onSaved={(code, text) => { setEditing(false); onFlash({ text }); st.reload(); onChanged(); }} />
            </>) : <SpecTab spec={d.working.SPEC} />)}
            {tab === 'ROUTE' && <RouteTab route={d.working.ROUTE} />}
            {tab === 'BOM' && <BomTab spec={spec} specRow={d.working.SPEC} bom={d.working.BOM} flow={d.itemFlow} route={d.working.ROUTE} canEdit={can('JSS_PREPARE')} onSaved={st.reload} />}
            {tab === 'MDS' && <MdsTab spec={spec} canEdit={can('JSS_PREPARE')} onSaved={st.reload} />}
          </div>
        </V2Panel>
        <V2Panel title="Revision history" sub="Approvals, revisions and superseded versions">
          <Table rows={d.history} empty="No history yet." cols={[
            { label: 'When', render: (r) => String(r.ts || '').replace('T', ' ').slice(0, 16) },
            { label: 'Version / tab', key: 'entity_id' }, { label: 'Action', key: 'action' }, { label: 'By', key: 'actor' },
            { label: 'From → to', render: (r) => r.from_state || r.to_state ? `${r.from_state || '—'} → ${r.to_state || '—'}` : '' },
            { label: 'Remarks / changes', render: (r) => { try {
              const x = JSON.parse(r.details || 'null');
              if (!x) return '';
              const ch = (x.changes || []).slice(0, 6).map((c) => `${c.field}: ${c.from ?? '—'} → ${c.to ?? '—'}`);
              return <>{x.remarks || x.note || ''}{ch.length > 0 && <div className="v6-muted">{ch.join(' · ')}{(x.changes || []).length > 6 ? ` · +${x.changes.length - 6} more` : ''}</div>}</>;
            } catch { return ''; } } }]} />
        </V2Panel>
        <Confirm open={!!dlg} busy={act.busy} danger={dlg && dlg.action === 'reject'}
          title={dlg ? `${dlg.action === 'approve' ? 'Approve' : dlg.action === 'reject' ? 'Reject' : 'Submit'} ${TAB_LABEL[dlg.tab]} of ${spec}` : ''}
          confirmLabel={dlg ? (dlg.action === 'approve' ? 'Approve' : dlg.action === 'reject' ? 'Reject' : 'Submit') : ''}
          disabled={dlg && dlg.action === 'reject' && !remarks.trim()}
          onConfirm={decide} onClose={() => { setDlg(null); setRemarks(''); }}>
          {dlg && dlg.action === 'approve' && <p className="v6-muted">The content shown is frozen into version {latest && latest.versionNo}. Later edits open a new version that needs approval again.</p>}
          <Field label={dlg && dlg.action === 'reject' ? 'Reason (required)' : 'Remarks'}>
            <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} aria-label="Remarks" />
          </Field>
        </Confirm>
      </>)}
    </Loading>
  );
}

function ApprovalLine({ row }) {
  return (
    <div className="v6-muted" style={{ marginBottom: 10 }}>
      <Status value={row.status} />
      {row.preparedBy && <> · submitted by <b>{row.preparedBy}</b></>}
      {row.decidedBy && <> · {row.status === 'REJECTED' ? 'rejected' : 'approved'} by <b>{row.decidedBy}</b>{row.decidedRole ? ` (${row.decidedRole})` : ''} {String(row.decidedAt || '').replace('T', ' ').slice(0, 16)}</>}
      {row.remarks && <> · “{row.remarks}”</>}
    </div>
  );
}

function SpecTab({ spec }) {
  const entries = Object.entries(spec || {}).filter(([k, v]) => !HIDE_SPEC.has(k) && v !== '' && v !== null && typeof v !== 'object');
  if (!entries.length) return <div className="v6-empty">No specification recorded.</div>;
  return (
    <div className="v6-form">
      {entries.map(([k, v]) => <div key={k} className="v6-kv" style={{ display: 'block' }}><span>{k.replace(/([A-Z])/g, ' $1').toLowerCase()}</span><div><b>{String(v)}</b></div></div>)}
    </div>
  );
}

function RouteTab({ route }) {
  if (!route || !route.routeId) return <V2Note>No route is selected for this JSS. QC selects it in the JSS editor (Route and BOM).</V2Note>;
  const deps = Object.fromEntries((route.dependencies || []).map((d) => [d.seq, d.dependsOn]));
  const name = (seq) => (route.stages.find((s) => s.seq === seq) || {}).departmentName || seq;
  return (<>
    <div className="v6-steps" style={{ marginBottom: 10 }}>
      <b>{route.routeName}</b>
      {route.stages.map((s) => <span key={s.seq} className="step">{s.seq}. {s.departmentName}{s.optionCode && <b className="v6-opt-code" style={{ marginLeft: 6 }}>{s.optionCode}</b>} <small className="v6-muted">{s.optionName || s.operationKey}</small></span>)}
    </div>
    <Table rows={route.stages} cols={[
      { label: 'Seq', key: 'seq' }, { label: 'Operation key', key: 'operationKey' }, { label: 'Operation', key: 'departmentName' },
      { label: 'Route option', render: (s) => (s.optionCode ? `${s.optionCode} ${s.optionName || ''}` : '—') },
      { label: 'Depends on', render: (s) => (deps[s.seq] || []).map(name).join(' + ') || (s.seq === route.stages[0].seq ? 'None (first operation)' : 'None — starts alongside the others') },
      { label: 'Eligible machines', render: (s) => route.machines.filter((m) => m.departmentId === s.departmentId && (m.stageSeq == null || m.stageSeq === s.seq) && m.eligible)
        .map((m) => `${m.machineCode}${m.speed ? ` (${m.speed} ${m.speedUom || ''})` : ''}`).join(', ') || '—' }]} />
    {route.jobSetupMin != null && <p className="v6-muted">Job setup time: {route.jobSetupMin} min</p>}
  </>);
}

const RULES = ['', 'WHOLE_ROLL', 'PER_UNIT', 'PER_METRE', 'AS_ISSUED'];

function BomTab({ spec, specRow, bom, flow, route, canEdit, onSaved }) {
  const [edit, setEdit] = useState(null);
  const act = useAction();
  const key = (l) => `${l.departmentId}|${l.stageSeq ?? ''}|${l.itemId}`;
  // 10.12: only the rules are sent. Re-sending the whole BOM (as this used to) re-checked
  // every quantity too, so one odd line elsewhere on the BOM stopped the rules being
  // saved with an error about something this screen does not even show — and the Plan
  // login, which prepares JSS tabs, was refused the BOM write outright.
  async function save() {
    const lines = ((bom && bom.lines) || []).map((l) => {
      const e = edit[key(l)] || {};
      return { departmentId: l.departmentId, itemId: l.itemId, stageSeq: l.stageSeq ?? null,
        conversionFactor: e.conversionFactor === '' ? null : e.conversionFactor, conversionUom: e.conversionUom || null,
        consumptionRule: e.consumptionRule || null, outputToStageSeq: e.outputToStageSeq === '' || e.outputToStageSeq == null ? null : Number(e.outputToStageSeq) };
    });
    const r = await act.run(() => v6.saveBomRules(spec, lines), 'BOM rules saved. Tab 3 needs approval for this version.');
    if (r) { setEdit(null); onSaved(); }
  }
  if (edit) {
    const set = (l, k, v) => setEdit((x) => ({ ...x, [key(l)]: { ...x[key(l)], [k]: v } }));
    return (<>
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <p className="v6-muted">Enter only factors and rules the client has approved. Quantities and items are edited in the JSS editor (Route and BOM).</p>
      <Table rows={(bom && bom.lines) || []} cols={[
        { label: 'Operation', render: (l) => `${l.stageSeq ?? ''} ${l.departmentName}` }, { label: 'Item', key: 'itemCode' },
        { label: 'Conversion factor', render: (l) => <input className="v6-cell" aria-label={`Conversion factor ${l.itemCode}`} value={(edit[key(l)] || {}).conversionFactor ?? ''} onChange={(e) => set(l, 'conversionFactor', e.target.value)} /> },
        { label: 'Factor unit', render: (l) => <input className="v6-cell" aria-label={`Factor unit ${l.itemCode}`} value={(edit[key(l)] || {}).conversionUom ?? ''} onChange={(e) => set(l, 'conversionUom', e.target.value)} /> },
        { label: 'Consumption rule', render: (l) => <select aria-label={`Consumption rule ${l.itemCode}`} value={(edit[key(l)] || {}).consumptionRule ?? ''} onChange={(e) => set(l, 'consumptionRule', e.target.value)}>
          {RULES.map((r) => <option key={r} value={r}>{r ? r.replace('_', ' ').toLowerCase() : '—'}</option>)}</select> },
        { label: 'Output to operation', render: (l) => <select aria-label={`Output to operation ${l.itemCode}`} value={(edit[key(l)] || {}).outputToStageSeq ?? ''} onChange={(e) => set(l, 'outputToStageSeq', e.target.value)}>
          <option value="">—</option>{((route && route.stages) || []).map((s) => <option key={s.seq} value={s.seq}>{s.seq}. {s.departmentName}</option>)}</select> }]} />
      <div className="v6-row" style={{ marginTop: 8 }}><button className="btn btn-s" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-g" disabled={act.busy} onClick={save}>Save BOM rules</button></div>
      <SpecReference spec={specRow} />
    </>);
  }
  return (<>
    {canEdit && (bom && bom.lines && bom.lines.length > 0) && <div className="v6-row" style={{ justifyContent: 'flex-end' }}>
      <button className="btn btn-s" onClick={() => setEdit(Object.fromEntries(bom.lines.map((l) => [key(l), { conversionFactor: l.conversionFactor ?? '', conversionUom: l.conversionUom ?? '', consumptionRule: l.consumptionRule ?? '', outputToStageSeq: l.outputToStageSeq ?? '' }])))}>✎ Edit conversion & consumption rules</button></div>}
    <p className="v6-muted">Quantities per {num(bom && bom.baseQty)} {(bom && bom.baseUom) || 'units'} of output, by route operation.</p>
    {/* Client note 28.12: each operation also takes the item the operation before it made. */}
    <Table rows={withFlowRows(bom && bom.lines, route && route.stages, flow)} empty="No BOM lines. QC maintains them in the JSS editor (Route and BOM)." cols={[
      { label: 'Operation', render: (l) => <>{l.stageSeq ?? ''} {l.departmentName}{l.makes && <div className="v6-muted">makes <b>{l.makes}</b></div>}</> },
      { label: 'Item', render: (l) => (l.fromPrevious ? <b className="item-flow-code">{l.itemCode}</b> : l.itemCode) },
      { label: 'Material', render: (l) => (l.fromPrevious ? <span className="v6-muted">Output of the previous operation (automatic)</span> : (l.itemName ?? '—')) },
      { label: 'Qty per base', key: 'qtyPerBase' }, { label: 'UOM', key: 'uom' },
      { label: 'Approved conversion', render: (l) => l.conversionFactor ? `${l.conversionFactor} ${l.conversionUom || ''}` : '—' },
      { label: 'Consumption rule', render: (l) => l.consumptionRule ? l.consumptionRule.replace('_', ' ').toLowerCase() : '—' },
      { label: 'Output to operation', render: (l) => l.outputToStageSeq ?? '—' }]} />
      {/* Client 15.12: the specification below the BOM, for reference only. */}
      <SpecReference spec={specRow} />
  </>);
}

/** Tab 4: machine-specific targets, laid out by the machine's own template. */
function MdsTab({ spec, canEdit, onSaved }) {
  const st = useLoad(() => v6.jssMds(spec), [spec]);
  const [sel, setSel] = useState(null);
  const ops = (st.data && st.data.operations) || [];
  const pairs = ops.flatMap((o) => o.machines.map((m) => ({ op: o, m })));
  const cur = sel && pairs.find((p) => p.op.seq === sel.seq && p.m.machineId === sel.machineId) || pairs[0];
  return (
    <Loading state={st}>
      <V2Note>
        <b>What is the Machine Data Sheet?</b> It is the machine's setting sheet for this job — the target values the operator
        sets on each machine (film and roll width, print repeat, tensions, lay-on pressure, solvent ratios, heating temperatures and,
        for printing, the ink / anilox / viscosity of every station). It is printed on the job card of each production order.
        It does <b>not</b> hold setup time or speed — those stay in the JSS editor. Enter it once per operation and machine,
        then submit Tab 4; it is only needed before production orders are released from Operations.
      </V2Note>
      {!pairs.length ? <V2Note>The route has no eligible machines yet — approve the route with its machines first.</V2Note> : (<>
        <div className="v6-row" style={{ marginBottom: 10 }}>
          <Field label="Operation · machine">
            <select aria-label="Operation and machine" value={cur ? `${cur.op.seq}|${cur.m.machineId}` : ''}
              onChange={(e) => { const [s, m] = e.target.value.split('|'); setSel({ seq: Number(s), machineId: Number(m) }); }}>
              {pairs.map((p) => <option key={`${p.op.seq}|${p.m.machineId}`} value={`${p.op.seq}|${p.m.machineId}`}>
                {p.op.seq}. {p.op.departmentName} · {p.m.machineCode} {p.m.values ? '✓' : ''}</option>)}
            </select>
          </Field>
        </div>
        {cur && <MdsEditor key={`${cur.op.seq}|${cur.m.machineId}`} spec={spec} op={cur.op} m={cur.m} canEdit={canEdit} onSaved={() => { st.reload(); onSaved(); }} />}
      </>)}
    </Loading>
  );
}

function MdsEditor({ spec, op, m, canEdit, onSaved }) {
  const t = m.template;
  const [vals, setVals] = useState(m.values || {});
  const act = useAction();
  if (!t) return <V2Note>No machine document template matches {op.operationKey} on {m.machineCode}. The Super Admin sets one up under Routes &amp; Operations → Templates.</V2Note>;
  const schema = t.fieldSchema || {};
  const set = (k, v) => setVals((x) => ({ ...x, [k]: v }));
  const st = schema.stations;
  return (<>
    <div className="v6-between" style={{ marginBottom: 8 }}>
      <div className="v6-muted">Template <b>{t.templateCode}</b> r{t.revision} · {t.name} · <Status value={t.approvalStatus} /></div>
      {canEdit && <button className="btn btn-g" disabled={act.busy} onClick={async () => { const r = await act.run(() => v6.saveMds(spec, op.seq, m.machineId, vals), 'Machine setup saved. Tab 4 needs approval for this version.'); if (r) onSaved(); }}>Save machine setup</button>}
    </div>
    {t.approvalStatus !== 'APPROVED' && (
      <V2Note>This machine's sheet layout (template <b>{t.templateCode}</b>) is still a <b>DRAFT</b>. Values can be entered and saved now,
        but Tab 4 can only be approved after the Super Admin approves the template once, under Routes &amp; Operations → Machine document templates.</V2Note>
    )}
    <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
    {(schema.sections || []).map((s) => (
      <div key={s.key} style={{ marginBottom: 12 }}>
        <h3 style={{ fontSize: 13, margin: '6px 0' }}>{s.title}</h3>
        <div className="v6-form">
          {s.fields.map((f) => (
            <Field key={f.key} label={`${f.label}${f.unit ? ` (${f.unit})` : ''}`}>
              <input aria-label={f.label} value={vals[`${s.key}.${f.key}`] || ''} readOnly={!canEdit} onChange={(e) => set(`${s.key}.${f.key}`, e.target.value)} />
            </Field>
          ))}
        </div>
      </div>
    ))}
    {st && st.count > 0 && (
      <div className="v6-wrap">
        <h3 style={{ fontSize: 13, margin: '6px 0' }}>Print stations · {st.count}</h3>
        <table className="v6-table">
          <thead><tr><th>Parameter</th>{Array.from({ length: st.count }, (_, i) => <th key={i}>Station {i + 1}<div className="v6-muted">{(st.kinds || [])[i]}</div></th>)}</tr></thead>
          <tbody>{(st.params || []).map((p) => (
            <tr key={p.key}><td><b>{p.label}</b></td>{Array.from({ length: st.count }, (_, i) => (
              <td key={i}><input className="v6-cell" aria-label={`${p.label} station ${i + 1}`} value={vals[`station.${i + 1}.${p.key}`] || ''} readOnly={!canEdit}
                onChange={(e) => set(`station.${i + 1}.${p.key}`, e.target.value)} /></td>))}</tr>))}</tbody>
        </table>
      </div>
    )}
  </>);
}
