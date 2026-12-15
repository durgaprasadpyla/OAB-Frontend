// 15.12: add a new JSS, or edit one, right on Operations → JSS Master — with the SAME
// form QC adds a spec with and the Super Admin's JSS editor edits one with (SpecFields +
// the Specifications sheet), saved by the same rules (lib/jssRows.js). The JSS master
// (module 2) stays the working copy; the server turns an edit of an approved tab into a
// new version that needs approval again (JssVersionService), so nothing is bypassed.
import { useEffect, useMemo, useState } from 'react';
import { useData } from '../../data.jsx';
import { useAuth } from '../../auth.jsx';
import { masterApi, ordersApi } from '../../api.js';
import { useApi } from '../../lib/useApi.js';
import SpecFields from '../../components/SpecFields.jsx';
import SpecSheet from '../../components/SpecSheet.jsx';
import { ddList } from '../../lib/dropdowns.js';
import { blankLayer, layersOfSpec, layerCountFor } from '../../lib/jssSpec.js';
import { blankSheet, sheetErrors } from '../../lib/specSheet.js';
import { specFor, specKey } from '../../lib/specs.js';
import {
  DISPATCH_FORMS, JSS_STATUSES, nextSpecOf, newSpecMissing, newSpecRow, editedSpecRow, replaceSpecRow, identityPayload,
} from '../../lib/jssRows.js';
import { Banner, useAction } from './ui.jsx';

/** The logins that may write the JSS master (backend: module 2 write roles). */
export const JSS_WRITERS = ['qc', 'jss', 'superadmin'];

const clone = (o) => JSON.parse(JSON.stringify(o));
const blankForm = () => ({
  group: '', customer: '', subBrand: '', jobName: '', jobType: '',
  layers: [blankLayer(), blankLayer(), blankLayer()],
  gsm: '', filmWidth: '', ups: '', width: '', height: '', gusset: '', pouchWeight: '', qtyPerBag: '',
  dispatchForm: '', status: 'Active', specSheet: blankSheet(), qcRemarks: '',
});

/**
 * @param spec     the JSS code being edited, or '' for a new JSS
 * @param onSaved  (code, message) => void — after the master is written
 * @param onCancel () => void
 */
