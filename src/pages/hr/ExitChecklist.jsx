import { useEffect, useRef, useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, today } from '../../lib/format.js';
import { COMPANY, INVOICE_DOC } from '../../lib/company.js';
import { COMPANY_LOGO } from '../../lib/companyLogo.js';
import { printElement, elementToPDF } from '../../lib/pdf.js';
import { TypeTag } from '../MyTasks.jsx';
import { err, ovlStyle, sheetStyle, experienceText } from './ui.jsx';
import DateInput from '../../components/DateInput.jsx';

// HRMS (Dec 2026) — marking an employee as left.
//
//   • Equipment: a Yes / No per item — returned?
//   • Soft assignments: a Yes / No per login — disabled?
//   • Every live task of the employee goes to someone current in the same department
//     (each task may go to a different person) — or is stopped.
//   • Only when every answer is Yes are the Experience letter and the Conduct letter
//     generated, from the company's template, with space for the HR's signature.
// Things often come back after the last day: the same checklist stays open on the
// Left employees list until everything is in.

const GONE = ['Left', 'Resigned', 'Terminated', 'Inactive'];

function YesNo({ name, value, onChange, yes = 'Yes', no = 'No', label }) {
  return (
    <div style={{ display: 'flex', gap: 14 }} role="radiogroup" aria-label={label}>
      <label className="cb"><input type="radio" name={name} checked={value === true} onChange={() => onChange(true)} /><span>{yes}</span></label>
      <label className="cb"><input type="radio" name={name} checked={value === false} onChange={() => onChange(false)} /><span>{no}</span></label>
    </div>
  );
}

