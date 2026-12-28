import { createPortal } from 'react-dom';

/**
 * The document being printed, placed directly under <body>. Inside the page it would be cut off by the
 * app's scrolling area; here the print rule in v6-ops.css hides the app and leaves only this on the paper.
 * The page style comes with it so it wins over the invoice's upright A4 rule, and goes away with it.
 */
export default function PrintArea({ children }) {
  return createPortal(<div className="v6-print-area"><style>{'@page{size:A4 landscape;margin:8mm}'}</style>{children}</div>, document.body);
}