export default function JssSpecEditor({ spec = '', onSaved, onCancel }) {
  const { mods, save, reloadModule } = useData();
  const { role } = useAuth() || {};
  const jss = useMemo(() => (Array.isArray(mods.jss) ? mods.jss : []), [mods.jss]);
  const customers = Array.isArray(mods.customers) ? mods.customers : [];
  const sales = mods.sales || {};
  const isNew = !spec;
  // the master row every screen reads for this code (one is chosen if it is on two rows)
  const [original] = useState(() => (spec ? specFor(jss, spec) : null));
  const [form, setForm] = useState(() => (original
    ? { ...clone(original), layers: layersOfSpec(original) }
    : blankForm()));
  const act = useAction();

  const itemsApi = useApi('/api/master/items');
  const items = useMemo(() => (Array.isArray(itemsApi.data) ? itemsApi.data : []), [itemsApi.data]);
  const machinesApi = useApi('/api/master/machines');
  const machines = useMemo(() => (Array.isArray(machinesApi.data) ? machinesApi.data : []), [machinesApi.data]);
  const jobTypes = useMemo(() => ddList(sales, 'jobTypes'), [sales]);
  // the Super Admin's dispatch-type master, as QC's form offers it
  const [dispatchTypes, setDispatchTypes] = useState([]);
  useEffect(() => {
    let live = true;
    masterApi.listDispatchTypes().then((d) => { if (live && Array.isArray(d)) setDispatchTypes(d.filter((t) => t.active !== false)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const dispatchOptions = dispatchTypes.length ? dispatchTypes.map((t) => t.name) : DISPATCH_FORMS;
  const nextCode = useMemo(() => nextSpecOf(jss), [jss]);

  const fail = (text) => act.setMsg({ err: true, text });

  async function addNew() {
    const missing = newSpecMissing(form);
    if (missing.length) { fail('Still to choose: ' + missing.join(', ') + '.'); return; }
    const sheetErr = sheetErrors(sales, form.specSheet, machines);
    if (sheetErr.length) { fail(sheetErr.join(' ')); return; }
    const row = newSpecRow(form, sales);
    let code = '';
    // numbered on the server's copy (re-applied once if someone else saved first), so
    // two people can never take one number
    const ok = await act.run(async () => {
      await save('jss', (prev) => {
        const list = Array.isArray(prev) ? prev : [];
        code = nextSpecOf(list);
        const maxSno = list.reduce((m, j) => Math.max(m, Number(j && j.sno) || 0), 0);
        return [...clone(list), { sno: maxSno + 1, spec: code, ...row }];
      }, { retry: true });
      return true;
    });
    if (ok) onSaved(code, `JSS ${code} added. Its four tabs are pending — submit each one for approval when it is ready.`);
  }

  async function saveEdit() {
    const built = editedSpecRow({ ...form, spec: original.spec }, original, sales);
    if (built.error) { fail(built.error); return; }
    const sheetErr = sheetErrors(sales, form.specSheet, machines);
    if (sheetErr.length) { fail(sheetErr.join(' ')); return; }
    let written = null;
    const ok = await act.run(async () => {
      await save('jss', (prev) => {
        const list = Array.isArray(prev) ? prev : [];
        if (!list.some((r) => specKey(r && r.spec) === specKey(original.spec))) {
          throw new Error(`JSS ${original.spec} is no longer in the JSS master — someone removed it.`);
        }
        written = replaceSpecRow(list, original.spec, built.row);
        return written;
      }, { retry: true });
      return true;
    });
    if (!ok) return;
    // the open orders on this spec carry its customer / job name / dispatch form too
    let tail = '';
    try {
      const r = await ordersApi.syncSpecIdentity(identityPayload(written, [original.spec]));
      const n = Number(r && r.updated) || 0;
      if (n > 0) {
        tail = ` ${n} open order row${n === 1 ? '' : 's'} updated.`;
        if (role !== 'jss') { try { await reloadModule('oab'); } catch { /* the board re-reads on its next visit */ } }
      }
    } catch (e) {
      if (![403, 404, 405].includes(e && e.status)) tail = ` ⚠ The open orders were not updated: ${e.message || e}`;
    }
    onSaved(original.spec, `JSS ${original.spec} saved. If its Specifications were already approved, this opens a new version — submit it for approval.${tail}`);
  }

  if (!isNew && !original) {
    return <div className="v6-empty">JSS {spec} is not in the JSS master, so it cannot be edited here.</div>;
  }

  return (
    <div className="jss-inline-editor">
      <SpecFields
        form={form}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        customers={customers}
        jss={jss}
        jobTypes={jobTypes}
        dispatchOptions={dispatchOptions}
        statuses={JSS_STATUSES}
        items={items}
        canAddNew={role === 'superadmin'}
        specCode={isNew ? nextCode : original.spec}
        showStatus
      />
      <div className="ctitle" style={{ marginTop: 10 }}>Specifications</div>
      <SpecSheet sales={sales} layers={(form.layers || []).slice(0, layerCountFor(form.jobType))} sheet={form.specSheet}
        onChange={(sheet) => setForm((f) => ({ ...f, specSheet: sheet }))}
        dispatchForm={form.dispatchForm} machines={machines} idPrefix={isNew ? 'jssnew' : 'jssedit'} />
      <div className="fg" style={{ marginTop: 8 }}>
        <label>QC remarks</label>
        <textarea rows={2} value={form.qcRemarks ?? ''} aria-label="JSS QC remarks"
          onChange={(e) => setForm((f) => ({ ...f, qcRemarks: e.target.value }))} />
      </div>
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <div className="v6-row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
        <button type="button" className="btn btn-s" onClick={onCancel} disabled={act.busy}>Cancel</button>
        {isNew
          ? <button type="button" className="btn btn-g" onClick={addNew} disabled={act.busy}>＋ Add JSS</button>
          : <button type="button" className="btn btn-g" onClick={saveEdit} disabled={act.busy}>💾 Save changes</button>}
      </div>
    </div>
  );
}
