import { useMemo, useState } from 'react';
import {
  addMaterialType, allSpecialtiesOf, allSubGroupsOf, catalogueItems, dropSpecialtyLinksUnder, linkSubGroup,
  materialTypesOf, removeMaterialType, subGroupsByHand, subGroupsOf, subGroupsUsedUnder, taxonomyOf, uniqNames,
} from '../lib/materialTaxonomy.js';
import { linkedByHand, setLink, usedUnder } from '../lib/specialtyLinks.js';

const s = (v) => String(v == null ? '' : v).trim();
const k = (v) => s(v).toLowerCase();
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** The spelling already in use for a typed name, so "af bopp" joins "AF BOPP". */
const canonical = (typed, known) => known.find((v) => k(v) === k(typed)) || s(typed);

/**
 * One column of the cascade: a list to pick from, each entry with a note and — when it
 * was linked by hand — an ✕ to unlink it; below it the controls that add to the list.
 */
function Column({ step, title, hint, label, items, selected, onSelect, onRemove, removeWord, empty, children }) {
  return (
    <div style={{ border: '1px solid var(--bd)', borderRadius: 8, display: 'flex', flexDirection: 'column', minWidth: 0, background: 'var(--wh)' }}>
      <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--bd)', background: 'var(--bg)', borderRadius: '8px 8px 0 0' }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--i3)', letterSpacing: '.05em', textTransform: 'uppercase' }}>Step {step}</div>
        <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={title}>
          {title} <span className="tag tgr">{items.length}</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--i3)', minHeight: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={hint}>{hint}</div>
      </div>
      <div role="listbox" aria-label={label} style={{ overflowY: 'auto', height: 280, padding: 4 }}>
        {items.length === 0 ? (
          <div style={{ padding: '14px 10px', fontSize: 12, color: 'var(--i3)', lineHeight: 1.5 }}>{empty}</div>
        ) : items.map((it) => {
          const on = selected != null && k(selected) === k(it.name);
          return (
            <div key={it.name} role="option" aria-selected={on} aria-label={it.name} tabIndex={onSelect ? 0 : -1}
              onClick={onSelect ? () => onSelect(it.name) : undefined}
              onKeyDown={onSelect ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(it.name); } } : undefined}
              title={it.title}
              style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', borderRadius: 6, marginBottom: 1,
                cursor: onSelect ? 'pointer' : 'default', fontSize: 12.5,
                background: on ? 'var(--gl)' : undefined, color: on ? 'var(--g)' : 'var(--ink)', fontWeight: on ? 700 : 500,
              }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</span>
              {it.note && <span style={{ fontSize: 10.5, color: 'var(--i3)', fontWeight: 500, whiteSpace: 'nowrap' }}>{it.note}</span>}
              {it.removable && (
                <button type="button" aria-label={`${removeWord} ${it.name}`} title={`${removeWord} ${it.name}`}
                  onClick={(e) => { e.stopPropagation(); onRemove(it.name); }}
                  style={{
                    width: 18, height: 18, padding: 0, flex: 'none', border: '1px solid var(--bd)', borderRadius: 4,
                    background: 'var(--wh)', color: 'var(--red)', fontSize: 10, lineHeight: '16px', cursor: 'pointer',
                  }}>✕</button>
              )}
              {onSelect && <span aria-hidden="true" style={{ color: on ? 'var(--g)' : 'var(--i3)', flex: 'none' }}>›</span>}
            </div>
          );
        })}
      </div>
      <div style={{ borderTop: '1px solid var(--bd)', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>{children}</div>
    </div>
  );
}

/** A text box with an ＋ Add button; Enter adds too. */
function AddBox({ label, placeholder, disabled, onAdd }) {
  const [v, setV] = useState('');
  const go = async () => { const t = s(v); if (!t) return; if (await onAdd(t)) setV(''); };
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input value={v} placeholder={placeholder} aria-label={label} disabled={disabled} style={{ flex: 1, minWidth: 0 }}
        onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} />
      <button type="button" className="btn btn-g" disabled={disabled || !s(v)} onClick={go} style={{ flex: 'none' }}>＋ Add</button>
    </div>
  );
}

/** A "link an existing one" picker that links on choice and resets. */
function LinkPicker({ label, prompt, options, disabled, onLink }) {
  return (
    <select value="" aria-label={label} disabled={disabled || options.length === 0}
      onChange={(e) => { if (e.target.value) onLink(e.target.value); }}>
      <option value="">{options.length ? prompt : 'Nothing else to link'}</option>
      {options.map((v) => <option key={v} value={v}>{v}</option>)}
    </select>
  );
}

/**
 * 23.12 — Super Admin → Drop-down selections → Material Types, Sub Groups & Specialities.
 * Pick a material type, then the sub groups that belong under it, then the specialities
 * of each pair. The PAdmin Item Master's dropdowns offer only what is linked here or
 * already carried by an item (which links it automatically and cannot be unlinked here).
 */
