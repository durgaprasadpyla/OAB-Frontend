// BloomFlex V6 — the Operations workspace: one role-filtered navigation over the whole
// JSS → order → planning → production order → QC → stock → dispatch → invoice flow.
// It sits next to the existing role logins (each login reaches it from its own bar).
// Production documents are opened only from their context (JSS tab 4 and a
// production order) — there is no separate document menu.
import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { pagesFor, v6 } from '../../lib/v6.js';
import '../../v2.css';
import '../../v6-ops.css';
import OpsDashboard from './OpsDashboard.jsx';
import JssMaster from './JssMaster.jsx';
import SalesOrders from './SalesOrders.jsx';
import MaterialReadiness from './MaterialReadiness.jsx';
import CalendarPage from './CalendarPage.jsx';
import PlannerV6 from './PlannerV6.jsx';
import ProductionOrders from './ProductionOrders.jsx';
import Execution from './Execution.jsx';
import QualityControl from './QualityControl.jsx';
import MasterReviews from './MasterReviews.jsx';
import StoresRolls from './StoresRolls.jsx';
import DispatchV6 from './DispatchV6.jsx';
import Invoicing from './Invoicing.jsx';
import ReportsV6 from './ReportsV6.jsx';
import RoutesOps from './RoutesOps.jsx';
import GoLive from './GoLive.jsx';

const ELEMENTS = {
  '': <OpsDashboard />, jss: <JssMaster />, orders: <SalesOrders />, readiness: <MaterialReadiness />, calendar: <CalendarPage />,
  planner: <PlannerV6 />, pos: <ProductionOrders />, execution: <Execution />, qc: <QualityControl />, reviews: <MasterReviews />,
  stores: <StoresRolls />, dispatch: <DispatchV6 />, invoicing: <Invoicing />, reports: <ReportsV6 />, routes: <RoutesOps />,
  golive: <GoLive />,
};

// 15.12: the menu starts collapsed to its icons and opens over the page on hover; the
// pin keeps it open (remembered in this browser). On a small screen it folds into one
// "☰" button that closes again once a page is picked.
const PIN_KEY = 'blm_ops_nav_pinned';
const readPinned = () => { try { return localStorage.getItem(PIN_KEY) === '1'; } catch { return false; } };

export default function OpsWorkspace() {
  const { role } = useAuth();
  const pages = pagesFor(role);
  const { pathname } = useLocation();
  const [pinned, setPinned] = useState(readPinned);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  // client 19.12: while the Super Admin has switched Operations off, every page says so
  const [flowOff, setFlowOff] = useState(null);
  useEffect(() => {
    let live = true;
    v6.flow().then((f) => { if (live) setFlowOff(f && f.on === false ? f : null); }).catch(() => {});
    return () => { live = false; };
  }, [pathname]);
  function togglePin() {
    setPinned((was) => {
      const now = !was;
      try { localStorage.setItem(PIN_KEY, now ? '1' : '0'); } catch { /* private mode — just not remembered */ }
      return now;
    });
  }
  const here = pathname.replace(/\/+$/, '');
  const current = pages.find((p) => (p.key ? here === `/ops/${p.key}` || here.startsWith(`/ops/${p.key}/`) : here === '/ops'));
  const groups = [];
  for (const p of pages) {
    let g = groups.find((x) => x.name === p.group);
    if (!g) { g = { name: p.group, items: [] }; groups.push(g); }
    g.items.push(p);
  }
  return (
    <div className={'v6-layout ' + (pinned ? 'nav-pinned' : 'nav-collapsed')}>
      <aside className={'v6-side' + (menuOpen ? ' open' : '')} aria-label="Operations navigation">
        <div className="v6-side-top">
          <button type="button" className="v6-side-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            <span aria-hidden="true">☰</span><span>{current ? current.label : 'Menu'}</span><span className="v6-muted">{menuOpen ? 'Close' : 'All pages'}</span>
          </button>
          <button type="button" className="v6-side-pin" onClick={togglePin} aria-pressed={pinned}
            aria-label={pinned ? 'Collapse the menu' : 'Keep the menu open'} title={pinned ? 'Collapse the menu' : 'Keep the menu open'}>
            {pinned ? '«' : '»'}
          </button>
        </div>
        <div className="v6-side-list">
          {groups.map((g) => (
            <div key={g.name}>
              <div className="v6-navgroup">{g.name}</div>
              {g.items.map((p) => (
                <NavLink key={p.key} end={p.key === ''} to={p.key ? `/ops/${p.key}` : '/ops'}
                  className={({ isActive }) => 'v6-nav' + (isActive ? ' active' : '')}>
                  <span className="ico" aria-hidden="true">{p.icon}</span><span className="lbl">{p.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </div>
      </aside>
      <main className="v6-main">
        {flowOff && (
          <div className="al al-y v6-flow-off" role="alert">
            <b>Operations is switched off — use the old screens.</b> Planning board, Daily Update and Invoice work as before; no new production run or dispatch is started here.
            {flowOff.note ? <> Reason: “{flowOff.note}”.</> : null}
          </div>)}
        <Routes>
          {pages.map((p) => <Route key={p.key} path={p.key ? `${p.key}/*` : ''} element={ELEMENTS[p.key]} />)}
          <Route path="*" element={<Navigate to="/ops" replace />} />
        </Routes>
      </main>
    </div>
  );
}
