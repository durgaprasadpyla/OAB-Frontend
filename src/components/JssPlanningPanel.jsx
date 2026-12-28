import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useData } from '../data.jsx';
import { specFor } from '../lib/specs.js';
import { masterApi, jssApi, bomApi } from '../api.js';
import { bomUOM } from '../lib/bom.js';
import { calcMetres, calcKg } from '../lib/calc.js';
import { groupOptions, specGroup } from '../lib/master.js';
import SpecReference from './SpecReference.jsx';
import ItemFlowNote from './ItemFlowNote.jsx';
import { boughtItems } from '../lib/productionItems.js';

// QC JSS planning (Stage 3): pick a JSS spec — its Dispatch Form comes FROM the
// JSS itself (Issues 1.0 #1, no manual dropdown), which reveals the form's routes
// to pick by radio; assign eligible machines per department (multiple, with a
// per-machine speed UNIT + speed + setup + changeover, Issues 1.0 #3) and build
// the department-wise BOM whose base UOM is auto-picked from the dispatch form
// (Issues 1.0 #2). All server-backed via /api/jss/** and /api/bom/**.

const numOr = (v, d) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));

// Issues 1.0 #2: the base UOM choices; auto-picked via bomUOM(dispatchForm).
const BASE_UOMS = ['Pouches', 'Pieces', 'Kgs', 'Mtrs', 'Pcs'];
// Issues 1.0 #3: default speed unit by department — pouching, shrink sleeves,
// die punching and packing count pieces; every other operation runs in metres.
const deptSpeedUnit = (name) => (/pouch|sleeve|punch|pack/i.test(String(name || '')) ? 'pcs/min' : 'm/min');

