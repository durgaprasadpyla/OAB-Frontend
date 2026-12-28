// Shared dropdown lists (module 12, `dropdowns` key).
//
// Nine lists that several roles read but only the super admin edits: SKU
// categories, dispatch forms, payment types, customer statuses, contact
// designations, visit types, ping types, CSA responsible persons, and the CSA
// substrate master.
//
// Every consumer reads through `ddList(sales, key)` rather than importing the
// constants directly, so an override takes effect everywhere at once. A stored
// list only wins when it is non-empty — an accidental empty save must not blank
// out the app's dropdowns. (applyDropdownOverrides / DD_DEFAULTS)

import { REP_CATEGORIES, REP_PAYTYPES, REP_STATUSES } from './sales.js';
import { SUBSTRATE_DEFAULTS, QC_RESPONSIBLE } from './csa.js';
import { JOB_TYPE_DEFAULTS } from './jssSpec.js';

const arr = (v) => (Array.isArray(v) ? v : []);

/** The editable lists, with where each one surfaces. (DROPDOWN_DEFS) */
export const DROPDOWN_DEFS = [
  // Enhancements 2.0 §5: production Departments are configured here. Unlike the other
  // lists (stored in the sales blob), Departments are backed by the shared normalized
  // Department master (/api/master/departments) so the PAdmin Item Master — which cannot
  // read the sales blob — reads the same source. `master: true` flags that backing.
  { key: 'departments', label: 'Departments', where: 'Item Master · BOM · Machines · Routes · Stores · HR', type: 'list', master: 'dept' },
  // Issues 1.0 #6: the Machines master is visible/manageable here too — the same
  // machines the Machines tab, the JSS and the PPC boards use. Adding one pulls
  // its department in from the Departments list above.
  { key: 'machinesMaster', label: 'Machines', where: 'Machines tab · JSS · PPC boards', type: 'list', master: 'machine' },
  // Issues 2.4 §13: the racks the stores desk puts received material away in. Backed
  // by the normalized store_location master rather than the sales blob, because the
  // stores role cannot read that blob — the trap the despatch forms fell into.
  { key: 'storeLocations', label: 'Store Locations', where: 'Stores — GRN put-away', type: 'list', master: 'storeloc' },
  // Issues 2.6: the units an item is measured in. Backed by the normalized uom
  // master for the same reason as Departments and Store Locations — the PAdmin
  // Item Master, which is where the picker is used, cannot read the sales blob.
  { key: 'uoms', label: 'UOM', where: 'PAdmin — Item Master · Stores GRN', type: 'list', master: 'uom' },
  // 23.12: "I should be able to add the material types and then add the sub group … link
  // the existing material types with the subgroup … similarly the specialty should also be
  // linked to the material type and the subgroup." Kept in the purchase blob beside the
  // items (lib/materialTaxonomy.js), which the PAdmin Item Master reads.
  { key: 'materialTaxonomy', label: 'Material Types, Sub Groups & Specialities', where: 'PAdmin — Item Master (Add New Item)', type: 'taxonomy', superadminOnly: true, panel: 'taxonomy' },
  // HR 2.0: "designations I shall add for the drop-down options from the super admin
  // in the dashboard under drop-down selections … with respect to the department".
  // Backed by hr_designation (per department) — the HR login only picks from it.
  { key: 'hrDesignations', label: 'Designations & HR-only departments', where: 'HR — Employee details', type: 'list', master: 'designation' },
  // JSS+QC 24.09: "the job type is a text field. I want it to be a dropdown field and
  // I want the dropdown options to be given from the super admin login dashboard
  // drop-down selections page". A type named "SF …" is Stay Fresh work and its sale
  // orders land on the Stay Fresh OAB; every other type goes to Others.
  // It is the SUPER ADMIN who maintains this one ("the dropdown options to be given
  // from the super admin login dashboard drop-down selections page"), so it is not on
  // the Sales Admin's copy of this screen — `superadminOnly` says so without making it
  // a normalized master, since the list lives in the sales blob like its neighbours.
  { key: 'jobTypes', label: 'JSS Job Types', where: 'QC — Add JSS Spec · JSS Editor', type: 'list', superadminOnly: true },
  { key: 'categories', label: 'SKU Categories', where: 'Sales Rep · Sales Admin', type: 'list' },
  // Routes (Dashboard → Routes tab) now offer THIS list in the Dispatch Form picker —
  // the backing dispatch_type row is found-or-created by name when the route is saved.
  { key: 'despatch', label: 'Dispatch Forms — Sales SKUs', where: 'Sales Rep — SKUs · Routes', type: 'list' },
  { key: 'paytypes', label: 'Customer Payment Types', where: 'Sales Rep — Add Customer', type: 'pairs' },
  // Issues 7 §26: "Customer Statuses" reads "Lead Statuses" — a status is a LEAD's stage.
  { key: 'statuses', label: 'Lead Statuses', where: 'Sales Rep · Sales Admin', type: 'list' },
  { key: 'designations', label: 'Contact Designations', where: 'Sales Rep — Contacts', type: 'list' },
  // Sales Login §9: the cities a contact / lead sits in, from ONE list — "to avoid
  // duplicate entries for Bangalore, Bengaluru, Bangalor, etc."
  { key: 'locations', label: 'Locations (cities)', where: 'Sales Rep — Contacts · Leads', type: 'list' },
  // Transport 06.11: "Location to be one dropdown based on the locations that I give
  // from the Super Admin." The factory sites a machine stands at, not sales cities.
  { key: 'machineLocations', label: 'Machine Locations', where: 'Machines tab', type: 'list' },
  { key: 'visit_types', label: 'Log Visit — Activity Types', where: 'Sales Rep — Log Visit', type: 'list' },
  { key: 'ping_types', label: 'Next Ping Types', where: 'Sales Rep — Log Visit', type: 'list' },
  { key: 'responsible', label: 'CSA Responsible Persons', where: 'QC — CSA report', type: 'list' },
  { key: 'substrates', label: 'CSA Substrates', where: 'QC · PM · Quote', type: 'substrate', store: 'substrate_options' },
  // Issues 26.10: "I want densities to be added from the super admin page dropdown
  // selections, where I should be able to give densities for all the film/paper" — GSM =
  // density × micron on the CSA and the JSS.
  { key: 'densities', label: 'Material Densities', where: 'QC — CSA · JSS (GSM)', type: 'density', store: 'material_densities', superadminOnly: true, panel: 'density' },
  // Issues 26.10: the sleeves and the maximum film width of each printing machine, and
  // the rollers of each lamination machine — what the CSA / JSS printing and lamination
  // sections offer and check against.
  { key: 'machineTooling', label: 'Printing sleeves & lamination rollers', where: 'QC — CSA · JSS (printing / lamination)', type: 'tooling', superadminOnly: true, panel: 'tooling' },
  // 27.11: "Where are we mapping the despatch form and the unit of measurement?" — the
  // unit each dispatch form prints with on the invoice, proforma and packing list.
  { key: 'invoiceUom', label: 'Invoice unit per dispatch form', where: 'Invoice · Proforma · Packing list', type: 'invoiceUom', store: 'invoice_uom', superadminOnly: true, panel: 'invoiceUom' },
];

