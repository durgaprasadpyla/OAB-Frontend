// Client 28.12: the daily production reports of Blown Film (BLM/PRD/F/01), Lamination (F/08),
// Slitting (F/10) and Pouching (F/12). The server sends the form's definition with the report, so
// one screen and one printout draw all four; grey boxes are worked out and cannot be typed.
import PrintArea from './PrintArea.jsx';
import DailyReportSign from './DailyReportSign.jsx';
import { useEffect, useMemo, useState } from 'react';
import { V2Panel } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, usePerms } from '../../lib/v6.js';
import { blocker, colTotal, computed, formTotals, totalCards } from '../../lib/dailyReport.js';
import { Banner, Field, Loading, Status, useAction } from './ui.jsx';

const s = (v) => (v === null || v === undefined ? '' : String(v));
const strings = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, s(v)]));

function toForm(r) {
  const tables = {};
  r.form.sections.filter((x) => x.kind === 'table').forEach((t) => {
    const have = ((r.tables || {})[t.key] || []).map(strings);
    // the lines printed on the form are always there, in its order
    tables[t.key] = t.rows ? t.rows.map((x) => ({ ...(have.find((h) => h.key === x.key) || {}), key: x.key })) : have;
  });
  return { version: r.version, fields: strings(r.fields), tables, wastage: strings(r.wastage), remarks: s(r.remarks), reconciliation: s(r.reconciliation) };
}

/** Sections marked half stand side by side, two at a time. */
function inPairs(sections) {
  const out = [];
  sections.forEach((x) => {
    const last = out[out.length - 1];
    if (x.half && last && last.length === 1 && last[0].half) last.push(x); else out.push([x]);
  });
  return out;
}

const WIDTH = { text: 90, num: 80, time: 92, code: 140, roll: 130 };
const colWidth = (c) => (c.wide ? 140 : WIDTH[c.type] || 90);
const tableWidth = (x) => x.columns.reduce((a, c) => a + colWidth(c), x.rows ? 150 : 30);
/** Side by side, each gets room for its own columns. */
const share = (x) => `minmax(0,${x.kind === 'table' ? tableWidth(x) : 260}fr)`;