export default function JssPlanningPanel() {
  const { mods } = useData();
  const specs = Array.isArray(mods.jss) ? mods.jss : [];
  const customers = Array.isArray(mods.customers) ? mods.customers : [];

  const [master, setMaster] = useState({ departments: [], machines: [], dispatchTypes: [], routes: [], items: [] });
  const [spec, setSpec] = useState('');
  const [specText, setSpecText] = useState('');   // what the QC typed in the picker
  const [jss, setJss] = useState(null);   // { config, routeDepartments, machines }
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  // Issues 02.11: keyed by ROUTE STAGE and machine ("3:12") — a route that laminates
  // twice picks each lamination's machine on its own
  const [mSel, setMSel] = useState({});    // { ['seq:machineId']: { eligible, speed, changeover } }
  const [baseQty, setBaseQty] = useState('1');
  const [baseUom, setBaseUom] = useState('');
  const [lines, setLines] = useState([]);  // [{ departmentId, stageSeq, itemId, qtyPerBase, uom, search }]
  const [setupMin, setSetupMin] = useState('');   // §22: QC-communicated job setup time
  const [deptFil, setDeptFil] = useState('all');  // stage filter for the machines card
  // Issues 2.0: the visible JSS list and its group / customer / status / number filters.
  const [fGroup, setFGroup] = useState('');
  const [fCust, setFCust] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fSpec, setFSpec] = useState('');

  useEffect(() => {
    (async () => {
      // Issues 1.0 #4: refresh the normalized items from the Padmin catalogue first,
      // so the departments tagged on the P Dashboard item master reach the BOM picker.
      // Best-effort — a role without the sync grant still gets the current list.
      try { await masterApi.syncItemsFromPurchase(); } catch { /* read-only fallback */ }
      try {
        const [departments, machines, dispatchTypes, routes, items] = await Promise.all([
          masterApi.listDepartments(), masterApi.listMachines(), masterApi.listDispatchTypes(),
          masterApi.listRoutes(), masterApi.listItems(),
        ]);
        // the output of an operation is taken automatically by the next one — it is not a BOM choice
        setMaster({ departments, machines, dispatchTypes, routes, items: boughtItems(items) });
      } catch (e) { setErr(e.message || 'Failed to load master data'); }
    })();
  }, []);

  // The spec list, readable inside stable callbacks without re-creating them
  // (a changing `specs` identity in the deps would re-fire the load effect forever).
  const specsRef = useRef(specs);
  specsRef.current = specs;

  const loadSpec = useCallback(async (s) => {
    if (!s) { setJss(null); return; }
    setLoading(true); setErr('');
    try {
      const [j, b] = await Promise.all([jssApi.get(s), bomApi.get(s)]);
      setJss(j);
      // Issues 02.11: a machine or BOM line saved before stages existed (no stageSeq)
      // was the department's — its machines open on every pass of the department, its
      // lines on the first, and the next save writes each pass's own.
      const stages = j.routeDepartments || [];
      const seqsOf = (deptId) => stages.filter((d) => String(d.departmentId) === String(deptId)).map((d) => d.seq);
      const sel = {};
      (j.machines || []).forEach((m) => {
        const seqs = m.stageSeq != null ? [m.stageSeq] : seqsOf(m.departmentId);
        (seqs.length ? seqs : ['']).forEach((sq) => {
          sel[`${sq}:${m.machineId}`] = { eligible: m.eligible !== false, speed: m.speed ?? '', uom: m.speedUom ?? '', changeover: m.changeoverMin ?? '', setup: m.setupMin ?? '' };
        });
      });
      setMSel(sel);
      setBaseQty(String(b.baseQty ?? 1));
      // Issues 1.0 #2: no stored base UOM yet → auto-pick it from the JSS's dispatch form.
      const row = specFor(specsRef.current, s);
      setBaseUom(b.baseUom || (row && row.dispatchForm ? bomUOM(row.dispatchForm) : ''));
      setLines((b.items || []).map((it) => ({
        departmentId: it.departmentId, stageSeq: it.stageSeq != null ? it.stageSeq : (seqsOf(it.departmentId)[0] ?? null),
        itemId: it.itemId, qtyPerBase: it.qtyPerBase, uom: it.uom || '',
      })));
      setSetupMin(j.config?.setupMin != null ? String(j.config.setupMin) : '');
    } catch (e) { setErr(e.message || 'Failed to load JSS'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadSpec(spec); }, [spec, loadSpec]);

  // Type-and-search spec picker: 386 specs are unusable as a plain dropdown. The
  // QC types any part of the code / job name; an exact code or a picked suggestion
  // ("A1005 — Nandi Hills…") opens that spec. (Same loose matching as FG Entry.)
  const normSpec = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const specLookup = useMemo(() => {
    const m = {};
    (Array.isArray(specs) ? specs : []).forEach((s) => {
      const sp = String(s.spec || '').trim();
      if (!sp) return;
      m[normSpec(sp)] = sp;
      m[normSpec(`${sp} — ${s.jobName || s.customer || ''}`)] = sp;
    });
    return m;
  }, [specs]);
  function onSpecText(v) {
    setSpecText(v);
    const sp = specLookup[normSpec(v)];
    if (sp) { setSpec(sp); return; }
    if (spec) setSpec('');   // typed away from the open spec — close it
  }

  // ── Issues 1.0 #1: the Dispatch Form comes FROM the JSS, not a manual pick ──
  // the row that speaks for this code (specs.js), not simply the first copy of it
  const specRow = useMemo(() => specFor(specs, spec), [specs, spec]);
  const jssFormName = String(specRow?.dispatchForm || '').trim();
  const matchedForm = useMemo(
    () => (master.dispatchTypes || []).find((t) => String(t.name || '').trim().toLowerCase() === jssFormName.toLowerCase()) || null,
    [master.dispatchTypes, jssFormName],
  );
  // Auto-align the stored config to the JSS's form once per spec (never loops:
  // the guard remembers which spec it already aligned).
  const alignedRef = useRef('');
  useEffect(() => {
    if (!spec || !jss || loading || !matchedForm) return;
    if (String(jss.config?.dispatchTypeId ?? '') === String(matchedForm.id)) return;
    if (alignedRef.current === spec) return;
    alignedRef.current = spec;
    (async () => {
      // 15.12: this save happens just by opening the JSS, so it must keep the route already chosen —
      // sending the dispatch type alone made the server swap the route for the form's default (or clear it),
      // which opened a new JSS version with the Route awaiting approval. Only an unrouted JSS takes the default.
      const keep = jss.config?.routeId != null ? { routeId: Number(jss.config.routeId) } : {};
      try { await jssApi.setConfig(spec, { dispatchTypeId: Number(matchedForm.id), ...keep }); await loadSpec(spec); }
      catch (e) { setErr(e.message); }
    })();
  }, [spec, jss, loading, matchedForm, loadSpec]);

  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 2500); };
  const routeDepts = jss?.routeDepartments || [];
  /**
   * Issues 02.11: what a stage is called. A department the route passes once is just
   * its name; one it passes twice is numbered — "Lamination 1", "Lamination 2".
   */
  const stageName = (d) => {
    const same = routeDepts.filter((x) => String(x.departmentId) === String(d.departmentId));
    if (same.length < 2) return d.departmentName;
    return `${d.departmentName} ${same.findIndex((x) => x.seq === d.seq) + 1}`;
  };
  // A different spec/route brings different departments — drop a stale stage filter.
  const routeId = jss?.config?.routeId;
  useEffect(() => { setDeptFil('all'); }, [spec, routeId]);
  const machinesByDept = useMemo(() => {
    const m = {};
    (master.machines || []).forEach((mc) => { if (mc.departmentId != null) (m[mc.departmentId] = m[mc.departmentId] || []).push(mc); });
    return m;
  }, [master.machines]);
  // §15: the routes that belong to the JSS's selected Dispatch Form — the QC picks one by radio.
  const formRoutes = useMemo(
    () => (master.routes || []).filter((r) => jss?.config?.dispatchTypeId != null && String(r.dispatchTypeId) === String(jss.config.dispatchTypeId)),
    [master.routes, jss?.config?.dispatchTypeId],
  );

  async function setDispatch(dispatchTypeId) {
    setErr('');
    try { await jssApi.setConfig(spec, { dispatchTypeId: dispatchTypeId ? Number(dispatchTypeId) : null }); flash('Dispatch Form saved - now choose one of its routes below'); await loadSpec(spec); }
    catch (e) { setErr(e.message); }
  }
  async function setRoute(routeId) {
    setErr('');
    try { await jssApi.setConfig(spec, { dispatchTypeId: jss?.config?.dispatchTypeId ?? null, routeId: routeId ? Number(routeId) : null }); flash('Route updated'); await loadSpec(spec); }
    catch (e) { setErr(e.message); }
  }
  // §22-23: the job setup time — taken into account when the PPC plans this job on a machine.
  async function saveSetup() {
    setErr('');
    try { await jssApi.setConfig(spec, { setupMin: setupMin === '' ? null : Number(setupMin) }); flash('Setup time saved'); await loadSpec(spec); }
    catch (e) { setErr(e.message); }
  }

  // Req #16: ticking a machine pre-fills the job speed with the Super Admin's ideal
  // speed — QC then overrides it per job without ever touching the machine default.
  const toggleMachine = (key, mid) => setMSel((s) => {
    const cur = s[key] || { speed: '', uom: '', changeover: '', setup: '' };
    const turningOn = !cur.eligible;
    const mc = master.machines.find((x) => String(x.id) === String(mid));
    const speed = turningOn && (cur.speed === '' || cur.speed == null) && mc?.defaultSpeed != null
      ? String(mc.defaultSpeed) : cur.speed;
    return { ...s, [key]: { ...cur, eligible: turningOn, speed } };
  });
  const setMField = (key, k, v) => setMSel((s) => ({ ...s, [key]: { ...(s[key] || { eligible: true, speed: '', uom: '', changeover: '', setup: '' }), [k]: v } }));
  async function saveMachines() {
    setErr('');
    // only the stages of the route as it stands — a machine ticked under a stage the
    // route no longer has is not written back
    const live = new Set(routeDepts.map((d) => String(d.seq)));
    const payload = Object.entries(mSel).filter(([key, v]) => v.eligible && live.has(key.split(':')[0])).map(([key, v]) => {
      const [seq, mid] = key.split(':');
      const mc = master.machines.find((x) => String(x.id) === String(mid));
      const dep = master.departments.find((x) => String(x.id) === String(mc?.departmentId));
      return { departmentId: mc?.departmentId, machineId: Number(mid), stageSeq: Number(seq), eligible: true,
        speed: v.speed === '' ? undefined : Number(v.speed),
        // Issues 1.0 #3: the chosen unit; department default when QC left it alone.
        speedUom: v.uom || deptSpeedUnit(mc?.departmentName || dep?.name),
        setupMin: v.setup === '' || v.setup == null ? undefined : Number(v.setup),
        changeoverMin: v.changeover === '' ? undefined : Number(v.changeover) };
    });
    try { await jssApi.setMachines(spec, payload); flash('Machines saved'); await loadSpec(spec); }
    catch (e) { setErr(e.message); }
  }

  const addLine = (departmentId, stageSeq) => setLines((l) => [...l, { departmentId, stageSeq, itemId: '', qtyPerBase: '', uom: '' }]);
  const setLine = (i, k, v) => setLines((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const rmLine = (i) => setLines((l) => l.filter((_, j) => j !== i));
  /**
   * Save the recipe — refusing rather than quietly dropping what it cannot use.
   *
   * This used to filter incomplete rows out and still report "BOM saved", so a
   * row whose item never resolved (a typed name that matched nothing, or a
   * selection cleared by a filter change) produced a green message and an EMPTY
   * BOM. Two specs were saved that way before anyone noticed. Now a row that is
   * started but unfinished blocks the save and says which one and why.
   */
  async function saveBom() {
    setErr('');
    const deptName = (id, seq) => {
      const d = routeDepts.find((x) => x.seq === seq) || routeDepts.find((x) => String(x.departmentId) === String(id));
      return d ? stageName(d) : 'this department';
    };
    const started = lines.filter((x) => x.itemId || x._search || x._codeSearch || String(x.qtyPerBase || '').trim());
    const broken = [];
    started.forEach((x) => {
      if (!x.itemId) {
        const typed = (x._search || x._codeSearch || '').trim();
        broken.push(`${deptName(x.departmentId, x.stageSeq)}: ${typed ? `"${typed}" is not an item in the master` : 'no item chosen'} — pick one from the list`);
      } else if (!(Number(x.qtyPerBase) > 0)) {
        broken.push(`${deptName(x.departmentId, x.stageSeq)}: enter the quantity per base`);
      }
    });
    if (broken.length) { setErr('Nothing was saved. ' + broken.join('; ') + '.'); return; }

    const items = started.map((x) => ({
      departmentId: Number(x.departmentId), itemId: Number(x.itemId),
      stageSeq: x.stageSeq == null || x.stageSeq === '' ? undefined : Number(x.stageSeq),
      qtyPerBase: Number(x.qtyPerBase), uom: x.uom || undefined,
    }));
    if (!items.length && lines.length) { setErr('Nothing to save — add an item to a department first.'); return; }
    try {
      await bomApi.set(spec, { baseQty: numOr(baseQty, 1), baseUom: baseUom || undefined, items });
      flash(items.length ? `BOM saved — ${items.length} line(s)` : 'BOM cleared');
      await loadSpec(spec);
    } catch (e) { setErr(e.message); }
  }

  const itemLabel = (it) => `${it.code}${it.name ? ' — ' + it.name : ''}`;
  // The BOM picker shows plain item NAMES (no codes) and is type-and-search.
  const itemName = (it) => String(it.name || it.code || '').trim();
  const normItem = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  // Issues 2.0: the JSS list shown under Route and BOM — filtered, click to open.
  const groupsList = useMemo(() => groupOptions(customers, specs), [customers, specs]);
  // The customer options follow the picked group — only that group's customers.
  const custNames = useMemo(() => {
    const pool = fGroup ? specs.filter((j) => (specGroup(j, customers) || '') === fGroup) : specs;
    return [...new Set(pool.map((j) => String(j.customer || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [specs, customers, fGroup]);
  useEffect(() => { if (fCust && !custNames.includes(fCust)) setFCust(''); }, [custNames, fCust]);
  const listRows = useMemo(() => {
    let list = specs.slice();
    if (fGroup) list = list.filter((j) => (specGroup(j, customers) || '') === fGroup);
    if (fCust) list = list.filter((j) => String(j.customer || '').trim() === fCust);
    if (fStatus) list = list.filter((j) => String(j.status || 'Active') === fStatus);
    if (fSpec.trim()) list = list.filter((j) => String(j.spec || '').toLowerCase().includes(fSpec.trim().toLowerCase()));
    return list;
  }, [specs, customers, fGroup, fCust, fStatus, fSpec]);
  function openFromList(sp) {
    const row = specFor(specs, sp);
    setSpecText(`${sp} — ${(row && (row.jobName || row.customer)) || ''}`);
    setSpec(sp);
  }
  // Issues 2.0: machines first, BOM after — the BOM card opens only once at
  // least one eligible machine has been SAVED for this JSS.
  const machinesSaved = (jss?.machines || []).some((m) => m.eligible !== false);
  const distinct = (arr, f) => [...new Set(arr.map((x) => String(x[f] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  // §24-30: under each route department, only the items TAGGED to that department in
  // the item master (plus untagged "others") are offered.
  // Strictly the department's OWN items — untagged catalogue items no longer
  // flood every dropdown; tag items to a department in Master Data → Items.
  const itemsForDept = (departmentId) => (master.items || []).filter(
    (it) => String(it.departmentId ?? '') === String(departmentId));
  const itemById = (id) => (master.items || []).find((it) => String(it.id) === String(id));
  // Issues 2.0: picking an item pulls its UOM straight from the item master
  // (pieces / Kgs / …) — the line's UOM is not hand-typed. The cascading
  // dropdown filters snap to the picked item's identity.
  function pickItem(i, id) {
    const found = itemById(id);
    setLines((l) => l.map((x, j) => (j === i ? {
      ...x, itemId: found ? found.id : '', uom: (found && found.uom) || '', _codeSearch: '',
      // Adopt the item's own identity ONLY where the master actually records it.
      // Many items carry no material type or sub-group, and blanking the boxes on
      // selection threw the operator's narrowing away — the row snapped back to
      // "Any / Any / Any" the moment an item was chosen.
      _mat: (found && found.materialType) ? String(found.materialType) : x._mat,
      _sub: (found && found.subGroup) ? String(found.subGroup) : x._sub,
      _spl: (found && found.specialtyName) ? String(found.specialtyName) : x._spl,
    } : x)));
  }
  /**
   * Issues 2.3 — the same line, entered from the code end. An exact code (in this
   * department, or anywhere in the master as a fallback) selects the item and pulls
   * its UOM and identity across, exactly as picking the item by name does. Anything
   * else is kept as free text so the operator can keep typing.
   */
  function pickItemByCode(i, code, deptItems) {
    const norm = (v) => String(v || '').trim().toLowerCase();
    const hit = (deptItems || []).find((it) => norm(it.code) === norm(code))
      || (master.items || []).find((it) => norm(it.code) === norm(code));
    if (hit) { pickItem(i, hit.id); return; }
    setLines((l) => l.map((x, j) => (j === i ? { ...x, itemId: '', uom: '', _codeSearch: code } : x)));
  }

  // Changing a cascade filter clears the picked item so the narrowed list rules.
  const setLineFil = (i, k, v) => setLines((l) => l.map((x, j) => (j === i ? { ...x, [k]: v, itemId: '', uom: '' } : x)));

  /**
   * Issues 2.6 — close the open spec and show the JSS list again. The list only
   * renders when nothing is open, and the only way back used to be emptying the
   * search box by hand, so the QC left for another tab and came back just to pick
   * the next spec. Offered at the top and again under Save BOM, which is where the
   * job actually ends.
   */
  function backToList() {
    setSpec('');
    setSpecText('');
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { window.scrollTo(0, 0); }
  }

  return (
    <div>
      <div className="pg-sub">Configure the route, eligible machines (speed &amp; changeover) and the department-wise BOM for a JSS. Pick the Dispatch Form, then choose one of its routes.</div>
      {err && <div className="al al-r" style={{ margin: '8px 0' }}>{err}</div>}
      {msg && <div className="al al-g" style={{ margin: '8px 0' }}>{msg}</div>}

      <div className="card">
        <div className="fg" style={{ maxWidth: 460 }}>
          <label>JSS Spec {spec && <span className="tag tb" style={{ marginLeft: 6 }}>{spec} open</span>}
            {spec && (
              <button className="btn btn-s" style={{ marginLeft: 8, height: 20, fontSize: 10, padding: '0 7px' }}
                onClick={backToList}>← Back to JSS list</button>
            )}
          </label>
          <input list="jss-spec-search" value={specText} aria-label="JSS Spec"
            placeholder="— type a spec no. or job name to search —"
            onChange={(e) => onSpecText(e.target.value)} />
          <datalist id="jss-spec-search">
            {specs.map((s) => <option key={s.spec} value={`${s.spec} — ${s.jobName || s.customer || ''}`} />)}
          </datalist>
        </div>
      </div>

      {/* Issues 2.0: the JSS list is visible here — filter it, click a row to open. */}
      {!spec && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="fbar" style={{ flexWrap: 'wrap' }}>
            <div className="ctitle" style={{ margin: 0 }}>JSS List <span className="tag tgr">{listRows.length}</span></div>
            <select value={fGroup} onChange={(e) => setFGroup(e.target.value)} aria-label="Filter list by group">
              <option value="">All Groups</option>
              {groupsList.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={fCust} onChange={(e) => setFCust(e.target.value)} aria-label="Filter list by customer">
              <option value="">All Customers</option>
              {custNames.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter list by status">
              <option value="">All Statuses</option>
              {['Active', 'Sample', 'Inactive', 'Redundant'].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            <input placeholder="JSS number…" value={fSpec} onChange={(e) => setFSpec(e.target.value)}
              aria-label="Filter list by JSS number" style={{ width: 110 }} />
          </div>
          <div className="tw sy" style={{ maxHeight: 320 }}>
            <table>
              <thead><tr><th>Spec</th><th>Group</th><th>Customer</th><th>Job Name</th><th>Form</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {listRows.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No specs match</td></tr>
                ) : listRows.map((j) => (
                  <tr key={j.spec} style={{ cursor: 'pointer' }} onClick={() => openFromList(String(j.spec || '').trim())}>
                    <td style={{ fontWeight: 600, color: 'var(--g)' }}>{j.spec}</td>
                    <td>{specGroup(j, customers) || '-'}</td>
                    <td>{j.customer || '-'}</td>
                    <td>{j.jobName || '-'}</td>
                    <td>{j.dispatchForm || '-'}</td>
                    <td>{j.status || 'Active'}</td>
                    <td><button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 10px' }}
                      aria-label={`Open ${j.spec}`}
                      onClick={(e) => { e.stopPropagation(); openFromList(String(j.spec || '').trim()); }}>Open</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loading && <div className="card"><div className="spin" /> Loading…</div>}

      {spec && jss && !loading && (
        <>
          {/* ── Dispatch type → route ── */}
          <div className="card" style={{ marginTop: 12 }}>
            <div className="ctitle">Dispatch Type &amp; Route</div>
            <div className="g3">
              <div className="fg">
                <label>Dispatch Form (from the JSS)</label>
                {jssFormName ? (
                  // Issues 1.0 #1: picked from the JSS itself — never a manual dropdown.
                  <div style={{ paddingTop: 6 }}>
                    <span className="tag tb" style={{ fontSize: 12 }}>{jssFormName}</span>
                    {matchedForm
                      ? <span className="pg-sub" style={{ display: 'block', marginTop: 4 }}>Read from this spec — its routes appear on the right.</span>
                      : <span className="al al-y" style={{ display: 'block', marginTop: 6, padding: '6px 8px' }}>
                          No routes exist for “{jssFormName}” yet — Super Admin adds them under Dashboard → Routes.
                        </span>}
                  </div>
                ) : (
                  // Legacy spec without a dispatch form — fall back to a manual pick.
                  <>
                    <select value={jss.config?.dispatchTypeId ?? ''} onChange={(e) => setDispatch(e.target.value)}>
                      <option value="">— none —</option>
                      {master.dispatchTypes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <span className="pg-sub" style={{ display: 'block', marginTop: 4 }}>This spec has no dispatch form — set it on the spec (QC → Add Spec) to auto-pick.</span>
                  </>
                )}
              </div>
              <div className="fg">
                <label>Route — select one for this JSS</label>
                {!jss.config?.dispatchTypeId ? (
                  <div className="al al-b" style={{ marginTop: 4 }}>Pick a Dispatch Form first — its routes appear here to choose from.</div>
                ) : formRoutes.length === 0 ? (
                  <div className="al al-y" style={{ marginTop: 4 }}>No routes are configured for this Dispatch Form yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 4 }}>
                    {formRoutes.map((r) => (
                      <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input type="radio" name="jss-route" checked={String(jss.config?.routeId ?? '') === String(r.id)}
                          onChange={() => setRoute(r.id)} />
                        <span>{r.name}{(r.stages && r.stages.length) ? ' — ' + r.stages.map((s) => s.departmentName).join(' → ') : ''}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <div className="fg">
                <label>Departments (in order)</label>
                <div style={{ paddingTop: 8 }}>
                  {routeDepts.length ? routeDepts.map((d) => <span key={d.seq} className="tag tb" style={{ marginRight: 4 }}>{d.seq}. {stageName(d)}</span>)
                    : <span className="tag ty">Pick a dispatch type or route</span>}
                </div>
              </div>
            </div>
            {/* §22-23: setup time communicated by the QC; counted against machine availability when planning. */}
            <div className="fbar" style={{ alignItems: 'flex-end', marginTop: 8 }}>
              <div className="fg" style={{ margin: 0, maxWidth: 220 }}>
                <label>Default job setup time (minutes)</label>
                <input type="number" min="0" step="1" value={setupMin} placeholder="e.g. 30"
                  onChange={(e) => setSetupMin(e.target.value)} aria-label="Job setup time (minutes)" />
              </div>
              <button className="btn btn-s" onClick={saveSetup}>Save setup time</button>
              <span className="pg-sub" style={{ margin: 0 }}>Fallback when a machine below has no setup time of its own; counted against machine availability when planning.</span>
            </div>
          </div>

          {/* ── Machines per department ── */}
          <div className="card" style={{ marginTop: 12 }}>
            <div className="fbar" style={{ justifyContent: 'space-between' }}>
              <div className="ctitle" style={{ margin: 0 }}>Eligible Machines · Speed · Changeover</div>
              <button className="btn btn-g" onClick={saveMachines} disabled={!routeDepts.length}>Save machines</button>
            </div>
            {/* Stage filter: pick Printing / StayFresh / … to see ONLY that
                department's machines instead of the whole route stacked. */}
            {routeDepts.length > 1 && (
              <div className="fbar" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <button className={'btn btn-s' + (deptFil === 'all' ? ' on' : '')}
                  style={deptFil === 'all' ? { background: 'var(--g)', color: '#fff' } : undefined}
                  onClick={() => setDeptFil('all')}>All stages</button>
                {routeDepts.map((d) => (
                  <button key={d.seq}
                    className={'btn btn-s' + (String(deptFil) === String(d.seq) ? ' on' : '')}
                    style={String(deptFil) === String(d.seq) ? { background: 'var(--g)', color: '#fff' } : undefined}
                    aria-label={`Show ${stageName(d)} machines`}
                    onClick={() => setDeptFil(String(d.seq))}>{d.seq}. {stageName(d)}</button>
                ))}
              </div>
            )}
            {!routeDepts.length ? (
              <div className="al al-y">Set the route first to list its departments.</div>
            ) : routeDepts.filter((d) => deptFil === 'all' || String(d.seq) === String(deptFil)).map((d) => {
              const list = machinesByDept[d.departmentId] || [];
              return (
                <div key={d.seq} style={{ marginBottom: 12 }} aria-label={`Machines for ${d.seq}. ${stageName(d)}`}>
                  <div className="ctitle" style={{ fontSize: 12 }}>{d.seq}. {stageName(d)}</div>
                  {list.length === 0 ? (
                    <div className="al al-y">No machines in this department yet — add them in Master Data.</div>
                  ) : (
                    <div className="tw">
                      <table>
                        <thead><tr><th style={{ width: 44 }}>Use</th><th>Machine</th><th style={{ width: 110 }}>Speed unit</th><th style={{ width: 140 }}>Ideal speed</th><th style={{ width: 150 }}>Job speed / min</th><th style={{ width: 150 }}>Setup time (min)</th><th style={{ width: 150 }}>Changeover (min)</th></tr></thead>
                        <tbody>
                          {list.map((mc) => {
                            const key = `${d.seq}:${mc.id}`;
                            const sel = mSel[key] || {};
                            const on = !!sel.eligible;
                            const unit = sel.uom || deptSpeedUnit(d.departmentName);
                            return (
                              <tr key={mc.id} className={on ? 'hi' : undefined}>
                                <td><input type="checkbox" checked={on} aria-label={`Use ${mc.name} for ${stageName(d)}`} onChange={() => toggleMachine(key, mc.id)} /></td>
                                <td>{mc.code} — {mc.name}</td>
                                {/* Issues 1.0 #3: unit BEFORE the ideal speed — pcs/min for
                                    pouching / sleeving / die punching / packing by default. */}
                                <td>
                                  <select disabled={!on} value={unit} aria-label={`Speed unit for ${mc.name}`}
                                    onChange={(e) => setMField(key, 'uom', e.target.value)}>
                                    <option value="m/min">m/min</option>
                                    <option value="pcs/min">pcs/min</option>
                                  </select>
                                </td>
                                {/* Req #16: the Super Admin's ideal speed — read-only for QC. */}
                                <td style={{ fontWeight: 600, color: 'var(--i2)' }}>{mc.defaultSpeed != null ? `${mc.defaultSpeed} ${unit}` : '—'}</td>
                                <td><input type="number" min="0" step="any" disabled={!on} placeholder={mc.defaultSpeed ?? ''} value={sel.speed ?? ''}
                                  aria-label={`Job speed for ${mc.name}`} onChange={(e) => setMField(key, 'speed', e.target.value)} /></td>
                                {/* Req #17: QC's job setup time for THIS job on THIS machine. */}
                                <td><input type="number" min="0" step="1" disabled={!on} value={sel.setup ?? ''} placeholder={setupMin || ''}
                                  aria-label={`Setup time for ${mc.name}`} onChange={(e) => setMField(key, 'setup', e.target.value)} /></td>
                                <td><input type="number" min="0" step="1" disabled={!on} value={sel.changeover ?? ''}
                                  aria-label={`Changeover for ${mc.name}`} onChange={(e) => setMField(key, 'changeover', e.target.value)} /></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Department-wise BOM ── */}
          <div className="card" style={{ marginTop: 12 }}>
            <div className="fbar" style={{ justifyContent: 'space-between' }}>
              <div className="ctitle" style={{ margin: 0 }}>Department-wise BOM</div>
              <span style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-g" onClick={saveBom} disabled={!routeDepts.length}>Save BOM</button>
                {/* Issues 2.6: straight back to the list to pick the next spec. */}
                <button className="btn btn-s" onClick={backToList}>← Back to JSS list</button>
              </span>
            </div>
            <div className="g3">
              <div className="fg"><label>Base quantity</label><input type="number" step="any" value={baseQty} onChange={(e) => setBaseQty(e.target.value)} /></div>
              <div className="fg">
                <label>Base UOM{jssFormName ? ` (auto from “${jssFormName}”)` : ''}</label>
                {/* Issues 1.0 #2: a fixed dropdown, auto-picked from the dispatch form —
                    free text would make the SO-quantity × per-base maths meaningless. */}
                <select value={baseUom} aria-label="Base UOM" onChange={(e) => setBaseUom(e.target.value)}>
                  <option value="">— select —</option>
                  {(baseUom && !BASE_UOMS.includes(baseUom) ? [baseUom, ...BASE_UOMS] : BASE_UOMS).map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div className="fg"><label>&nbsp;</label><div style={{ paddingTop: 8 }} className="pg-sub">Requirement = (SO qty / base) × qty per base.</div></div>
            </div>
            {/* The JSS's own numbers, and what the base quantity works out to. */}
            {specRow && (() => {
              const w = Number(specRow.width) || 0;
              const hh = Number(specRow.height) || 0;
              const pw = Number(specRow.pouchWeight) || 0;
              const q = Number(baseQty) || 0;
              const m = q > 0 ? calcMetres(specRow, q, specRow) : null;
              const kg = q > 0 ? calcKg(specRow, q, specRow) : null;
              return (
                <div className="al al-b" style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'baseline' }} aria-label="JSS figures">
                  <span>From JSS <strong>{spec}</strong>:
                    &nbsp;Pouch Width <strong>{w ? w + ' mm' : '—'}</strong> ·
                    &nbsp;Height <strong>{hh ? hh + ' mm' : '—'}</strong> ·
                    &nbsp;Per-pouch Weight <strong>{pw ? pw + ' g' : '—'}</strong></span>
                  {q > 0 && (
                    <span>→ for <strong>{q.toLocaleString('en-IN')} {baseUom || 'pcs'}</strong>:
                      &nbsp;<strong>{m && m.net ? m.net.toLocaleString('en-IN') + ' m' : '—'}</strong>
                      {m && m.net ? <span style={{ color: 'var(--i3)' }}> (+5% = {m.withWastage.toLocaleString('en-IN')} m)</span> : null} ·
                      &nbsp;weight <strong>{kg ? (Math.round(kg.net * 100) / 100).toLocaleString('en-IN') + ' kg' : '—'}</strong>
                      {kg ? <span style={{ color: 'var(--i3)' }}> (+5% = {(Math.round(kg.withWastage * 100) / 100).toLocaleString('en-IN')} kg)</span> : null}
                    </span>
                  )}
                </div>
              );
            })()}
            {/* A BOM row can exist with no lines at all — that is what the silent-save
                bug left behind, and an empty recipe looks identical to one never
                started. Say which it is. */}
            {routeDepts.length > 0 && machinesSaved && lines.length === 0 && (
              <div className="al al-r">
                <strong>This spec has no BOM lines saved.</strong> Nothing here reaches Stores, PLAN, PPC or MIS
                until at least one item is added below and saved.
              </div>
            )}
            {!routeDepts.length ? (
              <div className="al al-y">Set the route first.</div>
            ) : !machinesSaved ? (
              <div className="al al-b">Select and SAVE the eligible machines above first — the BOM selection opens after the machines are saved.</div>
            ) : routeDepts.map((d) => {
              // Issues 02.11: each pass of the route has its own lines — Lamination 2's
              // film is not Lamination 1's
              const deptLines = lines.map((l, i) => ({ l, i })).filter(({ l }) => String(l.departmentId) === String(d.departmentId)
                && (l.stageSeq == null || String(l.stageSeq) === String(d.seq)));
              const deptItems = itemsForDept(d.departmentId);
              return (
                <div key={d.seq} style={{ marginBottom: 12 }} aria-label={`BOM for ${d.seq}. ${stageName(d)}`}>
                  <div className="fbar" style={{ justifyContent: 'space-between' }}>
                    <div className="ctitle" style={{ margin: 0, fontSize: 12 }}>{d.seq}. {stageName(d)}
                      <span className="tag tgr" style={{ marginLeft: 6 }}>{deptItems.length} item(s) tagged</span></div>
                    <button className="btn btn-s" onClick={() => addLine(d.departmentId, d.seq)}>＋ Add item</button>
                  </div>
                  {/* Client note 28.12: what this operation takes from the one before it. Filled in by
                      the system — it is not a line of the BOM and is not saved with it. */}
                  <ItemFlowNote inputs={d.inputItems} output={d.outputItem} />
                  {deptLines.length === 0 ? <div className="al al-y">No items for this department.</div> : (
                    <div className="tw">
                      {/* Issues 3.0: every department is its own table, and under the
                          default AUTO layout each one sized its columns to its own
                          content — so Packing's Specialty box came out far wider than
                          Printing's and the four blocks did not line up down the page.
                          A fixed layout makes the declared widths authoritative, so
                          every department reads identically. (Same cause as the 27px
                          GRN price box in Issues 2.7.) */}
                      <table style={{ minWidth: 1010, tableLayout: 'fixed' }}>
                        <thead><tr>
                          <th style={{ width: 130 }}>Material Type</th>
                          <th style={{ width: 120 }}>Sub-Group</th>
                          <th style={{ width: 130 }}>Specialty</th>
                          <th style={{ width: 230 }}>Item</th>
                          <th style={{ width: 110 }}>Item Code</th>
                          <th style={{ width: 70 }}>Microns</th>
                          <th style={{ width: 100 }}>Qty / base</th>
                          <th style={{ width: 80 }}>UOM</th>
                          <th style={{ width: 40 }}></th>
                        </tr></thead>
                        <tbody>
                          {deptLines.map(({ l, i }) => {
                            const sel = itemById(l.itemId);
                            // Issues 2.0: the same cascading dropdowns as the old BOM —
                            // Material Type → Sub-Group → Specialty narrow the item list.
                            //
                            // Once a row HAS an item, these three read that item's own
                            // identity from the master — full stop. They were filter state
                            // first and a fallback second, so any stale '' left behind by a
                            // narrowing step (or by re-picking through the Item Code box)
                            // still won, and the row came back "Any / Any / Any" after a
                            // save. The operator reads them as columns of the row, so the
                            // row's item is the only thing that may decide them; the filter
                            // is what narrows the list while no item is chosen yet.
                            const pick = (fromItem, filter) => {
                              const v = String(fromItem || '').trim();
                              if (sel && v) return v;
                              return filter !== undefined ? filter : '';
                            };
                            const rowMat = pick(sel && sel.materialType, l._mat);
                            const rowSub = pick(sel && sel.subGroup, l._sub);
                            const rowSpl = pick(sel && sel.specialtyName, l._spl);
                            const byMat = rowMat ? deptItems.filter((it) => String(it.materialType || '').trim() === rowMat) : deptItems;
                            const bySub = rowSub ? byMat.filter((it) => String(it.subGroup || '').trim() === rowSub) : byMat;
                            const narrowed = rowSpl ? bySub.filter((it) => String(it.specialtyName || '').trim() === rowSpl) : bySub;
                            return (
                              <tr key={i}>
                                <td>
                                  <select style={{ width: '100%' }} aria-label={`Material type for ${stageName(d)} row`}
                                    value={rowMat} onChange={(e) => setLineFil(i, '_mat', e.target.value)}>
                                    <option value="">Any</option>
                                    {distinct(deptItems, 'materialType').map((v) => <option key={v} value={v}>{v}</option>)}
                                    {rowMat && !distinct(deptItems, 'materialType').includes(rowMat) && <option value={rowMat}>{rowMat}</option>}
                                  </select>
                                </td>
                                <td>
                                  <select style={{ width: '100%' }} aria-label={`Sub group for ${stageName(d)} row`}
                                    value={rowSub} onChange={(e) => setLineFil(i, '_sub', e.target.value)}>
                                    <option value="">Any</option>
                                    {distinct(byMat, 'subGroup').map((v) => <option key={v} value={v}>{v}</option>)}
                                    {rowSub && !distinct(byMat, 'subGroup').includes(rowSub) && <option value={rowSub}>{rowSub}</option>}
                                  </select>
                                </td>
                                <td>
                                  <select style={{ width: '100%' }} aria-label={`Specialty for ${stageName(d)} row`}
                                    value={rowSpl} onChange={(e) => setLineFil(i, '_spl', e.target.value)}>
                                    <option value="">Any</option>
                                    {distinct(bySub, 'specialtyName').map((v) => <option key={v} value={v}>{v}</option>)}
                                    {rowSpl && !distinct(bySub, 'specialtyName').includes(rowSpl) && <option value={rowSpl}>{rowSpl}</option>}
                                  </select>
                                </td>
                                <td>
                                  {/* Type-and-search by item NAME — codes are not shown here. */}
                                  <input list={`bom-items-${d.seq}-${i}`}
                                    style={{ width: '100%', ...(!sel && l._search ? { borderColor: 'var(--red)' } : null) }}
                                    aria-label={`BOM item for ${stageName(d)}`}
                                    placeholder={deptItems.length ? 'type to search…' : `no items tagged to ${d.departmentName} — tag them in Master Data → Items`}
                                    value={sel ? itemName(sel) : (l._search || '')}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      const hit = narrowed.find((it) => normItem(itemName(it)) === normItem(v))
                                        || deptItems.find((it) => normItem(itemName(it)) === normItem(v));
                                      if (hit) pickItem(i, hit.id);
                                      else setLines((ls) => ls.map((x, j) => (j === i ? { ...x, itemId: '', uom: '', _search: v } : x)));
                                    }} />
                                  <datalist id={`bom-items-${d.seq}-${i}`}>
                                    {/* 100+ items are named only as a number ("700"), so the
                                        hint carries what tells them apart. */}
                                    {narrowed.map((it) => (
                                      <option key={it.id} value={itemName(it)}>
                                        {[it.materialType, it.subGroup, it.microns ? it.microns + ' mic' : ''].filter(Boolean).join(' · ')}
                                      </option>
                                    ))}
                                  </datalist>
                                  {!sel && l._search ? (
                                    <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 2 }}>
                                      not an item in the master — pick from the list, or type its code
                                    </div>
                                  ) : null}
                                </td>
                                {/* Issues 2.3: the code is what tells the stores desk
                                    whether the material is in stock, so it is a field of
                                    its own — and it works BOTH ways. Type or pick a code
                                    here and the item (and its UOM/microns) follow; pick
                                    the item above and the code fills itself in. */}
                                <td>
                                  <input list={`bom-codes-${d.seq}-${i}`} style={{ width: '100%' }}
                                    aria-label={`Item code for ${stageName(d)}`}
                                    placeholder={deptItems.length ? 'code…' : '—'}
                                    value={sel ? (sel.code || '') : (l._codeSearch || '')}
                                    onChange={(e) => pickItemByCode(i, e.target.value, deptItems)} />
                                  <datalist id={`bom-codes-${d.seq}-${i}`}>
                                    {deptItems.map((it) => <option key={it.id} value={it.code}>{itemName(it)}</option>)}
                                  </datalist>
                                </td>
                                <td>{sel && sel.microns ? sel.microns : '—'}</td>
                                <td><input type="number" step="any" value={l.qtyPerBase}
                                  aria-label={`Qty per base for ${stageName(d)}`}
                                  onChange={(e) => setLine(i, 'qtyPerBase', e.target.value)} /></td>
                                {/* Issues 2.0: UOM comes from the item master — not typed. */}
                                <td><input value={l.uom} readOnly aria-label="Line UOM (from item master)"
                                  placeholder="auto" style={{ background: 'var(--bg)' }} /></td>
                                <td><button className="btn btn-r" onClick={() => rmLine(i)}>✕</button></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
            {master.items.length === 0 && (
              <div className="al al-b">No items in the master yet. Add them in Master Data, or run “Sync items from purchase”.</div>
            )}
            {/* Client 15.12: the specification shown below the BOM entry, for reference only. */}
            <SpecReference spec={specRow} />
          </div>
        </>
      )}
    </div>
  );
}
