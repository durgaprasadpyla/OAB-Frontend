// BloomFlex V6 — the Operations workspace: one role-filtered navigation over the whole
// JSS → order → planning → production order → QC → stock → dispatch → invoice flow.
// It sits next to the existing role logins (each login reaches it from its own bar).
// Production documents are opened only from their context (JSS tab 4 and a
// production order) — there is no separate document menu.
import { NavLink, Route, Routes, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { pagesFor } from '../../lib/v6.js';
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

const ELEMENTS = {
  '': <OpsDashboard />, jss: <JssMaster />, orders: <SalesOrders />, readiness: <MaterialReadiness />, calendar: <CalendarPage />,
  planner: <PlannerV6 />, pos: <ProductionOrders />, execution: <Execution />, qc: <QualityControl />, reviews: <MasterReviews />,
  stores: <StoresRolls />, dispatch: <DispatchV6 />, invoicing: <Invoicing />, reports: <ReportsV6 />, routes: <RoutesOps />,
};

export default function OpsWorkspace() {
  const { role } = useAuth();
  const pages = pagesFor(role);
  const groups = [];
  for (const p of pages) {
    let g = groups.find((x) => x.name === p.group);
    if (!g) { g = { name: p.group, items: [] }; groups.push(g); }
    g.items.push(p);
  }
  return (
    <div className="v6-layout">
      <aside className="v6-side" aria-label="Operations navigation">
        {groups.map((g) => (
          <div key={g.name}>
            <div className="v6-navgroup">{g.name}</div>
            {g.items.map((p) => (
              <NavLink key={p.key} end={p.key === ''} to={p.key ? `/ops/${p.key}` : '/ops'}
                className={({ isActive }) => 'v6-nav' + (isActive ? ' active' : '')}>
                <span className="ico" aria-hidden="true">{p.icon}</span><span>{p.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </aside>
      <main className="v6-main">
        <Routes>
          {pages.map((p) => <Route key={p.key} path={p.key ? `${p.key}/*` : ''} element={ELEMENTS[p.key]} />)}
          <Route path="*" element={<Navigate to="/ops" replace />} />
        </Routes>
      </main>
    </div>
  );
}
