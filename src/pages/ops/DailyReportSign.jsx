// The end of every daily production report: who prepared, checked and approved it, and the
// buttons for the next step. Shared by the Printing form and the other departments' forms.
import { useState } from 'react';
import { useAuth } from '../../auth.jsx';
import { v6, usePerms } from '../../lib/v6.js';
import { Confirm, Field } from './ui.jsx';

/** A signature time in the user's own time zone (the server sends UTC). */
const when = (v) => (v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '');

export default function DailyReportSign({ r, act, editable, dirty, blocked, save, onChanged, onDeleted }) {
  const { can } = usePerms();
  const { user } = useAuth();
  const [ret, setRet] = useState(null);
  const [del, setDel] = useState(false);
  const mine = (who) => who && who === user;
  async function step(a, msg, body) {
    const res = await act.run(() => v6.dailyReportAction(r.id, a, body), msg);
    if (res) onChanged();
    return res;
  }
  async function submit() {
    if (dirty && !(await save(true))) return;
    step('submit', 'Report submitted for checking.');
  }
  return (
    <>
      <div className="dpr-sign">
        <div><span>Prepared by</span><b>{r.preparedBy || '—'}</b><small>{when(r.preparedAt)}</small></div>
        <div><span>Checked by</span><b>{r.checkedBy || '—'}</b><small>{when(r.checkedAt)}</small></div>
        <div><span>Approved by</span><b>{r.approvedBy || '—'}</b><small>{when(r.approvedAt)}</small></div>
      </div>
      <div className="dpr-actions">
        {editable && <button className="btn btn-s dpr-del" onClick={() => setDel(true)}>Delete draft</button>}
        {editable && <button className="btn btn-b" disabled={act.busy || !dirty} onClick={() => save(false)}>{dirty ? 'Save draft' : 'Saved'}</button>}
        {editable && <button className="btn btn-g" disabled={act.busy || blocked} onClick={submit}>Submit for checking</button>}
        {r.status === 'SUBMITTED' && can('DPR_CHECK') && (mine(r.preparedBy)
          ? <span className="v6-muted">You prepared this report — someone else checks it.</span>
          : <button className="btn btn-g" disabled={act.busy} onClick={() => step('check', 'Report checked.')}>Mark checked</button>)}
        {r.status === 'CHECKED' && can('DPR_APPROVE') && (mine(r.preparedBy) || mine(r.checkedBy)
          ? <span className="v6-muted">You prepared or checked this report — someone else approves it.</span>
          : <button className="btn btn-g" disabled={act.busy} onClick={() => step('approve', 'Report approved.')}>Approve</button>)}
        {['SUBMITTED', 'CHECKED'].includes(r.status) && (can('DPR_CHECK') || can('DPR_APPROVE')) &&
          <button className="btn btn-s" onClick={() => setRet('')}>Return for correction</button>}
      </div>
      <Confirm open={ret !== null} title="Return the report for correction" busy={act.busy} confirmLabel="Return to production" disabled={!ret || !ret.trim()}
        onClose={() => setRet(null)} onConfirm={async () => { if (await step('return', 'Report returned to production.', { reason: ret })) setRet(null); }}>
        <Field label="What needs correcting (required)"><textarea rows={3} aria-label="Return reason" value={ret || ''} onChange={(e) => setRet(e.target.value)} /></Field>
      </Confirm>
      <Confirm open={del} danger title="Delete this draft report" busy={act.busy} confirmLabel="Delete draft" onClose={() => setDel(false)}
        onConfirm={async () => { if (await act.run(() => v6.deleteDailyReport(r.id), 'Draft deleted.')) { setDel(false); onDeleted(); } }}>
        <p>The draft for {r.reportDate} shift {r.shift} and everything entered in it is deleted.</p>
      </Confirm>
    </>
  );
}
