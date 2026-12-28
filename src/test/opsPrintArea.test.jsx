// @vitest-environment jsdom
// 28.12: Operations documents printed as a blank page — the rule hiding the screen also hid the document.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import PrintArea from '../pages/ops/PrintArea.jsx';

afterEach(cleanup);

describe('Operations documents on paper', () => {
  it('the document sits directly under body, with its own sideways page, and leaves nothing behind', () => {
    const { unmount } = render(<div className="scroller"><PrintArea><p>Daily report</p></PrintArea></div>);
    const area = document.body.querySelector(':scope > .v6-print-area');
    expect(area.textContent).toContain('Daily report');
    expect(area.querySelector('style').textContent).toMatch(/@page\{size:A4 landscape/);
    unmount();
    expect(document.querySelector('.v6-print-area')).toBeNull();
  });

  it('the print rule hides the app only while a document is there, and shows the document', () => {
    const css = readFileSync('src/v6-ops.css', 'utf8').replace(/\r/g, '');
    expect(css).toContain('body:has(> .v6-print-area) > :not(.v6-print-area){display:none!important}');
    expect(css).toMatch(/@media print\{[^@]*\.v6-print-area\{display:block\}/);
    expect(css).not.toMatch(/\*\{visibility:hidden\}/);   // the rule that blanked the page
  });
});
