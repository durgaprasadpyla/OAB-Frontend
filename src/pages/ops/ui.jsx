// Small shared building blocks for the V6 Operations screens.
import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { V2Badge } from '../../components/V2Ui.jsx';
import { STATUS_LABEL, tone } from '../../lib/v6.js';

export function Status({ value }) {
  if (!value) return null;
  return <V2Badge tone={tone(value)}>{STATUS_LABEL[value] || String(value).replace(/_/g, ' ')}</V2Badge>;
}

export function Loading({ state, children }) {
  if (state.loading && !state.data) return <div className="v6-empty">Loading…</div>;
  if (state.error) return <div className="al al-r" role="alert">{state.error}</div>;
  return children;
}

export function Banner({ msg, onClose }) {
  if (!msg) return null;
  return (
    <div className={'al ' + (msg.err ? 'al-r' : 'al-g')} role={msg.err ? 'alert' : 'status'} style={{ justifyContent: 'space-between' }}>
      <span>{msg.text}</span>
      {onClose && <button className="btn btn-s" style={{ height: 22 }} onClick={onClose} aria-label="Dismiss">✕</button>}
    </div>
  );
}

/** Runs an async action with busy state and a result/err banner. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function run(fn, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (okText) setMsg({ text: okText });
      return r;
    } catch (e) {
      setMsg({ err: true, text: e.message || String(e) });
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, msg, setMsg, run };
}

export function Field({ label, children, hint }) {
  return (
    <div className="fg">
      <label>{label}</label>
      {children}
      {hint && <span className="v6-muted">{hint}</span>}
    </div>
  );
}

/** A confirmation dialog for the critical actions (release, stop, QC, dispatch …). */
export function Confirm({ open, title, children, confirmLabel = 'Confirm', danger, busy, onConfirm, onClose, disabled }) {
  return (
    <Modal open={open} title={title} onClose={onClose}
      footer={<>
        <button className="btn btn-s" onClick={onClose} disabled={busy}>Cancel</button>
        <button className={'btn ' + (danger ? 'btn-r' : 'btn-g')} onClick={onConfirm} disabled={busy || disabled}>{busy ? 'Working…' : confirmLabel}</button>
      </>}>
      {children}
    </Modal>
  );
}

export function Table({ cols, rows, empty = 'Nothing to show.', rowKey, onRow, selected }) {
  if (!Array.isArray(rows) || rows.length === 0) return <div className="v6-empty">{empty}</div>;
  return (
    <div className="v6-wrap">
      <table className="v6-table">
        <thead><tr>{cols.map((c) => <th key={c.key || c.label}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r) : i} onClick={onRow ? () => onRow(r) : undefined}
              style={{ cursor: onRow ? 'pointer' : undefined, background: selected && selected(r) ? '#f3f8ff' : undefined }}>
              {cols.map((c) => <td key={c.key || c.label}>{c.render ? c.render(r) : (r[c.key] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Production orders the system moved because a prerequisite overran (or could not move). */
export function AutoMoves({ moves }) {
  if (!moves || !moves.length) return null;
  const ok = moves.filter((m) => !m.error), bad = moves.filter((m) => m.error);
  return (
    <div className="al al-y" role="status" style={{ marginBottom: 10 }}>
      {ok.length > 0 && <div><b>Moved automatically — a prerequisite operation overran:</b> {ok.map((m) => `${m.poNo} ${m.from} → ${m.to} on ${m.machine}`).join(' · ')}</div>}
      {bad.map((m) => <div key={m.poNo}><b>{m.poNo}</b> could not be moved automatically ({m.error}) — reschedule it.</div>)}
    </div>
  );
}
