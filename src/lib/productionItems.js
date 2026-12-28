// Items the plant MAKES (A31048/PRINTING, A31048/FG, A31048/PRINTING-WS), as against items it buys.
//
// The system creates them when production is planned (item type "Production output"). They
// belong in stock, in the stores issue list and in the Item Master's own list — never in a
// purchase, supplier, GRN or substrate picker: nobody buys them.

export const PRODUCTION_ITEM = 'Production output';

export const isProductionItem = (it) => String((it && it.itemType) || '').trim() === PRODUCTION_ITEM;

/** The catalogue without the items made in production. */
export const boughtItems = (items) => (Array.isArray(items) ? items.filter((it) => !isProductionItem(it)) : []);

/** The items made in production, by JSS and then code. */
export const producedItems = (items) => (Array.isArray(items) ? items.filter(isProductionItem) : [])
  .sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));

/** "A31048/PRINTING" → "A31048". */
export const jssOfItem = (code) => String(code || '').split('/').slice(0, -1).join('/');
