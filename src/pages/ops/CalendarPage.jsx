// Machine calendar — the existing 7-day calendar (weekly pattern, date overrides,
// multiple windows, shifts A/B/C, refusal of edits that would strand planned jobs).
import { V2Page, V2Note } from '../../components/V2Ui.jsx';
import MachineCalendar from '../../components/MachineCalendar.jsx';

export default function CalendarPage() {
  return (
    <V2Page crumb="BLOOMFLEX / MACHINE CALENDAR" title="Machine availability · 7-day calendar"
      subtitle="Exact operating windows per machine, date and shift. The planner only uses these windows.">
      <V2Note tone="blue">A machine with no window on a day is unavailable (maintenance, holiday). Production runs are placed only inside one continuous window.</V2Note>
      <MachineCalendar />
    </V2Page>
  );
}
