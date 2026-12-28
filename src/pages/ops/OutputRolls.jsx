// Client route-flow note (21.12): the output of every operation is an item of its own —
// <JSS>/<route option> (A31048/3A, A31048/5A …), and <JSS>/FG after the last operation. When a
// QC-cleared production order completes, the accepted quantity becomes output rolls of that
// item; set-up, wastage and what QC did not accept go to the waste item <JSS>/<option>-WS.
//
// The sticker (the client's format, generated automatically for every output roll):
//   <Item code>  + barcode of the roll id
//   <Description of the JSS / FG>
//   Roll ID: <I/P roll 1> + <I/P roll 2> + <adhesive id>   — the rolls it was made from
//   GRN:  roll id | adhesive id | ink id
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { V2Panel } from '../../components/V2Ui.jsx';
import { StickerStyles, Barcode, printStickers } from '../../components/RollSticker.jsx';
import { COMPANY_LOGO } from '../../lib/companyLogo.js';
import { num, prodLabel } from '../../lib/v6.js';
import { Table } from './ui.jsx';

const KIND = { SFG: 'Semi-finished', FG: 'Finished goods', WASTE: 'Waste' };
const day = (v) => {
  const m = String(v || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};
const ids = (r, type) => (r.inputs || []).filter((i) => i.type === type).map((i) => i.rollId);
/** The GRN / adhesive / ink boxes name the received rolls: the server follows earlier operations' rolls back to them. */
const grnIds = (r, type) => (r.origins ? r.origins : r.inputs || []).filter((i) => i.type === type).map((i) => i.rollId);

/** "PRINTING_2A" → "2A"; an operation without a route option keeps its key — as the server names the item. */
export function optionCode(key) {
  const k = String(key || '').trim().toUpperCase();
  const m = k.match(/^(?:.*_)?(\d{1,2}[A-Z])$/);
  return m ? m[1] : k;
}

/** "BLMU-12 + BLMU-15 + BLMU-30" — the input rolls, then adhesive, then ink. */
export function traceLine(r) {
  const all = [...ids(r, 'ROLL'), ...ids(r, 'ADHESIVE'), ...ids(r, 'INK')];
  return all.length ? all.join(' + ') : '—';
}

export function OutputSticker({ roll }) {
  const r = roll || {};
  const box = (list) => (list.length ? list.join(', ') : '—');
  return (
    <div className="bf-sticker" data-testid="output-sticker" aria-label={`Sticker ${r.rollCode}`}>
      <table className="bf-stk">
        <colgroup><col style={{ width: '27%' }} /><col style={{ width: '25%' }} /><col style={{ width: '22%' }} /><col style={{ width: '26%' }} /></colgroup>
        <tbody>
          <tr>
            <td className="logo"><img src={COMPANY_LOGO} alt="BLOOMFLEX" /></td>
            <td className="ic-k">Item code</td>
            <td className="ic-v" colSpan={2}>
              <div className="bf-sticker-code">{r.itemCode || '—'}</div>
              {r.rollCode ? <Barcode value={r.rollCode} /> : null}
              <div style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 700 }}>{r.rollCode}</div>
            </td>
          </tr>
          <tr><td className="k">Description</td><td className="v" colSpan={3}>{r.itemName || '—'}</td></tr>
          <tr><td className="k">Roll ID</td><td className="v" colSpan={3} style={{ fontFamily: 'monospace', fontSize: 11 }}>{traceLine(r)}</td></tr>
          <tr><td className="hdr" colSpan={2}>GRN roll ID</td><td className="hdr">Adhesive ID</td><td className="hdr">Ink ID</td></tr>
          <tr><td className="v c" colSpan={2}>{box(grnIds(r, 'ROLL'))}</td><td className="v c">{box(grnIds(r, 'ADHESIVE'))}</td><td className="v c">{box(grnIds(r, 'INK'))}</td></tr>
          <tr><td className="k">Quantity</td><td className="v">{`${num(r.qty)} ${r.uom || ''}`}</td><td className="k">Date</td><td className="v">{day(r.ts)}</td></tr>
          <tr><td className="k">Prod. order</td><td className="v">{r.poNo}{r.prodNo ? <div style={{ fontSize: 9 }}>{prodLabel({ ...r, status: 'RELEASED' })}</div> : null}</td><td className="k">Sale order</td><td className="v">{r.so}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function StickerModal({ rolls, onClose }) {
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 9700, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'flex-start',
      justifyContent: 'center', padding: '32px 16px', overflowY: 'auto' }} onClick={onClose}>
      <div className="card" role="dialog" aria-modal="true" aria-label="Output roll stickers" style={{ width: 'min(920px,96vw)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="ctitle" style={{ margin: 0 }}>🏷 Output roll stickers</div>
          <button className="btn btn-s" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <StickerStyles />
        <div className="bf-sticker-grid">{rolls.map((r) => <OutputSticker key={r.id} roll={r} />)}</div>
        {createPortal(<div className="bf-sticker-print" aria-hidden="true"><div className="bf-sticker-grid">{rolls.map((r) => <OutputSticker key={r.id} roll={r} />)}</div></div>, document.body)}
        <div className="act">
          <button className="btn btn-s" onClick={onClose}>Close</button>
          <button className="btn btn-g" onClick={printStickers}>🖨 {rolls.length === 1 ? 'Print sticker' : `Print all ${rolls.length} stickers`}</button>
        </div>
      </div>
    </div>, document.body);
}

