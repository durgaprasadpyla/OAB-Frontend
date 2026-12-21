// Client 19.12 — Operations go-live (Super Admin): "start 21 Dec · old and current sale
// orders will also migrate to the new flow · make an arrangement to return to the old flow
// if the new flow is throwing errors".
//  1. Start date — recorded and shown to everyone.
//  3. Bring open orders into Operations — preview first; orders whose JSS has no approved
//     Specifications + Route are listed with the reason and left out (re-run after approving).
//  2. The switch — OFF returns every login to the old screens (Planning board, Daily Update
//     dispatch, Invoice without the Operations limits; new SOs without the JSS gate).
//     Operations starts no new production run or dispatch while OFF. Nothing is deleted.
import { useState } from 'react';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, num, useLoad } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Table, useAction } from './ui.jsx';

const day = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : String(v || ''); };
const when = (ts) => (ts ? new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDate = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'not set');

const HIST = { ON: 'Switched ON', OFF: 'Switched OFF — old flow', MIGRATE: 'Orders moved in', START_DATE: 'Start date set' };

/** The audit details in words: a reason, a start date, or how many orders moved in. */
export function histDetails(raw) {
  let d = raw;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return d || '—'; } }
  if (!d || typeof d !== 'object') return '—';
  const out = [];
  if (d.reason) out.push(`Reason: ${d.reason}`);
  if (d.startDate) out.push(`Start date ${day(d.startDate)}`);
  if (d.added != null) out.push(`${d.added} order${Number(d.added) === 1 ? '' : 's'} moved in${d.leftOut ? `, ${d.leftOut} left out` : ''}`);
  return out.length ? out.join(' · ') : '—';
}