export default function MaterialTaxonomyPanel({ purchase, save }) {
  const rows = useMemo(() => catalogueItems(purchase), [purchase]);
  const tax = useMemo(() => taxonomyOf(purchase), [purchase]);
  const links = useMemo(() => (purchase && purchase.specialtyLinks) || {}, [purchase]);

  const [mt, setMt] = useState('');
  const [sg, setSg] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const types = useMemo(() => materialTypesOf(rows, tax), [rows, tax]);
  const allSubs = useMemo(() => allSubGroupsOf(rows, tax), [rows, tax]);
  const allSpecs = useMemo(() => allSpecialtiesOf(rows, links), [rows, links]);
  const itemsOfType = useMemo(() => {
    const n = {};
    rows.forEach((r) => { const t = k(r && r.materialType); if (t) n[t] = (n[t] || 0) + 1; });
    return n;
  }, [rows]);

  const subs = useMemo(() => subGroupsOf(rows, tax, mt), [rows, tax, mt]);
  const subUse = useMemo(() => (mt ? subGroupsUsedUnder(rows, mt) : {}), [rows, mt]);
  const subCount = (name) => Object.entries(subUse).reduce((t, [n, c]) => (k(n) === k(name) ? t + c : t), 0);

  const specUse = useMemo(() => (mt && sg ? usedUnder(rows, mt, sg) : {}), [rows, mt, sg]);
  const specs = useMemo(() => (mt && sg ? uniqNames([...Object.keys(specUse), ...linkedByHand(links, mt, sg)]) : []), [mt, sg, specUse, links]);
  const specCount = (name) => Object.entries(specUse).reduce((t, [n, c]) => (k(n) === k(name) ? t + c : t), 0);

  const flash = (t, text) => setMsg({ t, text });

  /**
   * Save one change. `change(tax, links)` works on the copy in the store at the moment
   * of saving, so two quick clicks never undo each other.
   */
  async function apply(change, okText) {
    setBusy(true); setMsg(null);
    try {
      await save('purchase', (prev) => {
        const p = prev || {};
        const r = change(taxonomyOf(p), p.specialtyLinks || {});
        const next = { ...p, materialTaxonomy: r.tax || taxonomyOf(p) };
        if (r.links) next.specialtyLinks = r.links;
        return next;
      });
      flash('g', okText);
      return true;
    } catch (e) {
      flash('r', 'Could not save: ' + (e.message || e));
      return false;
    } finally { setBusy(false); }
  }

  // ── step 1: material types ────────────────────────────────────────────────
  function pickType(name) { setMt(name); setSg(''); setMsg(null); }
  async function addType(typed) {
    const name = canonical(typed, types);
    if (types.some((v) => k(v) === k(name))) { pickType(name); flash('b', `${name} is already on the list — selected it.`); return true; }
    const ok = await apply((t) => ({ tax: addMaterialType(t, name) }), `✓ Added material type ${name}. Now link its sub groups.`);
    if (ok) { setMt(name); setSg(''); }
    return ok;
  }
  async function removeType(name) {
    const pairs = Object.keys(links).filter((key) => key.startsWith(k(name) + '|')).length;
    const n = subGroupsByHand(tax, name).length;
    if (!window.confirm(`Remove material type “${name}”?`
      + (n ? `\n\nIts ${plural(n, 'linked sub group')} ${n === 1 ? 'is' : 'are'} unlinked too` + (pairs ? ', with their specialities.' : '.') : '')
      + '\n\nNo item uses it, so nothing else changes.')) return;
    const ok = await apply((t, l) => ({ tax: removeMaterialType(t, name), links: dropSpecialtyLinksUnder(l, name) }), `✓ Removed material type ${name}.`);
    if (ok && k(mt) === k(name)) { setMt(''); setSg(''); }
  }

  // ── step 2: sub groups under the material type ────────────────────────────
  function pickSub(name) { setSg(name); setMsg(null); }
  async function linkSub(typed) {
    const name = canonical(typed, allSubs);
    if (subs.some((v) => k(v) === k(name))) { pickSub(name); flash('b', `${name} is already under ${mt} — selected it.`); return true; }
    const ok = await apply((t) => ({ tax: linkSubGroup(t, mt, name, true) }), `✓ ${name} linked under ${mt}. Now link its specialities.`);
    if (ok) setSg(name);
    return ok;
  }
  async function unlinkSub(name) {
    const hand = linkedByHand(links, mt, name).length;
    if (!window.confirm(`Unlink sub group “${name}” from ${mt}?`
      + (hand ? `\n\nThe ${plural(hand, 'speciality', 'specialities')} linked to ${mt} / ${name} ${hand === 1 ? 'is' : 'are'} unlinked too.` : '')
      + `\n\n${name} itself stays available under any other material type.`)) return;
    const ok = await apply((t, l) => ({ tax: linkSubGroup(t, mt, name, false), links: dropSpecialtyLinksUnder(l, mt, name) }), `✓ ${name} unlinked from ${mt}.`);
    if (ok && k(sg) === k(name)) setSg('');
  }

  // ── step 3: specialities under the pair ───────────────────────────────────
  async function linkSpec(typed) {
    const name = canonical(typed, allSpecs);
    if (specs.some((v) => k(v) === k(name))) { flash('b', `${name} is already linked to ${mt} / ${sg}.`); return true; }
    return apply((t, l) => ({ tax: t, links: setLink(l, mt, sg, name, true) }), `✓ ${name} linked to ${mt} / ${sg}.`);
  }
  async function unlinkSpec(name) {
    await apply((t, l) => ({ tax: t, links: setLink(l, mt, sg, name, false) }), `✓ ${name} unlinked from ${mt} / ${sg}.`);
  }

  const handTypes = new Set(tax.types.map(k));
  const typeItems = types.map((name) => {
    const items = itemsOfType[k(name)] || 0;
    const nSub = subGroupsOf(rows, tax, name).length;
    return {
      name,
      note: plural(nSub, 'sub group'),
      removable: !items && handTypes.has(k(name)),
      title: items ? `${plural(items, 'item')} in the Item Master` : 'Added here — no item uses it yet',
    };
  });
  const handSubs = new Set(subGroupsByHand(tax, mt).map(k));
  const subItems = subs.map((name) => {
    const n = subCount(name);
    return {
      name,
      note: n ? plural(n, 'item') : 'linked',
      removable: !n && handSubs.has(k(name)),
      title: n ? `${plural(n, 'item')} carry ${mt} / ${name} — change those items to unlink it` : `Linked here`,
    };
  });
  const handSpecs = new Set(linkedByHand(links, mt, sg).map(k));
  const specItems = specs.map((name) => {
    const n = specCount(name);
    return {
      name,
      note: n ? plural(n, 'item') : 'linked',
      removable: !n && handSpecs.has(k(name)),
      title: n ? `${plural(n, 'item')} carry this speciality under ${mt} / ${sg} — change those items to unlink it` : 'Linked here',
    };
  });

  return (
    <div className="card" aria-label="Material types, sub groups and specialities">
      <div className="ctitle">Material Types, Sub Groups &amp; Specialities</div>
      <div className="pg-sub" style={{ marginTop: 0, marginBottom: 10 }}>
        Pick a material type, then link the sub groups that belong under it, then the specialities of each sub group.
        On the Item Master, choosing a material type shows only its sub groups, and choosing a sub group shows only its specialities.
        An item already using a pair links it automatically.
      </div>
      {msg && <div className={'al al-' + msg.t} role="status">{msg.text}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <Column step={1} title="Material Types" label="Material types" hint="Click one to see its sub groups"
          items={typeItems} selected={mt} onSelect={pickType} onRemove={removeType} removeWord="Remove material type"
          empty="No material types yet — add the first one below.">
          <AddBox label="New material type" placeholder="New type" disabled={busy} onAdd={addType} />
        </Column>

        <Column step={2} title={mt ? `Sub Groups — ${mt}` : 'Sub Groups'} label="Sub groups under the material type"
          hint={mt ? 'Click one to see its specialities' : 'Pick a material type first'}
          items={subItems} selected={sg} onSelect={pickSub} onRemove={unlinkSub} removeWord="Unlink sub group"
          empty={mt ? `Nothing under ${mt} yet — link an existing sub group or add a new one below.` : '← Pick a material type to see the sub groups under it.'}>
          <LinkPicker label="Link an existing sub group" prompt="Link an existing sub group…" disabled={!mt || busy}
            options={mt ? allSubs.filter((v) => !subs.some((x) => k(x) === k(v))) : []} onLink={linkSub} />
          <AddBox label="New sub group" placeholder="New sub group" disabled={!mt || busy} onAdd={linkSub} />
        </Column>

        <Column step={3} title={sg ? `Specialities — ${sg}` : 'Specialities'} label="Specialities under the sub group"
          hint={mt && sg ? `${mt} / ${sg}` : 'Pick a sub group first'}
          items={specItems} onRemove={unlinkSpec} removeWord="Unlink speciality"
          empty={mt && sg
            ? `Nothing linked to ${mt} / ${sg} yet, so the Item Master offers every speciality here. Link the ones that belong.`
            : '← Pick a sub group to see its specialities.'}>
          <LinkPicker label="Link an existing speciality" prompt="Link an existing speciality…" disabled={!mt || !sg || busy}
            options={mt && sg ? allSpecs.filter((v) => !specs.some((x) => k(x) === k(v))) : []} onLink={linkSpec} />
          <AddBox label="New speciality" placeholder="New speciality" disabled={!mt || !sg || busy} onAdd={linkSpec} />
        </Column>
      </div>
    </div>
  );
}