/**
 * Issues 2.6 — the four units the business kept when the free-text list was cleaned
 * up (it had grown KG / Kgs / NO'S / NO'S / BOX / LTR / MTR / ROLL). Offered until
 * the Super Admin saves their own list in the uom master, so the picker is never
 * empty and never shows the old duplicates.
 */
export const UOM_DEFAULTS = ['Kg', 'Lt', 'Mtr', "No's"];

export const DD_DEFAULTS = {
  jobTypes: JOB_TYPE_DEFAULTS,
  categories: REP_CATEGORIES,
  despatch: ['Roll', 'Label', 'Shrink Sleeve', 'Pouch', 'Bulk Bags', 'Others'],
  paytypes: REP_PAYTYPES,
  statuses: REP_STATUSES,
  designations: ['CEO', 'Managing Director', 'Senior Purchase Director', 'Purchase Manager', 'Purchase Executive', 'Others'],
  visit_types: ['Call', 'Visit', 'Email', 'Meeting', 'Sample Given', 'Quotation', 'Other'],
  ping_types: ['Visit', 'Call', 'Mail', 'WhatsApp', 'Meeting', 'Other'],
  responsible: QC_RESPONSIBLE,
  substrates: SUBSTRATE_DEFAULTS,
  locations: ['Hyderabad', 'Bengaluru', 'Chennai', 'Mumbai', 'Pune', 'Delhi', 'Kolkata', 'Vijayawada', 'Visakhapatnam', 'Coimbatore'],
};

/** Where a list lives in the blob. Substrates have their own top-level key. */
export function ddStoreKey(key) {
  const def = DROPDOWN_DEFS.find((d) => d.key === key);
  return def && def.store ? def.store : null;
}

/**
 * The effective list for a key: the stored override when it has entries,
 * otherwise the built-in default. (ddStored / ddCurrent)
 */
export function ddList(sales, key) {
  const store = ddStoreKey(key);
  const stored = store ? arr(sales && sales[store]) : arr(sales && sales.dropdowns && sales.dropdowns[key]);
  if (stored.length) return stored;
  return DD_DEFAULTS[key] || [];
}

/** Payment types normalised to [value, label] pairs, however they were stored. */
export function ddPairs(sales, key = 'paytypes') {
  return ddList(sales, key).map((p) => (Array.isArray(p) ? p : [p, p]));
}

/**
 * Save one list back. Returns the patch to merge into the sales blob.
 * An empty list is stored as empty — that is a deliberate "clear the override
 * and fall back to defaults", which `ddList` handles.
 */
export function ddPatch(sales, key, values) {
  const store = ddStoreKey(key);
  if (store) return { [store]: arr(values) };
  return { dropdowns: { ...((sales && sales.dropdowns) || {}), [key]: arr(values) } };
}

/** True when a key currently has a stored override (rather than the default). */
export function ddIsOverridden(sales, key) {
  const store = ddStoreKey(key);
  const stored = store ? arr(sales && sales[store]) : arr(sales && sales.dropdowns && sales.dropdowns[key]);
  return stored.length > 0;
}