export default function GoLive() {
  const st = useLoad(() => v6.flow(), []);
  const pv = useLoad(() => v6.flowPreview(), []);
  const act = useAction();
  const [start, setStart] = useState(null);
  const [off, setOff] = useState(null);
  const [onAsk, setOnAsk] = useState(false);
  const [moveAsk, setMoveAsk] = useState(false);
  const f = st.data || {};
  const ready = (pv.data && pv.data.ready) || [];
  const blocked = (pv.data && pv.data.blocked) || [];

  async function saveStart() {
    const r = await act.run(() => v6.setFlow({ startDate: start }), `Start date set to ${fmtDate(start)}.`);
    if (r) { setStart(null); st.reload(); }
  }
  async function switchTo(on, reason) {
    const r = await act.run(() => v6.setFlow({ on, reason }), on ? 'Operations flow switched ON.' : 'Switched back to the old flow. Every login uses the old screens again.');
    if (r) { setOff(null); setOnAsk(false); st.reload(); }
  }
  async function migrate() {
    const r = await act.run(() => v6.flowMigrate(), null);
    if (r) {
      act.setMsg({ text: `${r.added} open order${r.added === 1 ? '' : 's'} moved into Operations.${r.blocked.length ? ` ${r.blocked.length} left out — see the list below.` : ''}` });
      setMoveAsk(false); st.reload(); pv.reload();
    }
  }

  return (
    <V2Page crumb="BLOOMFLEX / GO-LIVE" title="Operations go-live"
      subtitle="Start date, moving the open sale orders into Operations, and the switch back to the old flow if Operations gives trouble.">
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <Loading state={st}>
        <V2Metrics items={[
          { label: 'Operations flow', value: f.on ? 'ON' : 'OFF — old flow', tone: f.on ? 'good' : 'warn' },
          { label: 'Start date', value: fmtDate(f.startDate) },
          { label: 'Orders in Operations', value: num(f.ordersInOperations), tone: 'blue' },
          { label: 'Open orders still outside', value: num(ready.length + blocked.length), tone: ready.length + blocked.length ? 'warn' : 'good' },
        ]} />

        <div className="v6-grid2">
          <V2Panel title="1 · Start date" sub="The day every new sale order goes through Operations. Shown to every login.">
            <div style={{ padding: 12 }}>
              <div className="v6-row" style={{ alignItems: 'flex-end' }}>
                <Field label="Operations start date">
                  <input type="date" aria-label="Operations start date" value={start ?? (f.startDate || '')} onChange={(e) => setStart(e.target.value)} />
                </Field>
                <button className="btn btn-g" disabled={act.busy || start === null || !start} onClick={saveStart}>Save date</button>
              </div>
            </div>
          </V2Panel>

          <V2Panel title="2 · Switch" sub={f.on ? 'ON: Operations is the flow. OFF goes back to the old screens for every order.' : 'OFF: every login uses the old screens. Nothing in Operations was deleted.'}>
            <div style={{ padding: 12 }}>
              <div className={'v6-flow-state ' + (f.on ? 'on' : 'off')} role="status">
                <b>{f.on ? '● Operations flow is ON' : '● Old flow — Operations is switched OFF'}</b>
                {f.changedBy && <span>Last changed by {f.changedBy}, {when(f.changedAt)}{f.note ? ` — “${f.note}”` : ''}</span>}
              </div>
              {f.on
                ? <button className="btn btn-r" style={{ marginTop: 10 }} onClick={() => setOff({ reason: '' })}>Return to the old flow…</button>
                : <button className="btn btn-g" style={{ marginTop: 10 }} onClick={() => setOnAsk(true)}>Switch Operations back ON…</button>}
              <ul className="v6-muted" style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
                <li><b>OFF:</b> Planning board, Daily Update dispatch and Invoice work for every order as before Operations; a new SO does not need an approved JSS.</li>
                <li>Operations stays readable, but starts no new production run or dispatch. Orders already running can be finished.</li>
                <li><b>Back ON:</b> run step 3 again to bring in the orders created meanwhile.</li>
              </ul>
            </div>
          </V2Panel>
        </div>

        <V2Panel title="3 · Bring the open sale orders into Operations"
          sub="Every open order (balance left, not closed) not yet in Operations. Orders whose JSS has no approved Specifications + Route are left out with the reason — approve the JSS and run this again."
          right={<button className="btn btn-g" disabled={act.busy || !ready.length} onClick={() => setMoveAsk(true)}>Move {num(ready.length)} order{ready.length === 1 ? '' : 's'} into Operations</button>}>
          <Loading state={pv}>
            <div style={{ padding: '4px 14px 10px' }}>
              <h4 className="v6-subhead">Ready to move ({ready.length})</h4>
              <Table rows={ready} empty="Nothing left to move — every open order with an approved JSS is in Operations." cols={[
                { label: 'SO', key: 'so' }, { label: 'JSS', render: (r) => `${r.spec} v${r.jssVersion}` }, { label: 'Customer', key: 'customer' },
                { label: 'Job', key: 'jobName' }, { label: 'Balance', render: (r) => num(r.balance) }]} />
              {blocked.length > 0 && <>
                <h4 className="v6-subhead" style={{ color: '#8a5a00' }}>Left out — needs the JSS approved first ({blocked.length})</h4>
                <Table rows={blocked} cols={[
                  { label: 'SO', key: 'so' }, { label: 'JSS', key: 'spec' }, { label: 'Customer', key: 'customer' },
                  { label: 'Job', key: 'jobName' }, { label: 'Balance', render: (r) => num(r.balance) },
                  { label: 'Why', render: (r) => <span style={{ whiteSpace: 'normal' }}>{r.reason}</span> }]} />
              </>}
            </div>
          </Loading>
        </V2Panel>

        {(f.history || []).length > 0 && (
          <V2Panel title="History">
            <Table rows={f.history} cols={[{ label: 'When', render: (h) => when(h.ts) }, { label: 'What', render: (h) => HIST[h.action] || h.action }, { label: 'By', key: 'actor' },
              { label: 'Details', render: (h) => <span style={{ whiteSpace: 'normal' }}>{histDetails(h.details)}</span> }]} />
          </V2Panel>)}
      </Loading>

      <Confirm open={moveAsk} title="Move the open sale orders into Operations" busy={act.busy} confirmLabel={`Move ${ready.length}`} onClose={() => setMoveAsk(false)} onConfirm={migrate}>
        <p>{ready.length} open order{ready.length === 1 ? '' : 's'} will show in Operations → Sales Orders, on their JSS’s approved version, ready for the material check and planning there.</p>
        <p className="v6-muted">The old screens keep working for an order until it is planned or dispatched in Operations. {blocked.length ? `${blocked.length} order(s) stay outside until their JSS is approved.` : ''}</p>
      </Confirm>
      <Confirm open={!!off} danger title="Return to the old flow" busy={act.busy} confirmLabel="Switch OFF" disabled={!off || !off.reason.trim()}
        onClose={() => setOff(null)} onConfirm={() => switchTo(false, off.reason.trim())}>
        <p>Every login goes back to the old screens for every order. Operations starts no new production run or dispatch. Nothing is deleted; switch it back on any time.</p>
        <Field label="Reason (required)"><textarea rows={2} aria-label="Reason for switching off" value={off ? off.reason : ''}
          placeholder="e.g. Planner showing errors — back to the old board until fixed" onChange={(e) => setOff({ reason: e.target.value })} /></Field>
      </Confirm>
      <Confirm open={onAsk} title="Switch the Operations flow back ON" busy={act.busy} confirmLabel="Switch ON" onClose={() => setOnAsk(false)} onConfirm={() => switchTo(true, '')}>
        <p>Operations becomes the flow again. Orders created while it was off are not in Operations yet — move them in with step 3.</p>
      </Confirm>
    </V2Page>
  );
}
