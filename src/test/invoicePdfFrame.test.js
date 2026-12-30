import { describe, it, expect, vi, afterEach } from 'vitest';
import { saveInvoicePdf } from '../lib/invoicePdf.js';

// The invoice frame is the sheet's own border. scrollWidth / scrollHeight leave the
// border out, so a capture sized by them lost the right and bottom lines of the PDF.
describe('invoice PDF capture', () => {
  afterEach(() => { delete window.html2canvas; delete window.jspdf; });

  const capture = async (sizes) => {
    const el = document.createElement('div');
    Object.entries(sizes).forEach(([k, value]) => Object.defineProperty(el, k, { value }));
    window.html2canvas = vi.fn(async (_el, o) => ({ width: o.width * 3, height: o.height * 3, toDataURL: () => 'data:' }));
    window.jspdf = { jsPDF: function JsPDF() {
      return { internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } }, addImage: vi.fn(), save: vi.fn() };
    } };
    await saveInvoicePdf(el, 'BL/1', 'Test');
    return window.html2canvas.mock.calls[0][1];
  };

  it('covers the whole sheet including its border', async () => {
    const o = await capture({ offsetWidth: 794, offsetHeight: 1145, scrollWidth: 791, scrollHeight: 1142 });
    expect([o.width, o.height]).toEqual([794, 1145]);
  });

  it('still covers content that runs past the sheet', async () => {
    const o = await capture({ offsetWidth: 794, offsetHeight: 1145, scrollWidth: 820, scrollHeight: 1200 });
    expect([o.width, o.height]).toEqual([820, 1200]);
  });
});