const longDate = (iso) => (iso ? new Date(String(iso).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '________');

/** The company's letter, A4. kind = 'experience' | 'conduct'. */
export function Letter({ kind, emp, conduct = 'good' }) {
  const name = emp.fullName;
  const role = <>{emp.designation ? <> as <b>{emp.designation}</b></> : null}{emp.department ? <> in the <b>{emp.department}</b> department</> : null}</>;
  const P = { margin: '0 0 14px' };   // the app's CSS zeroes paragraph margins
  const exp = emp.experienceText || experienceText(emp.joiningDate, emp.exitDate);
  return (
    <div className="hr-letter" style={{ width: 760, minHeight: 1040, background: '#fff', color: '#111', padding: '40px 56px', boxSizing: 'border-box', fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 15, lineHeight: 1.65 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, borderBottom: '2px solid #0a5aa0', paddingBottom: 12 }}>
        <img src={COMPANY_LOGO} alt="" style={{ height: 54 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: 18, color: '#0a5aa0' }}>{COMPANY.name}</div>
          <div style={{ fontFamily: 'Arial, sans-serif', fontSize: 10, color: '#444', lineHeight: 1.4 }}>{INVOICE_DOC.addressLines[0]}</div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', margin: '22px 0 26px', fontSize: 14 }}>
        <span>Ref: HR/{kind === 'experience' ? 'EXP' : 'CON'}/{emp.empCode || emp.id}</span>
        <span>Date: {longDate(today())}</span>
      </div>
      <div style={{ textAlign: 'center', fontWeight: 700, letterSpacing: 1, marginBottom: 6 }}>TO WHOMSOEVER IT MAY CONCERN</div>
      <div style={{ textAlign: 'center', fontWeight: 700, textDecoration: 'underline', marginBottom: 26 }}>
        {kind === 'experience' ? 'EXPERIENCE CERTIFICATE' : 'CONDUCT CERTIFICATE'}
      </div>
      {kind === 'experience' ? (
        <>
          <p style={P}>This is to certify that <b>{name}</b>{emp.empCode ? <> (Employee ID {emp.empCode})</> : null} was employed with <b>{COMPANY.name}</b>
            {role} from <b>{longDate(emp.joiningDate)}</b> to <b>{longDate(emp.exitDate)}</b>
            {exp && exp !== '-' ? <>, a total of {exp}</> : null}.</p>
          <p style={P}>During this period {name} carried out the responsibilities entrusted with sincerity and diligence.</p>
          <p style={P}>We wish {name} every success in the years ahead.</p>
        </>
      ) : (
        <>
          <p style={P}>This is to certify that <b>{name}</b>{emp.empCode ? <> (Employee ID {emp.empCode})</> : null} worked with <b>{COMPANY.name}</b>
            {role} from <b>{longDate(emp.joiningDate)}</b> to <b>{longDate(emp.exitDate)}</b>.</p>
          <p style={P}>During the period of employment, {name}&rsquo;s conduct and character were found to be <b>{conduct}</b>.</p>
          <p style={P}>All company equipment has been returned and every company login has been closed. This certificate is issued on request.</p>
        </>
      )}
      <div style={{ marginTop: 70 }}>
        <div>For <b>{COMPANY.name}</b></div>
        <div style={{ height: 80, width: 260, borderBottom: '1px solid #333', margin: '10px 0 6px' }} aria-label="Signature space" />
        <div style={{ fontWeight: 700 }}>Authorised Signatory</div>
        <div>Human Resources</div>
      </div>
    </div>
  );
}

export function LetterView({ kind, emp, onClose }) {
  const ref = useRef(null);
  const [conduct, setConduct] = useState('good');
  const title = kind === 'experience' ? 'Experience letter' : 'Conduct letter';
  return (
    <div style={{ ...ovlStyle, zIndex: 9700 }} onClick={onClose}>
      <div style={{ ...sheetStyle, maxWidth: 820 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>{title} — {emp.fullName}</div>
          <span style={{ flex: 1 }} />
          {kind === 'conduct' && (
            <label style={{ fontSize: 12 }}>Conduct found to be{' '}
              <select value={conduct} onChange={(e) => setConduct(e.target.value)} aria-label="Conduct wording">
                <option value="good">good</option><option value="very good">very good</option><option value="satisfactory">satisfactory</option>
              </select>
            </label>
          )}
          <button className="btn btn-s" onClick={() => printElement(ref.current)}>🖨 Print</button>
          <button className="btn btn-s" onClick={() => elementToPDF(ref.current, `${title.replace(' ', '_')}_${emp.empCode || emp.id}.pdf`).catch((e) => window.alert(err(e)))}>⬇ PDF</button>
          <button className="btn btn-s" onClick={onClose}>✕ Close</button>
        </div>
        <div style={{ overflow: 'auto', background: '#eef1f5', padding: 12, borderRadius: 8 }}>
          <div ref={ref} style={{ width: 760, margin: '0 auto' }}><Letter kind={kind} emp={emp} conduct={conduct} /></div>
        </div>
      </div>
    </div>
  );
}

/**
 * mode 'leave'     — the checklist before marking as left (reason, last day, tasks).
 * mode 'clearance' — after leaving: the Yes / No answers as things come back, and the letters.
 */
export default function ExitChecklist({ emp, mode = 'leave', reasons, onClose, onDone }) {
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const [lwd, setLwd] = useState(today());
  const [reason, setReason] = useState('');
  const [assets, setAssets] = useState({});     // id → returned
  const [access, setAccess] = useState({});     // id → disabled
  const [plan, setPlan] = useState({});         // taskId → employeeId | 'cancel'
  const [mgr, setMgr] = useState({});           // reportee id → new reporting manager id
  const [peer, setPeer] = useState({});         // employee id → new peer id | 'none'
  const [warn, setWarn] = useState(false);      // the "still the reporting manager / peer for…" pop-up
  const [leads, setLeads] = useState({});       // sales lead line key → sales user id
  const [allTo, setAllTo] = useState('');       // "Give all to" sales user id
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [letter, setLetter] = useState(null);

  function absorb(c) {
    setCheck(c);
    // Before leaving, an unanswered item stays blank; once the employee has left, a stored "no" shows as No.
    const gone = mode === 'clearance' || GONE.includes(c.employee && c.employee.status);
    const a = {}; (c.assets || []).forEach((x) => { a[x.id] = gone || x.returned ? !!x.returned : undefined; });
    const s = {}; (c.access || []).forEach((x) => { s[x.id] = gone || x.disabled ? !!x.disabled : undefined; });
    setAssets(a); setAccess(s);
  }
  useEffect(() => {
    hrApi.exitCheck(emp.id).then((c) => {
      absorb(c);
      // Client feedback Dec 25: say at once who still reports to this person, and whose peer they are.
      const salesLines = c.sales && c.sales.linked ? (c.sales.lines || []).length : 0;
      if (mode === 'leave' && !GONE.includes(c.employee && c.employee.status) && ((c.reportees || []).length || (c.peerOf || []).length || salesLines)) setWarn(true);
    }, (e) => setError(err(e)));
  }, [emp.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Shell title="Exit checklist" onClose={onClose}><div className="al al-r">{error}</div></Shell>;
  if (!check) return <Shell title="Exit checklist" onClose={onClose}><div className="pg-sub">Loading…</div></Shell>;

  const items = check.assets || [];
  const logins = check.access || [];
  const tasks = check.tasks || [];
  const to = check.reassignTo || [];
  const answered = items.every((x) => assets[x.id] != null) && logins.every((x) => access[x.id] != null);
  const allYes = items.every((x) => assets[x.id] === true) && logins.every((x) => access[x.id] === true);
  const openTasks = tasks.filter((t) => !plan[t.id]);
  const reportees = check.reportees || [];
  const peerOf = check.peerOf || [];
  const openReportees = reportees.filter((r) => !mgr[r.id]);
  const openPeers = peerOf.filter((r) => !peer[r.id]);
  const names = (list) => list.map((r) => r.fullName).join(', ');
  // Client feedback 25.12: a sales employee's leads (and their follow-ups) go to other sales people first
  const sales = check.sales || null;
  const lines = sales && sales.linked ? (sales.lines || []) : [];
  const salesReps = sales && sales.linked ? (sales.reps || []) : [];
  const leadTo = (l) => leads[l.key] || allTo;
  const openLeads = lines.filter((l) => !leadTo(l));
  const followUps = lines.reduce((n, l) => n + (l.openFollowUps || 0), 0);
  const repLabel = (id) => (salesReps.find((r) => r.id === id) || {}).name || '';
  const e = { ...check.employee, exitDate: mode === 'leave' ? lwd : check.employee.exitDate };

  const answersBody = () => ({
    assets: items.filter((x) => assets[x.id] != null).map((x) => ({ id: x.id, returned: assets[x.id] })),
    access: logins.filter((x) => access[x.id] != null).map((x) => ({ id: x.id, disabled: access[x.id] })),
  });

  async function confirmLeft() {
    if (!reason) { setMsg({ t: 'r', text: 'Say why the employee left.' }); return; }
    if (openTasks.length) { setMsg({ t: 'r', text: `Give every task to someone, or stop it — ${openTasks.length} still open.` }); return; }
    if (openReportees.length) { setMsg({ t: 'r', text: `Choose the new reporting manager for ${names(openReportees)} first.` }); return; }
    if (openPeers.length) { setMsg({ t: 'r', text: `Choose a new peer for ${names(openPeers)} first (or "No peer for now").` }); return; }
    if (openLeads.length) { setMsg({ t: 'r', text: `Give every sales lead to another sales person first — ${openLeads.length} still open.` }); return; }
    setBusy(true);
    try {
      const r = await hrApi.setExit(emp.id, {
        left: true, lastWorkingDay: lwd, leftReason: reason, ...answersBody(),
        reassign: tasks.map((t) => (plan[t.id] === 'cancel' ? { taskId: t.id, cancel: true } : { taskId: t.id, toEmployeeId: Number(plan[t.id]) })),
        reportees: reportees.map((r) => ({ employeeId: r.id, managerId: Number(mgr[r.id]) })),
        peers: peerOf.map((r) => (peer[r.id] === 'none' ? { employeeId: r.id, noPeer: true } : { employeeId: r.id, peerId: Number(peer[r.id]) })),
        salesLeads: lines.map((l) => ({ key: l.key, repId: leadTo(l) })),
        ...(allTo ? { salesAllTo: allTo } : {}),
      });
      absorb(r.clearance);
      onDone && onDone(r);
      setMsg({ t: 'g', text: `✅ ${emp.fullName} marked as left on ${fmtDate(lwd)}.${r.clearance && r.clearance.allClear ? ' The letters are ready below.' : ' The letters unlock once everything is returned and disabled.'}` });
    } catch (x) { setMsg({ t: 'r', text: err(x) }); } finally { setBusy(false); }
  }
  async function saveAnswers() {
    setBusy(true);
    try { absorb(await hrApi.saveClearance(emp.id, answersBody())); setMsg({ t: 'g', text: '✅ Saved.' }); onDone && onDone(); }
    catch (x) { setMsg({ t: 'r', text: err(x) }); } finally { setBusy(false); }
  }

  const left = mode === 'clearance' || (check.employee && GONE.includes(check.employee.status));
  return (
    <Shell title={`${left ? 'Exit clearance' : 'Mark as left'} — ${emp.fullName}`} onClose={onClose}>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}

      {!left && (
        <div className="g4" style={{ alignItems: 'end' }}>
          <div className="fg"><label htmlFor="ex-lwd">Last working day</label><DateInput id="ex-lwd" value={lwd} onChange={(ev) => setLwd(ev.target.value)} /></div>
          <div className="fg"><label>Total experience</label><div style={{ fontSize: 13, fontWeight: 600 }} aria-label="Experience">{experienceText(check.employee.joiningDate, lwd)}</div></div>
          <div className="fg" style={{ gridColumn: 'span 2' }}><label>Reason</label>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }} role="radiogroup" aria-label="Reason for leaving">
              {(reasons || []).map((r) => (
                <label key={r} className="cb"><input type="radio" name="ex-reason" checked={reason === r} onChange={() => setReason(r)} /><span>{r}</span></label>
              ))}
            </div>
          </div>
        </div>
      )}

      <Section title="Equipment — returned?" empty="No equipment was assigned.">
        {items.map((x) => (
          <Row key={x.id} label={<>{x.item}{x.detail ? <span style={{ color: 'var(--i3)' }}> · {x.detail}</span> : null}</>}
            done={assets[x.id] === true} note={x.returnedOn ? `returned ${fmtDate(x.returnedOn)}` : null}>
            <YesNo name={`as-${x.id}`} label={`${x.item} returned`} value={assets[x.id]} onChange={(v) => setAssets({ ...assets, [x.id]: v })} />
          </Row>
        ))}
      </Section>
      <Section title="Soft assignments — disabled?" empty="No logins or IDs were given.">
        {logins.map((x) => (
          <Row key={x.id} label={<>{x.kind}: <b>{x.value}</b></>} done={access[x.id] === true} note={x.disabledOn ? `disabled ${fmtDate(x.disabledOn)}` : null}>
            <YesNo name={`ac-${x.id}`} label={`${x.kind} disabled`} value={access[x.id]} onChange={(v) => setAccess({ ...access, [x.id]: v })} />
          </Row>
        ))}
      </Section>
      {check.login && check.login.username && (
        <div className="pg-sub" style={{ marginTop: 6, marginBottom: 0 }}>
          {check.login.kind === 'sales' ? 'Sales login' : 'Task page login'} <b>{check.login.username}</b>{check.login.personal ? (left ? (check.login.disabled ? ' — disabled.' : '') : ' — switched off when the employee is marked as left.') : ' — a shared role login; it is left as it is.'}
        </div>
      )}

      {!left && reportees.length > 0 && (
        <Section title={`Reporting manager for — choose who ${reportees.length === 1 ? 'they report' : 'each reports'} to now`} empty="">
          {reportees.map((r) => (
            <Row key={r.id} done={!!mgr[r.id]} label={<><b>{r.fullName}</b> <span style={{ fontSize: 11, color: 'var(--i3)' }}>{r.empCode}{r.designation ? ' · ' + r.designation : ''}{r.department ? ' · ' + r.department : ''}</span></>}>
              <select value={mgr[r.id] || ''} aria-label={`New reporting manager for ${r.fullName}`} onChange={(ev) => setMgr({ ...mgr, [r.id]: ev.target.value })} style={selStyle}>
                <option value="">Reports to…</option>
                {(r.options || []).map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.designation ? ' — ' + p.designation : ''}</option>)}
              </select>
            </Row>
          ))}
          {reportees.some((r) => !(r.options || []).length) && <div className="al al-y" style={{ marginTop: 6 }}>No one else can be offered as reporting manager for some of them — add the new manager on Employee details first.</div>}
        </Section>
      )}

      {!left && peerOf.length > 0 && (
        <div style={{ border: '2px solid #f0c36d', background: '#fffaeb', borderRadius: 8, padding: '2px 10px 8px', marginTop: 10 }}>
          <Section title={`Peer for — ${emp.fullName} covers ${peerOf.length === 1 ? 'this person' : 'these people'} on leave; choose a new peer`} empty="">
            {peerOf.map((r) => (
              <Row key={r.id} done={!!peer[r.id]} label={<><b>{r.fullName}</b> <span style={{ fontSize: 11, color: 'var(--i3)' }}>{r.empCode}{r.designation ? ' · ' + r.designation : ''}</span></>}>
                <select value={peer[r.id] || ''} aria-label={`New peer for ${r.fullName}`} onChange={(ev) => setPeer({ ...peer, [r.id]: ev.target.value })} style={selStyle}>
                  <option value="">New peer…</option>
                  {(r.options || []).map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.designation ? ' — ' + p.designation : ''}</option>)}
                  <option value="none">No peer for now</option>
                </select>
              </Row>
            ))}
          </Section>
        </div>
      )}

      {!left && sales && !sales.linked && (
        <div className="al al-y" style={{ marginTop: 10 }}>
          No sales login is linked to {emp.fullName}, so their leads cannot be checked here. Link it on Employee details → Task page login first (Existing login → their sales user name).
        </div>
      )}
      {!left && lines.length > 0 && (
        <div style={{ border: '2px solid #9ec5f0', background: '#f3f8fe', borderRadius: 8, padding: '2px 10px 8px', marginTop: 10 }}>
          <div className="fbar" style={{ marginTop: 10, marginBottom: 4, alignItems: 'center' }}>
            <div className="ctitle" style={{ fontSize: 12, margin: 0, flex: 1 }}>
              Sales leads and follow-ups — {lines.length} lead{lines.length === 1 ? '' : 's'} of sales user <b>{sales.repName}</b>{followUps ? ` · ${followUps} follow-up${followUps === 1 ? '' : 's'} coming up` : ''}; give each to another sales person
            </div>
            <select value={allTo} aria-label="Give all leads to" onChange={(ev) => setAllTo(ev.target.value)} style={selStyle}>
              <option value="">Give all to…</option>
              {salesReps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          {sales.matchedBy === 'name' && <div className="pg-sub" style={{ margin: '0 0 6px' }}>Found by name — the sales user <b>{sales.username}</b>. Check it is {emp.fullName}&rsquo;s.</div>}
          <div style={{ border: '1px solid var(--bd)', borderRadius: 8, background: 'var(--wh)', maxHeight: 300, overflowY: 'auto' }}>
            {lines.map((l) => (
              <Row key={l.key} done={!!leadTo(l)} label={<>
                <b>{l.customer || 'Lead'}</b>{l.category ? <span style={{ color: 'var(--i2)' }}> — {l.category}</span> : null}
                <span style={{ fontSize: 11, color: 'var(--i3)' }}>{l.stage ? ' · ' + l.stage : ''}</span>
                {l.nextFollowUp && <span style={{ fontSize: 11, marginLeft: 6, color: l.overdue ? 'var(--red)' : 'var(--i2)' }}>
                  {l.overdue ? `follow-up overdue since ${fmtDate(l.nextFollowUp)}` : `next follow-up ${fmtDate(l.nextFollowUp)}`}</span>}
              </>}>
                <select value={leads[l.key] || ''} aria-label={`Give ${l.customer}${l.category ? ' — ' + l.category : ''} to`} onChange={(ev) => setLeads({ ...leads, [l.key]: ev.target.value })} style={selStyle}>
                  <option value="">{allTo ? `${repLabel(allTo)} (all)` : 'Give to…'}</option>
                  {salesReps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Row>
            ))}
          </div>
          {salesReps.length === 0 && <div className="al al-y" style={{ marginTop: 6 }}>There is no other active sales user to take these leads — add one under Users &amp; Access → Sales Users first.</div>}
          <div className="pg-sub" style={{ margin: '6px 0 0' }}>Each lead&rsquo;s follow-ups go with it. {emp.fullName}&rsquo;s sales login is closed (status Left) when they are marked as left.</div>
        </div>
      )}
      {!left && sales && sales.linked && lines.length === 0 && (
        <div className="pg-sub" style={{ marginTop: 8, marginBottom: 0 }}>Sales user <b>{sales.repName}</b> holds no leads — the sales login is closed when {emp.fullName} is marked as left.</div>
      )}

      {!left && (
        <Section title={`Tasks — give each to someone in ${check.employee.department || 'the department'}`} empty="No live tasks.">
          {tasks.map((t) => (
            <Row key={t.id} done={!!plan[t.id]} label={<><b>{t.title}</b> <TypeTag label={t.typeLabel} /> <span style={{ fontSize: 11, color: 'var(--i3)' }}>{t.frequencyLabel}</span></>}>
              <select value={plan[t.id] || ''} aria-label={`Give ${t.title} to`} onChange={(ev) => setPlan({ ...plan, [t.id]: ev.target.value })} style={selStyle}>
                <option value="">Give to…</option>
                {to.map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.designation ? ' — ' + p.designation : ''}</option>)}
                <option value="cancel">✕ Stop this task</option>
              </select>
            </Row>
          ))}
          {tasks.length > 0 && to.length === 0 && <div className="al al-y" style={{ marginTop: 6 }}>No one else is in this department — stop the tasks, or move them from the Tasks tab first.</div>}
        </Section>
      )}

      <div className="al" style={{ background: allYes && answered ? '#e6f4ea' : '#f4f6f9', border: '1px solid ' + (allYes && answered ? '#a8d5b8' : 'var(--bd)'), color: 'var(--ink)', alignItems: 'center', marginTop: 10 }}>
        <span style={{ fontSize: 18 }}>{allYes && answered ? '📄' : '🔒'}</span>
        <span style={{ flex: 1 }}>{allYes && answered ? 'Everything is returned and disabled — the letters can be generated.' : 'The experience and conduct letters unlock once every answer above is Yes.'}</span>
        {left && <>
          <button className="btn btn-s" disabled={!(allYes && check.allClear)} onClick={() => setLetter('experience')}>📄 Experience letter</button>
          <button className="btn btn-s" disabled={!(allYes && check.allClear)} onClick={() => setLetter('conduct')}>📄 Conduct letter</button>
        </>}
      </div>

      <div className="fbar" style={{ marginBottom: 0, marginTop: 6 }}>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={onClose}>Close</button>
        {left
          ? <button className="btn btn-g" onClick={saveAnswers} disabled={busy}>{busy ? 'Saving…' : '💾 Save answers'}</button>
          : <button className="btn btn-r" onClick={confirmLeft} disabled={busy}>{busy ? 'Saving…' : 'Confirm — mark as left'}</button>}
      </div>
      {letter && <LetterView kind={letter} emp={e} onClose={() => setLetter(null)} />}
      {warn && (
        <div style={{ ...ovlStyle, zIndex: 9750 }} onClick={() => setWarn(false)}>
          <div style={{ ...sheetStyle, maxWidth: 520 }} role="alertdialog" aria-modal="true" aria-label="Still a reporting manager, peer or lead owner" onClick={(ev) => ev.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>⚠ Before {emp.fullName} leaves</div>
            {reportees.length > 0 && (
              <div style={{ marginBottom: 8, fontSize: 13 }}>
                {emp.fullName} is still the <b>reporting manager</b> for:
                <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{reportees.map((r) => <li key={r.id}>{r.fullName}{r.designation ? ` — ${r.designation}` : ''}</li>)}</ul>
              </div>
            )}
            {peerOf.length > 0 && (
              <div style={{ marginBottom: 8, fontSize: 13 }}>
                {emp.fullName} is the <b>peer</b> for:
                <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{peerOf.map((r) => <li key={r.id}>{r.fullName}{r.designation ? ` — ${r.designation}` : ''}</li>)}</ul>
              </div>
            )}
            {lines.length > 0 && (
              <div style={{ marginBottom: 8, fontSize: 13 }}>
                {emp.fullName} holds <b>{lines.length} sales lead{lines.length === 1 ? '' : 's'}</b>{followUps ? <> with <b>{followUps} follow-up{followUps === 1 ? '' : 's'}</b> coming up</> : null} — they must go to another sales person.
              </div>
            )}
            <div className="pg-sub" style={{ margin: '0 0 10px' }}>Choose who takes over for each of them in the checklist — {emp.fullName} can be marked as left only after that.</div>
            <div className="fbar" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
              <button className="btn btn-g" onClick={() => setWarn(false)} autoFocus>Choose now</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

const selStyle = { minWidth: 220, height: 30, border: '1px solid var(--bd)', borderRadius: 7, padding: '0 8px', background: 'var(--wh)', fontSize: 12 };

function Shell({ title, onClose, children }) {
  return (
    <div style={ovlStyle} onClick={onClose}>
      <div style={{ ...sheetStyle, maxWidth: 860 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="ctitle" style={{ fontSize: 15 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}
function Section({ title, empty, children }) {
  const has = [].concat(children).flat().filter(Boolean).length > 0;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="ctitle" style={{ fontSize: 12, marginBottom: 4 }}>{title}</div>
      {has ? <div style={{ border: '1px solid var(--bd)', borderRadius: 8 }}>{children}</div>
        : <div style={{ fontSize: 12, color: 'var(--i3)' }}>{empty}</div>}
    </div>
  );
}
function Row({ label, done, note, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', borderBottom: '1px solid var(--bd)', background: done ? '#f3faf5' : undefined }}>
      <span style={{ width: 16, color: done ? '#1e7e34' : 'var(--i3)' }}>{done ? '✓' : '•'}</span>
      <span style={{ flex: 1, fontSize: 13 }}>{label}{note ? <span style={{ fontSize: 11, color: 'var(--i3)', marginLeft: 6 }}>{note}</span> : null}</span>
      {children}
    </div>
  );
}

/** The Left list's button for the clearance answers + letters. */
export function ClearanceButton({ emp, onChanged }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={() => setOpen(true)} aria-label={`Clearance and letters for ${emp.fullName}`}>📋 Clearance &amp; letters</button>
      {open && <ExitChecklist emp={emp} mode="clearance" onClose={() => setOpen(false)} onDone={onChanged} />}
    </>
  );
}