/** Production order → Overview: the rolls this operation made, and their stickers. */
export default function OutputRolls({ p }) {
  const [show, setShow] = useState(null);
  const rolls = Array.isArray(p && p.outputRolls) ? p.outputRolls : [];
  const good = rolls.filter((r) => r.kind !== 'WASTE');
  return (
    <V2Panel title="Output — item and rolls" sub="What this operation made, booked as its own item: rolls for the next operation (or FG), and the set-up / wastage on the waste item."
      right={good.length > 0 ? <button className="btn btn-g" onClick={() => setShow(good)}>🏷 Print all stickers</button> : null}>
      <Table rows={rolls} rowKey={(r) => r.id} empty="Nothing booked yet — the output is booked when QC has cleared the order and it is completed." cols={[
        { label: 'Roll ID', render: (r) => <b style={{ fontFamily: 'monospace' }}>{r.rollCode}</b> },
        { label: 'Item', render: (r) => <><b>{r.itemCode}</b><div className="v6-muted">{r.itemName}</div></> },
        { label: 'Type', render: (r) => <span className={'v6-out-kind ' + String(r.kind).toLowerCase()}>{KIND[r.kind] || r.kind}</span> },
        { label: 'Quantity', render: (r) => `${num(r.qty)} ${r.uom || ''}` },
        { label: 'Made from', render: (r) => <span className="v6-out-trace">{r.kind === 'WASTE' ? '—' : traceLine(r)}</span> },
        { label: '', render: (r) => r.kind === 'WASTE' ? null : <button className="btn btn-s btn-sm" onClick={() => setShow([r])}>🏷 Sticker</button> },
      ]} />
      {show && <StickerModal rolls={show} onClose={() => setShow(null)} />}
    </V2Panel>
  );
}

/** QC → Complete: the accepted quantity split into output rolls; they must add up to it. */
export function RollSplit({ accepted, rolls, setRolls }) {
  const sum = rolls.reduce((a, v) => a + (Number(v) || 0), 0);
  const ok = Math.abs(sum - Number(accepted || 0)) < 0.0005 && rolls.every((v) => Number(v) > 0);
  return (
    <div className="v6-roll-split">
      <div className="v6-muted" style={{ marginBottom: 6 }}>Output rolls — one sticker each. They must add up to the {num(accepted)} accepted.</div>
      {rolls.map((v, i) => (
        <div key={i} className="v6-row" style={{ gap: 6, marginBottom: 4 }}>
          <span className="v6-muted" style={{ width: 52 }}>Roll {i + 1}</span>
          <input type="number" min="0" className="nospin" aria-label={`Roll ${i + 1} quantity`} value={v} style={{ width: 130 }}
            onChange={(e) => setRolls(rolls.map((x, j) => (j === i ? e.target.value : x)))} />
          {rolls.length > 1 && <button type="button" className="btn btn-s btn-sm" aria-label={`Remove roll ${i + 1}`} onClick={() => setRolls(rolls.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      <div className="v6-row" style={{ gap: 10, alignItems: 'center' }}>
        <button type="button" className="btn btn-s btn-sm" onClick={() => setRolls([...rolls, ''])}>＋ Add roll</button>
        <span role="status" className={ok ? 'v6-alt-ok' : 'v6-muted'}>Total {num(sum)} of {num(accepted)}{ok ? ' ✓' : ''}</span>
      </div>
    </div>
  );
}

export function rollSplitOk(accepted, rolls) {
  const sum = rolls.reduce((a, v) => a + (Number(v) || 0), 0);
  return rolls.length > 0 && rolls.every((v) => Number(v) > 0) && Math.abs(sum - Number(accepted || 0)) < 0.0005;
}
