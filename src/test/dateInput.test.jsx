import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DateInput, { dmyToIso, isoToDmy } from '../components/DateInput.jsx';

// Client 30.12: "date format should be date, month and year" — the HR and task date boxes.

describe('DD/MM/YYYY date box', () => {
  it('reads dates day / month / year and keeps ISO underneath', () => {
    expect(isoToDmy('2026-12-24')).toBe('24/12/2026');
    expect(isoToDmy('2026-12-24T10:00:00')).toBe('24/12/2026');
    expect(isoToDmy('')).toBe('');
    expect(dmyToIso('24/12/2026')).toBe('2026-12-24');
    expect(dmyToIso('4/1/2026')).toBe('2026-01-04');
    expect(dmyToIso('24-12-2026')).toBe('2026-12-24');
    expect(dmyToIso('24.12.2026')).toBe('2026-12-24');
    expect(dmyToIso('24122026')).toBe('2026-12-24');
    expect(dmyToIso('2026-12-24')).toBe('2026-12-24');
    expect(dmyToIso('')).toBe('');
    expect(dmyToIso('31/02/2026')).toBeNull();      // no such day
    expect(dmyToIso('12/24/2026')).toBeNull();      // month/day order is not a date here
    expect(dmyToIso('24/12/26')).toBeNull();        // the year in full
  });

  function Harness({ start = '' }) {
    const [v, setV] = useState(start);
    return (
      <>
        <DateInput value={v} aria-label="When" onChange={(e) => setV(e.target.value)} />
        <output aria-label="Stored">{v}</output>
        <button type="button" onClick={() => setV('2027-03-09')}>Set from outside</button>
      </>
    );
  }

  it('types with the slashes going in, picks from the calendar, and follows outside changes', async () => {
    render(<Harness start="2026-12-24" />);
    const box = screen.getByLabelText('When');
    expect(box).toHaveValue('24/12/2026');
    await userEvent.clear(box);
    expect(screen.getByLabelText('Stored')).toHaveTextContent('');
    await userEvent.type(box, '05012026');
    expect(box).toHaveValue('05/01/2026');
    expect(screen.getByLabelText('Stored')).toHaveTextContent('2026-01-05');

    fireEvent.change(document.querySelector('input.date-in-pick'), { target: { value: '2026-11-30' } });
    expect(box).toHaveValue('30/11/2026');
    expect(screen.getByLabelText('Stored')).toHaveTextContent('2026-11-30');

    await userEvent.click(screen.getByText('Set from outside'));
    expect(box).toHaveValue('09/03/2027');
  });

  it('marks a date that is not a real one and keeps the last good value', async () => {
    render(<Harness start="2026-12-24" />);
    const box = screen.getByLabelText('When');
    await userEvent.clear(box);
    await userEvent.type(box, '31/02/2026');
    fireEvent.blur(box);
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Stored')).toHaveTextContent('');   // cleared, never a wrong date
    await userEvent.clear(box);
    await userEvent.type(box, '4/1/2026');
    fireEvent.blur(box);
    expect(box).toHaveValue('04/01/2026');
    expect(box).not.toHaveAttribute('aria-invalid');
  });
});
