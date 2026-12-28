// Routes & operations (administration): operation keys and prerequisites per route,
// the machine document template registry, and who may perform each V6 action.
import { useState } from 'react';
import { V2Page, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function RoutesOps() {
  const { role } = useAuth();
  const [tab, setTab] = useState('routes');
  const admin = role === 'superadmin';
  return (
    <V2Page crumb="BLOOMFLEX / ROUTES & OPERATIONS" title="Routes, operations & templates"
      subtitle="Unique route ids, operation keys and prerequisites; machine document templates; permissions for every V6 action.">
      <div className="v6-tabs" role="tablist">
        {[['routes', 'Routes & dependencies'], ['templates', 'Machine document templates'], ['perms', 'Permissions']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={'v6-tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>{l}</button>))}
      </div>
      {tab === 'routes' && <RoutesTab admin={admin} />}
      {tab === 'templates' && <TemplatesTab admin={admin} />}
      {tab === 'perms' && <PermsTab admin={admin} />}
    </V2Page>
  );
}

function RoutesTab({ admin }) {
  const st = useLoad(() => v6.routes(), []);
  const [sel, setSel] = useState(null);
  const [deps, setDeps] = useState({});
  const act = useAction();
  const r = (st.data || []).find((x) => x.id === sel) || (st.data || [])[0];
  function pick(x) {
    setSel(x.id);
    setDeps(Object.fromEntries(x.dependencies.map((d) => [d.seq, d.dependsOn])));
  }
  const cur = r && (sel === r.id ? deps : Object.fromEntries(r.dependencies.map((d) => [d.seq, d.dependsOn])));
  const locked = r && r.livePos > 0;
  return (
    <div className="v6-grid12">
      <V2Panel title="Route library">
        <div style={{ padding: 10 }}>
          <Loading state={st}>
            {(st.data || []).map((x) => (
              <button key={x.id} className={'v6-pick' + (r && x.id === r.id ? ' active' : '')} onClick={() => pick(x)}>
                <b>R{x.id} · {x.name}</b><small>{x.stages.map((s) => s.departmentName).join(' → ')}</small>
                <small>{x.jssCount} JSS · {x.declared ? 'prerequisites declared' : 'sequential'}{x.livePos ? ` · ${x.livePos} live production orders` : ''}</small>
              </button>))}
          </Loading>
        </div>
      </V2Panel>
      {r && <V2Panel title={`Route R${r.id} · ${r.name}`} sub="Independent operations may overlap; an operation waits for all its prerequisites."
        right={admin && !locked ? <button className="btn btn-g" disabled={act.busy || sel !== r.id} onClick={async () => {
          const body = r.stages.map((s) => ({ seq: s.seq, dependsOn: cur[s.seq] || [] }));
          const res = await act.run(() => v6.setDependencies(r.id, body), 'Dependencies saved. JSS on this route need their Route tab approved again.');
          if (res) st.reload();
        }}>Save dependencies</button> : null}>
        <div style={{ padding: 12 }}>
          <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
          {locked && <V2Note>This route has production orders in progress — create a new route for a revised sequence.</V2Note>}
          {admin && !locked && sel !== r.id && <V2Note tone="blue">Pick the route in the list to edit it.</V2Note>}
          <Table rows={r.stages} cols={[
            { label: 'Seq', key: 'seq' },
            { label: 'Operation key', render: (s) => admin && !locked ? <OpKey routeId={r.id} s={s} onSaved={st.reload} /> : s.operationKey },
            { label: 'Operation', key: 'departmentName' },
            { label: 'Handoff after prerequisites (min)', render: (s) => admin && !locked ? <Handoff routeId={r.id} s={s} onSaved={st.reload} /> : (s.handoffMin || '—') },
            { label: 'Must wait for', render: (s) => (
              <div className="v6-row">{r.stages.filter((o) => o.seq !== s.seq).map((o) => (
                <label key={o.seq} className="v6-muted"><input type="checkbox" disabled={!admin || locked || sel !== r.id}
                  checked={(cur[s.seq] || []).includes(o.seq)}
                  onChange={(e) => setDeps((d) => ({ ...d, [s.seq]: e.target.checked ? [...(d[s.seq] || []), o.seq] : (d[s.seq] || []).filter((x) => x !== o.seq) }))} /> {o.departmentName}</label>))}</div>) }]} />
        </div>
      </V2Panel>}
    </div>
  );
}

/** QC hold / transfer time this operation waits after its prerequisites finish. */
function Handoff({ routeId, s, onSaved }) {
  const [v, setV] = useState(String(s.handoffMin || ''));
  const act = useAction();
  return (
    <div className="v6-row">
      <input className="v6-cell" style={{ width: 70 }} type="number" min="0" aria-label={`Handoff minutes ${s.seq}`} value={v} onChange={(e) => setV(e.target.value)} />
      {v !== String(s.handoffMin || '') && <button className="btn btn-s" disabled={act.busy} onClick={async () => { const r = await act.run(() => v6.setHandoff(routeId, s.seq, v === '' ? null : Number(v))); if (r) onSaved(); }}>Save</button>}
      {act.msg && act.msg.err && <span className="v6-muted" role="alert">{act.msg.text}</span>}
    </div>
  );
}

function OpKey({ routeId, s, onSaved }) {
  const [v, setV] = useState(s.operationKey);
  const act = useAction();
  return (
    <div className="v6-row">
      <input className="v6-cell" style={{ width: 130 }} aria-label={`Operation key ${s.seq}`} value={v} onChange={(e) => setV(e.target.value.toUpperCase())} />
      {v !== s.operationKey && <button className="btn btn-s" disabled={act.busy} onClick={async () => { const r = await act.run(() => v6.setOperationKey(routeId, s.seq, v)); if (r) onSaved(); }}>Save</button>}
      {act.msg && act.msg.err && <span className="v6-muted" role="alert">{act.msg.text}</span>}
    </div>
  );
}

function TemplatesTab({ admin }) {
  const { can } = usePerms();
  const st = useLoad(() => v6.templates(), []);
  const act = useAction();
  const [edit, setEdit] = useState(null);
  const [text, setText] = useState('');
  const [approve, setApprove] = useState(null);
  return (<>
    <V2Note>Each template describes one machine format (CI Flexo, Miyakoshi MK offset, Thallo offset, MAP, pouching, generic, travel card). Documents print only from an approved template. A template applies to machines whose machine type matches (Master Data → Machines).</V2Note>
    <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
    <V2Panel title="Template registry">
      <Loading state={st}>
        <Table rows={st.data} rowKey={(t) => t.id} cols={[
          { label: 'Template', render: (t) => <b>{t.templateCode}</b> }, { label: 'Rev', key: 'revision' }, { label: 'Name', key: 'name' }, { label: 'Type', key: 'documentType' },
          { label: 'Operation', key: 'operationKey' }, { label: 'Machine type', render: (t) => t.machineType || (t.machineId ? `machine #${t.machineId}` : 'any') },
          { label: 'Layout', key: 'printLayoutId' }, { label: 'Stations / ink keys', render: (t) => `${(t.fieldSchema.stations || {}).count || 0} / ${t.fieldSchema.inkKeys || 0}` },
          { label: 'Status', render: (t) => <Status value={t.approvalStatus} /> },
          { label: '', render: (t) => <div className="v6-row">
            {admin && t.approvalStatus !== 'RETIRED' && <button className="btn btn-s" onClick={() => { setEdit(t); setText(JSON.stringify({ name: t.name, operationKey: t.operationKey, machineType: t.machineType || '', printLayoutId: t.printLayoutId, fieldSchema: t.fieldSchema }, null, 2)); }}>New revision</button>}
            {can('TEMPLATE_APPROVE') && t.approvalStatus === 'DRAFT' && <button className="btn btn-g" onClick={() => setApprove(t)}>Approve</button>}</div> }]} />
      </Loading>
    </V2Panel>
    <Confirm open={!!approve} title={approve ? `Approve ${approve.templateCode} r${approve.revision}` : ''} busy={act.busy} confirmLabel="Approve template" onClose={() => setApprove(null)}
      onConfirm={async () => { const r = await act.run(() => v6.approveTemplate(approve.id), 'Template approved.'); if (r) { setApprove(null); st.reload(); } }}>
      <p>Approve only after the field list and print layout are signed off. The previous approved revision is retired; production orders already released keep the revision they were released with.</p>
    </Confirm>
    <Confirm open={!!edit} title={edit ? `New draft revision of ${edit.templateCode}` : ''} busy={act.busy} confirmLabel="Save draft revision" onClose={() => setEdit(null)}
      onConfirm={async () => {
        let body;
        try { body = JSON.parse(text); } catch { act.setMsg({ err: true, text: 'The template is not valid JSON.' }); return; }
        const r = await act.run(() => v6.saveTemplate(edit.templateCode, body), 'Draft revision saved — approve it to use it.');
        if (r) { setEdit(null); st.reload(); }
      }}>
      <Field label="Sections, stations, ink keys and production-sheet columns"><textarea rows={18} style={{ fontFamily: 'monospace', fontSize: 11 }} aria-label="Template definition" value={text} onChange={(e) => setText(e.target.value)} /></Field>
    </Confirm>
  </>);
}

const ROLES = ['qc', 'jss', 'planner', 'ppc', 'pm', 'plan', 'plant', 'mis', 'stores', 'dispatch', 'account', 'padmin', 'user', 'u1', 'u2'];

function PermsTab({ admin }) {
  const st = useLoad(() => v6.permissions(), []);
  const act = useAction();
  return (<>
    <V2Note tone="blue">The Super Admin always holds every permission. Changes apply immediately and are recorded in the audit trail.</V2Note>
    <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
    <V2Panel title="Who may do what">
      <Loading state={st}>
        <div className="v6-wrap"><table className="v6-table">
          <thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r}>{r}</th>)}</tr></thead>
          <tbody>{(st.data || []).map((p) => (
            <tr key={p.key}><td><b>{p.label}</b><div className="v6-muted">{p.key}</div></td>
              {ROLES.map((r) => <td key={r}><input type="checkbox" aria-label={`${p.key} ${r}`} disabled={!admin || act.busy} checked={p.roles.includes(r)}
                onChange={async (e) => {
                  const roles = p.roles.filter((x) => x !== 'superadmin' && x !== r).concat(e.target.checked ? [r] : []);
                  const res = await act.run(() => v6.setPermission(p.key, roles), 'Permission updated.');
                  if (res) st.reload();
                }} /></td>)}</tr>))}</tbody>
        </table></div>
      </Loading>
    </V2Panel>
  </>);
}
