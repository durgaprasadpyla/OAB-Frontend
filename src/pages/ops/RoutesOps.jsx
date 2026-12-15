// Routes & operations (administration): operation keys and prerequisites per route,
// the machine document template registry, and who may perform each V6 action.
import { useMemo, useState } from 'react';
import { V2Page, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, usePerms } from '../../lib/v6.js';
import { masterApi } from '../../api.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function RoutesOps() {
  const { role } = useAuth();
  const [tab, setTab] = useState('routes');
  const admin = role === 'superadmin';
  return (
    <V2Page crumb="BLOOMFLEX / ROUTES & OPERATIONS" title="Routes, operations & templates"
      subtitle="Unique route ids, operation keys and prerequisites; machine document templates; permissions for every V6 action.">
      <div className="v6-tabs" role="tablist">
        {[['routes', 'Routes & dependencies'], ['options', 'Route options'], ['templates', 'Machine document templates'], ['perms', 'Permissions']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={'v6-tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>{l}</button>))}
      </div>
      {tab === 'routes' && <RoutesTab admin={admin} />}
      {tab === 'options' && <OptionsTab admin={admin} />}
      {tab === 'templates' && <TemplatesTab admin={admin} />}
      {tab === 'perms' && <PermsTab admin={admin} />}
    </V2Page>
  );
}

function RoutesTab({ admin }) {
  const st = useLoad(() => v6.routes(), []);
  const opts = useLoad(() => v6.routeOptions(), []);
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
                <b>R{x.id} · {x.name}</b><small>{x.stages.map((s) => s.optionCode ? `${s.optionCode} ${s.departmentName}` : s.departmentName).join(' → ')}</small>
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
            { label: 'Operation', key: 'departmentName' },
            { label: 'Route option', render: (s) => admin && !locked
              ? <StageOption routeId={r.id} s={s} options={opts.data || []} onSaved={st.reload} />
              : (s.optionCode ? <span><b>{s.optionCode}</b> {s.optionName}</span> : <span className="v6-muted">—</span>) },
            { label: 'Operation key', render: (s) => admin && !locked ? <OpKey routeId={r.id} s={s} onSaved={st.reload} /> : s.operationKey },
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

/** Client 15.12: which of the route options (2A PRINT-CI - SOMA …) this step uses. Options of another department cannot be picked. */
function StageOption({ routeId, s, options, onSaved }) {
  const act = useAction();
  const groups = useMemo(() => groupOptions(options.filter((o) => o.active || o.code === s.optionCode)), [options, s.optionCode]);
  const mine = (o) => o.departmentId == null || o.departmentId === s.departmentId;
  return (
    <div className="v6-row">
      <select className="v6-cell v6-opt-select" aria-label={`Route option ${s.seq}`} value={s.optionCode || ''} disabled={act.busy}
        onChange={async (e) => { const r = await act.run(() => v6.setStageOption(routeId, s.seq, e.target.value)); if (r) onSaved(); }}>
        <option value="">— none ({s.departmentName}) —</option>
        {groups.map((g) => (
          <optgroup key={g.no} label={`${g.no} · ${g.name}`}>
            {g.options.map((o) => <option key={o.code} value={o.code} disabled={!mine(o)}>
              {o.code} {o.name}{mine(o) ? '' : ` (${o.departmentName})`}</option>)}
          </optgroup>))}
      </select>
      {act.msg && act.msg.err && <span className="v6-err" role="alert">{act.msg.text}</span>}
    </div>
  );
}

function groupOptions(list) {
  const by = new Map();
  for (const o of list) {
    if (!by.has(o.groupNo)) by.set(o.groupNo, { no: o.groupNo, name: o.groupName, options: [] });
    by.get(o.groupNo).options.push(o);
  }
  return [...by.values()].sort((a, b) => a.no - b.no);
}

const cap = (t) => String(t || '').charAt(0) + String(t || '').slice(1).toLowerCase();

/** Client 15.12: the route options master — 1A BLOWN - A … 10D PACK - LAB/SLV-BOX. */
function OptionsTab({ admin }) {
  const st = useLoad(() => v6.routeOptions(), []);
  const depts = useLoad(() => masterApi.listDepartments(), []);
  const machines = useLoad(() => masterApi.listMachines(), []);
  const act = useAction();
  const [edit, setEdit] = useState(null);   // { mode: 'add' | 'edit', ...fields }
  const [q, setQ] = useState('');
  const prod = (Array.isArray(depts.data) ? depts.data : []).filter((d) => d.active !== false && (d.scope || 'PRODUCTION') !== 'HR' && !d.hrOnly);
  const mlist = Array.isArray(machines.data) ? machines.data : [];
  const rows = (st.data || []).filter((o) => !q || `${o.code} ${o.name} ${o.groupName} ${o.departmentName || ''}`.toLowerCase().includes(q.toLowerCase()));
  const groups = groupOptions(rows);
  const all = st.data || [];
  const unlinked = all.filter((o) => o.active && o.departmentId == null).length;
  const isNewGroup = edit && edit.mode === 'add' && /^\d+/.test(edit.code || '') && !all.some((o) => String(o.groupNo) === (edit.code.match(/^\d+/) || [])[0]);
  async function save() {
    const body = { name: edit.name, departmentId: edit.departmentId ? Number(edit.departmentId) : null, machineId: edit.machineId ? Number(edit.machineId) : null };
    const res = edit.mode === 'add'
      ? await act.run(() => v6.addRouteOption({ ...body, code: edit.code, groupName: edit.groupName }), `Option ${edit.code.toUpperCase()} added.`)
      : await act.run(() => v6.saveRouteOption(edit.code, { ...body, active: edit.active }), `Option ${edit.code} saved.`);
    if (res) { setEdit(null); st.reload(); }
  }
  async function toggle(o) {
    const res = await act.run(() => v6.saveRouteOption(o.code, { active: !o.active }), o.active ? `${o.code} switched off — it can no longer be picked on a route.` : `${o.code} can be picked again.`);
    if (res) st.reload();
  }
  return (<>
    <V2Note tone="blue">The route options are the client's list of how each operation is done (2A PRINT-CI - SOMA, 3B LAMI - LESS …). Each route step picks one. Every option has its own operation key, so it can have its own machine data sheet; until it has one, the department's template is used.</V2Note>
    <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
    {admin && unlinked > 0 && <V2Note>{unlinked} option{unlinked === 1 ? ' is' : 's are'} not linked to a department yet (no matching department was found). Link them so a route step can only pick an option of its own department.</V2Note>}
    <div className="v6-row v6-opt-bar">
      <input className="v6-cell" style={{ width: 260 }} placeholder="Search code, name or department" aria-label="Search route options" value={q} onChange={(e) => setQ(e.target.value)} />
      <span className="v6-muted">{all.filter((o) => o.active).length} active of {all.length}</span>
      {admin && <button className="btn btn-g" style={{ marginLeft: 'auto' }} onClick={() => setEdit({ mode: 'add', code: '', groupName: '', name: '', departmentId: '', machineId: '' })}>＋ Add option</button>}
    </div>
    <Loading state={st}>
      {groups.length === 0 ? <div className="v6-empty">No option matches “{q}”.</div> : (
        <div className="v6-opt-groups">
          {groups.map((g) => (
            <V2Panel key={g.no} title={`${g.no} · ${cap(g.name)}`} sub={`${g.options.length} option${g.options.length === 1 ? '' : 's'}`}>
              <table className="v6-table v6-opt-table">
                <thead><tr><th>Code</th><th>Option</th><th>Department / machine</th><th>On routes</th>{admin && <th />}</tr></thead>
                <tbody>{g.options.map((o) => (
                  <tr key={o.code} className={o.active ? '' : 'v6-opt-off'}>
                    <td><span className="v6-opt-code">{o.code}</span></td>
                    <td><b>{o.name}</b>{!o.active && <div className="v6-muted">switched off</div>}</td>
                    <td>{o.departmentName || <span className="v6-warn-text">not linked</span>}{o.machineName && <div className="v6-muted">{o.machineName}</div>}</td>
                    <td>{o.routeSteps ? `${o.routeSteps} step${o.routeSteps === 1 ? '' : 's'}` : <span className="v6-muted">—</span>}</td>
                    {admin && <td className="v6-opt-act">
                      <button className="btn btn-s" onClick={() => setEdit({ mode: 'edit', code: o.code, name: o.name, departmentId: o.departmentId ?? '', machineId: o.machineId ?? '', active: o.active })}>Edit</button>
                      <button className="btn btn-s" disabled={act.busy} onClick={() => toggle(o)}>{o.active ? 'Switch off' : 'Switch on'}</button>
                    </td>}
                  </tr>))}</tbody>
              </table>
            </V2Panel>))}
        </div>)}
    </Loading>
    <Confirm open={!!edit} title={!edit ? '' : edit.mode === 'add' ? 'Add a route option' : `Edit option ${edit.code}`} busy={act.busy}
      confirmLabel={edit && edit.mode === 'add' ? 'Add option' : 'Save option'} onClose={() => setEdit(null)} onConfirm={save}
      disabled={!edit || !String(edit.name || '').trim() || (edit.mode === 'add' && !/^\d{1,2}[A-Za-z]$/.test(edit.code || '')) || (isNewGroup && !String(edit.groupName || '').trim())}>
      {edit && <div className="v6-form v6-form-2">
        {edit.mode === 'add' && <Field label="Code" hint="Group number and a letter, e.g. 9A or 2E"><input aria-label="Option code" value={edit.code} maxLength={3}
          onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /></Field>}
        {edit.mode === 'add' && <Field label="Group" hint={isNewGroup ? 'A new group — give its name' : 'Taken from the code'}>
          <input aria-label="Group name" disabled={!isNewGroup} value={isNewGroup ? edit.groupName : (all.find((o) => String(o.groupNo) === ((edit.code || '').match(/^\d+/) || [])[0]) || {}).groupName || ''}
            placeholder="e.g. COATING" onChange={(e) => setEdit({ ...edit, groupName: e.target.value.toUpperCase() })} /></Field>}
        <Field label="Option name"><input aria-label="Option name" value={edit.name} placeholder="e.g. PRINT-OF - BRAVO" onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
        <Field label="Department" hint="A route step can only pick options of its own department">
          <select aria-label="Option department" value={edit.departmentId} onChange={(e) => setEdit({ ...edit, departmentId: e.target.value, machineId: '' })}>
            <option value="">— not linked —</option>
            {prod.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select></Field>
        <Field label="Machine (optional)">
          <select aria-label="Option machine" value={edit.machineId} onChange={(e) => setEdit({ ...edit, machineId: e.target.value })}>
            <option value="">— any machine of the department —</option>
            {mlist.filter((m) => m.active !== false && (!edit.departmentId || m.departmentId === Number(edit.departmentId))).map((m) => <option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}
          </select></Field>
      </div>}
    </Confirm>
  </>);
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