export default function DailyReportForm({ id, onChanged, onDeleted }) {
  const st = useLoad(() => v6.dailyReport(id), [id]);
  const r = st.data;
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [printing, setPrinting] = useState(false);
  const act = useAction();
  const { can } = usePerms();
  useEffect(() => { if (r) { setF(toForm(r)); setDirty(false); } }, [r]);
  useEffect(() => {
    if (!printing) return undefined;
    const t = setTimeout(() => { window.print(); setPrinting(false); }, 50);
    return () => clearTimeout(t);
  }, [printing]);
  const d = useMemo(() => (r && f ? computed(r.form, f) : null), [r, f]);
  if (!r || !f) return <Loading state={st}>{null}</Loading>;
  const { form } = r;
  const po = r.po || {};
  const t = formTotals(form.code, d);
  const stop = blocker(form.code, t);
  const editable = r.status === 'DRAFT' && can('PO_EXECUTE');
  const upd = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const setRows = (key, rows) => upd({ tables: { ...f.tables, [key]: rows } });
  const setCell = (key, i, k, v) => setRows(key, f.tables[key].map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  async function save(quiet) {
    const res = await act.run(() => v6.saveDailyReport(id, f), quiet ? undefined : 'Report saved.');
    if (res) { st.reload(); onChanged(); }
    return res;
  }

  function box(b, label, value, calculated, onChange) {
    if (b.calc) return <output className="dpr-calc" aria-label={label}>{calculated === null || calculated === undefined ? '—' : num(calculated, 3)}</output>;
    const common = { 'aria-label': label, value: value || '', onChange: (e) => onChange(e.target.value) };
    if (b.type === 'code' || b.type === 'roll') {
      const opts = b.type === 'code' ? Object.entries(b.options).map(([k, l]) => [k, /^\d+$/.test(k) ? `${k}. ${l}` : l])
        : [...new Set((f.tables[b.from] || []).map((x) => x.rollNo).filter(Boolean))].map((x) => [x, x]);
      if (value && !opts.some(([k]) => k === value)) opts.push([value, `${value} (not listed)`]);
      return <select className="v6-cell" disabled={!editable} {...common}><option value="">—</option>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
    }
    if (b.type === 'num') return <input className="v6-cell nospin dpr-num" type="number" min={0} step="any" readOnly={!editable} {...common} />;
    return <input className="v6-cell" type={b.type === 'time' ? 'time' : 'text'} maxLength={b.type === 'text' ? 200 : undefined} readOnly={!editable} {...common} />;
  }

  function section(x) {
    if (x.kind === 'fields') {
      return (<section key={x.title}><h4>{x.title}</h4><div className="dpr-head">
        {x.title === 'Job' && <>
          <div className="dpr-ro"><span>Customer</span><b>{po.customer || '—'}</b></div>
          <div className="dpr-ro"><span>SKU name</span><b title={po.jobName || po.spec}>{po.jobName || po.spec}</b></div>
          <div className="dpr-ro"><span>Sale order / S.O. qty</span><b>{po.so} · {num(po.orderQty)}</b></div>
          <div className="dpr-ro"><span>Job code / production order</span><b title={`${po.spec} · ${po.poNo}`}>{po.spec} · {po.poNo}</b></div></>}
        {x.fields.map((b) => <Field key={b.key} label={b.label}>{box(b, b.label, f.fields[b.key], d.fields[b.key], (v) => upd({ fields: { ...f.fields, [b.key]: v } }))}</Field>)}
      </div></section>);
    }
    if (x.kind === 'waste') {
      return (<section key="waste"><h4>{x.title}</h4><div className="dpr-waste">
        {Object.entries(x.items).map(([k, l]) => <label key={k}><span>{l}</span>{box({ type: 'num' }, `Wastage ${l}`, f.wastage[k], null, (v) => upd({ wastage: { ...f.wastage, [k]: v } }))}</label>)}
        <label className="tot"><span>Total</span><b>{num(t.wastageKg, 3)}</b></label>
      </div></section>);
    }
    const rows = f.tables[x.key], cols = x.columns, own = !x.rows;
    const totals = own && cols.some((c) => c.total);
    return (
      <section key={x.key}><h4>{x.title}</h4>
        <div className="dpr-scroll">
          <table className="v6-table dpr-table dpr-form" style={{ minWidth: tableWidth(x) }}>
            <thead><tr>{!own && <th style={{ width: 150 }}>{x.first}</th>}{cols.map((c) => <th key={c.key} style={{ width: colWidth(c) }}>{c.label}</th>)}{own && editable && <th style={{ width: 30 }} />}</tr></thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={own ? i : row.key}>
                  {!own && <th scope="row">{x.rows[i].label}</th>}
                  {cols.map((c) => <td key={c.key}>{box(c, own ? `${x.title}: ${c.label} ${i + 1}` : `${x.rows[i].label}: ${c.label}`, row[c.key], d.tables[x.key][i][c.key], (v) => setCell(x.key, i, c.key, v))}</td>)}
                  {own && editable && <td><button className="dpr-x" aria-label={`Remove ${x.add} ${i + 1}`} onClick={() => setRows(x.key, rows.filter((_, j) => j !== i))}>×</button></td>}
                </tr>))}
              {own && !rows.length && <tr><td colSpan={cols.length + (editable ? 1 : 0)} className="v6-muted">Nothing entered yet.</td></tr>}
              {totals && rows.length > 0 && <tr className="dpr-tot">{cols.map((c, i) => <td key={c.key} className={c.type === 'num' ? 'dpr-num' : ''}>{i === 0 ? 'Total' : c.total ? num(colTotal(d.tables[x.key], c.key), 3) : ''}</td>)}{editable && <td />}</tr>}
            </tbody>
          </table>
        </div>
        {own && editable && <button className="btn btn-s" onClick={() => setRows(x.key, [...rows, {}])}>＋ {x.add}</button>}
      </section>);
  }

  const [head, ...rest] = form.sections;
  return (
    <>
      <V2Panel title={`Daily Production Report – ${form.name} · ${r.reportDate} · Shift ${r.shift}`}
        sub={`${po.poNo} · ${prodLabel(po) || ''} · ${r.machineCode ? `${r.machineCode} ${r.machineName || ''}` : ''}`}
        right={<div className="v6-row"><Status value={r.status} />
          <button className="btn btn-s" disabled={dirty} title={dirty ? 'Save the report first' : ''} onClick={() => setPrinting(true)}>⎙ Print</button></div>}>
        <div className="dpr-body">
          <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
          {r.status === 'DRAFT' && r.returnReason && <div className="al al-y" role="alert">Returned for correction: {r.returnReason}</div>}
          {!editable && r.status === 'DRAFT' && <p className="v6-muted">Read-only — production fills in this report.</p>}
          {section(head)}
          <div className="dpr-summary" role="status" aria-label="Report totals">
            {totalCards(form.code, t, d).map(([l, v, u, bad]) => <div key={l} className={bad ? 'bad' : ''}><span>{l}</span><b>{v === null ? '—' : `${num(v, 1)} ${u}`}</b></div>)}
          </div>
          {stop && <div className="al al-r" role="alert">{stop}</div>}
          {form.code === 'LAMINATION' && t.balanceKg === null && <p className="v6-muted">The balance shows once the adhesive solid used is filled in, because the laminate weighs both films and the adhesive.</p>}
          {!stop && t.balanceKg < 0 && <div className="al al-y" role="alert">Output and wastage are more than the material used — check the weights.</div>}
          {inPairs(rest).map((g) => (g.length === 2 ? <div key={g[0].key || g[0].title} className="dpr-pair" style={{ '--pair': g.map(share).join(' ') }}>{g.map(section)}</div> : section(g[0])))}
          <div className="dpr-two">
            <Field label="Remarks"><textarea rows={2} aria-label="Remarks" maxLength={1000} readOnly={!editable} value={f.remarks} onChange={(e) => upd({ remarks: e.target.value })} /></Field>
            <Field label="Re-conciliation"><textarea rows={2} aria-label="Re-conciliation" maxLength={1000} readOnly={!editable} value={f.reconciliation} onChange={(e) => upd({ reconciliation: e.target.value })} /></Field>
          </div>
          <DailyReportSign r={r} act={act} editable={editable} dirty={dirty} blocked={!!stop} save={save} onChanged={() => { st.reload(); onChanged(); }} onDeleted={onDeleted} />
        </div>
      </V2Panel>
      {printing && <PrintArea><FormPaper r={r} /></PrintArea>}
    </>
  );
}

