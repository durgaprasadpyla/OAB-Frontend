// 07.12: "the UOM varies by job when we create invoices in the OAB tool. I've listed
// the correct UOM details, including the JSS number … in the attached Excel sheet"
// (Bloomflex_JSS_Master_2026_12_07.xlsx, 127 JSS).
//
// The unit a JSS prints with on the tax invoice, proforma, packing list and portal
// copy. A UOM set on the JSS itself (QC create form, Super Admin JSS editor, or the
// Excel import under Drop-down selections → Invoice unit per dispatch form) wins;
// the client's sheet below is the default for those 127 JSS, so they are right from
// the first invoice without anyone re-keying them. Anything else falls back to the
// unit of its dispatch form (invoiceUOM).

export const JSS_UOMS = ['Kgs', 'Mtrs', 'Pcs', 'Nos'];

export const JSS_UOM_DEFAULTS = {
  "A1006": "Kgs",
  "A1025": "Pcs",
  "A1035": "Nos",
  "A1042": "Pcs",
  "A1043": "Pcs",
  "A1049": "Nos",
  "A1101": "Pcs",
  "A1102": "Pcs",
  "A1103": "Pcs",
  "A1116": "Pcs",
  "A1121": "Kgs",
  "A1122": "Kgs",
  "A1170": "Pcs",
  "A1171": "Pcs",
  "A1173": "Pcs",
  "A1174": "Pcs",
  "A1176": "Pcs",
  "A1180": "Pcs",
  "A1181": "Pcs",
  "A1187": "Pcs",
  "A1188": "Pcs",
  "A1191": "Pcs",
  "A1192": "Pcs",
  "A1197": "Pcs",
  "A1206": "Pcs",
  "A1222": "Pcs",
  "A1226": "Pcs",
  "A1231": "Pcs",
  "A1236": "Nos",
  "A1244": "Pcs",
  "A1254": "Pcs",
  "A1260": "Kgs",
  "A1261": "Kgs",
  "A1262": "Kgs",
  "A1263": "Kgs",
  "A1264": "Kgs",
  "A1265": "Kgs",
  "A1266": "Kgs",
  "A1267": "Kgs",
  "A1268": "Kgs",
  "A1269": "Kgs",
  "A1270": "Pcs",
  "A1271": "Kgs",
  "A1279": "Pcs",
  "A1280": "Kgs",
  "A1293": "Kgs",
  "A1294": "Kgs",
  "A1295": "Kgs",
  "A1296": "Kgs",
  "A1297": "Kgs",
  "A1298": "Kgs",
  "A1299": "Kgs",
  "A1300": "Kgs",
  "A1304": "Kgs",
  "A1327": "Pcs",
  "A1328": "Pcs",
  "A1331": "Kgs",
  "A1346": "Pcs",
  "A1347": "Pcs",
  "A1348": "Pcs",
  "A1354": "Pcs",
  "A1356": "Pcs",
  "A1357": "Pcs",
  "A1359": "Pcs",
  "A1360": "Pcs",
  "A1361": "Nos",
  "A1374": "Pcs",
  "A1375": "Pcs",
  "A1376": "Pcs",
  "A1377": "Pcs",
  "A1378": "Pcs",
  "A1379": "Pcs",
  "A1385": "Pcs",
  "A1390": "Pcs",
  "A1391": "Pcs",
  "A1392": "Kgs",
  "A1393": "Kgs",
  "A1394": "Nos",
  "A1397": "Kgs",
  "A1398": "Kgs",
  "A1399": "Kgs",
  "A1400": "Kgs",
  "A1401": "Pcs",
  "A1402": "Pcs",
  "A1403": "Kgs",
  "A1404": "Pcs",
  "A1405": "Pcs",
  "A1406": "Kgs",
  "A1407": "Kgs",
  "A1408": "Kgs",
  "A1409": "Kgs",
  "A1410": "Pcs",
  "A1411": "Pcs",
  "A1412": "Pcs",
  "A1413": "Pcs",
  "A1414": "Pcs",
  "A1415": "Pcs",
  "A1417": "Pcs",
  "A1418": "Pcs",
  "A1419": "Pcs",
  "A1420": "Kgs",
  "A1421": "Pcs",
  "A1422": "Pcs",
  "A1423": "Pcs",
  "A1424": "Pcs",
  "A1425": "Pcs",
  "A1426": "Kgs",
  "A1427": "Kgs",
  "A1428": "Kgs",
  "A1429": "Kgs",
  "A1430": "Kgs",
  "A1431": "Kgs",
  "A1432": "Pcs",
  "A1433": "Pcs",
  "A1434": "Pcs",
  "A1435": "Pcs",
  "A1436": "Pcs",
  "A1437": "Pcs",
  "A1438": "Pcs",
  "A1439": "Kgs",
  "A1440": "Kgs",
  "A1441": "Kgs",
  "A1442": "Kgs",
  "A1443": "Kgs",
  "A1444": "Kgs",
  "A1445": "Kgs",
  "A1447": "Pcs",
};

import { invoiceUOM } from './pricing.js';
import { specFor } from './specs.js';

const s = (v) => String(v == null ? '' : v).trim();

/**
 * The unit printed for one invoice / proforma / packing-list line ({ spec, dispatchForm }):
 * the JSS's own UOM, else the client's 07.12 sheet, else the dispatch form's unit.
 * `mods` is the data context's modules (jss + sales); missing pieces are fine.
 */
export function invoiceUnitFor(line, mods) {
  const m = mods || {};
  const row = line && line.spec ? specFor(m.jss || [], line.spec) : null;
  return invoiceUOM(line && line.dispatchForm, m.sales, jssInvoiceUom(row, line && line.spec));
}

/** The invoice unit set for this JSS: its own field, else the client's 07.12 sheet, else ''. */
export function jssInvoiceUom(jssRow, spec) {
  const own = s(jssRow && jssRow.uom);
  if (own) return own;
  const code = s(spec || (jssRow && jssRow.spec)).toUpperCase();
  return JSS_UOM_DEFAULTS[code] || '';
}

/**
 * Rows read off a JSS Master Excel (any sheet with "Spec" and "UOM" columns) as
 * { spec: uom }: a blank or unknown unit is skipped and reported.
 */
export function uomsFromSheet(rows) {
  const out = {}; const skipped = [];
  (rows || []).forEach((r) => {
    const get = (name) => { const k = Object.keys(r || {}).find((x) => s(x).toLowerCase() === name); return k ? s(r[k]) : ''; };
    const spec = get('spec').toUpperCase(); const raw = get('uom');
    if (!spec) return;
    const uom = JSS_UOMS.find((u) => u.toLowerCase() === raw.toLowerCase());
    if (uom) out[spec] = uom; else if (raw) skipped.push(`${spec} (${raw})`);
  });
  return { uoms: out, skipped };
}