/** The printout: the same boxes as the client's paper form, with its number, on A4 landscape. */
export function FormPaper({ r }) {
  const { form } = r;
  const po = r.po || {};
  const d = computed(form, toForm(r));
  const t = formTotals(form.code, d);
  const show = (b, v) => (v === null || v === undefined || v === '' ? '' : b.type === 'code' ? b.options[v] || v : b.calc ? num(v, 3) : v);
  const meta = (l, v) => <div key={l}><span>{l}</span><b>{v || ' '}</b></div>;
  const section = (x) => {
    if (x.kind === 'fields') return <div key={x.title}><div className="sec">{x.title}</div><div className="metas">{x.fields.map((b) => meta(b.label, show(b, d.fields[b.key])))}</div></div>;
    if (x.kind === 'waste') {
      const items = Object.entries(x.items);
      return (<div key="waste"><div className="sec">{x.title}</div><table><tbody>
        {Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => <tr key={i}>{[items[2 * i], items[2 * i + 1]].map((e, j) => (e ? [<td key={`${j}l`}>{e[1]}</td>, <td key={`${j}v`}>{d.wastage[e[0]] || ''}</td>] : <td key={j} colSpan={2} />))}</tr>)}
        <tr><th colSpan={3}>Total</th><th>{num(t.wastageKg, 3)}</th></tr></tbody></table></div>);
    }
    const rows = d.tables[x.key], own = !x.rows;
    const lines = own ? [...rows, ...Array.from({ length: Math.max(0, Math.min(x.blank || 0, 3) - rows.length) }, () => null)] : rows;
    return (<div key={x.key}><div className="sec">{x.title}</div><table>
      <thead><tr>{!own && <th>{x.first}</th>}{x.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
      <tbody>{lines.map((row, i) => <tr key={i}>{!own && <td>{x.rows[i].label}</td>}{x.columns.map((c) => <td key={c.key}>{row ? show(c, row[c.key]) : ''}</td>)}</tr>)}
        {own && x.columns.some((c) => c.total) && <tr>{x.columns.map((c, i) => <th key={c.key}>{i === 0 ? 'Total' : c.total ? num(colTotal(rows, c.key), 3) : ''}</th>)}</tr>}</tbody></table></div>);
  };
  const [head, ...rest] = form.sections;
  return (
    <div className="v6-paper dpr-paper dpr-dept">
      <div className="banner">
        <div><h2>BLOOMFLEX</h2><div>Flexible packaging solutions · short runs</div></div>
        <h2 style={{ alignSelf: 'center' }}>{form.title}</h2>
        <div style={{ textAlign: 'right' }}>Doc. No: {form.docNo}<br />Rev. No: 00<br />Effective Date: 01/01/2023</div>
      </div>
      <div className="metas">
        {[['Customer', po.customer], ['SKU name', po.jobName || po.spec], ['Sale order no / qty', `${po.so} / ${num(po.orderQty)}`], ['Job code', po.spec], ['Production order', `${po.poNo}${po.prodNo ? ` · ${prodLabel(po)}` : ''}`],
          ['Machine', `${r.machineCode || ''} ${r.machineName || ''}`], ['Date / shift', `${r.reportDate} · ${r.shift}`]].map(([l, v]) => meta(l, v))}
        {head.fields.map((b) => meta(b.label, show(b, d.fields[b.key])))}
      </div>
      {inPairs(rest).map((g) => (g.length === 2 ? <div key={g[0].key || g[0].title} className="dpr-paper-two">{g.map(section)}</div> : section(g[0])))}
      <div className="sec">Totals</div>
      <div className="metas">{[...totalCards(form.code, t, d), ...(form.code !== 'BLOWN' && d.tables.downtime ? [['Total downtime', t.downtimeMin, 'min']] : [])].map(([l, v, u]) => meta(l, v === null ? '' : `${num(v, 3)} ${u}`))}</div>
      <div className="dpr-paper-two"><div><div className="sec">Remarks</div>{r.remarks || ' '}</div><div><div className="sec">Re-conciliation</div>{r.reconciliation || ' '}</div></div>
      {form.code === 'BLOWN' && <div style={{ marginTop: 6 }}>Total RM used + RM mixing balances + closing balance = total consumed + opening balances = total net weight</div>}
      <div className="sign"><div>Prepared by: {r.preparedBy || ''}</div><div>Checked by: {r.checkedBy || ''}</div><div>Approved by: {r.approvedBy || ''}</div></div>
    </div>
  );
}
