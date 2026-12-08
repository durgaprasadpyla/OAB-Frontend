// 08.12 — film width per substrate on the JSS; the PM tracker's structure and its
// Stay Fresh / Others OAB filter.
import { describe, it, expect } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderApp, oabModule } from './harness.jsx';
import PM from '../pages/PM.jsx';
import { layerFields, layersOfSpec, structureText } from '../lib/jssSpec.js';

const SPEC = {
  spec: 'A1', jobName: 'Lami pouch', material1: 'CC PET', microns1: '12', filmWidth1: '495',
  material2: 'LDPE-NATURAL', microns2: '40', filmWidth2: '510', material: 'CC PET + LDPE-NATURAL', filmWidth: 495, mic: '12',
};

describe('film width per substrate', () => {
  it('reads and writes each substrate\'s width; the job\'s film width is the primary\'s', () => {
    const layers = layersOfSpec(SPEC);
    expect(layers.map((l) => l.width)).toEqual(['495', '510', '']);
    const f = layerFields([{ material: 'CC PET', microns: '12', width: '450' }, { material: 'LDPE', microns: '40', width: '465' }, { material: 'MET PET', microns: '12', width: '480' }]);
    expect([f.filmWidth1, f.filmWidth2, f.filmWidth3, f.filmWidth]).toEqual(['450', '465', '480', 450]);
  });

  it('a spec from before 08.12 keeps its one film width on the primary substrate', () => {
    expect(layersOfSpec({ material1: 'BOPP', microns1: '20', filmWidth: 600 })[0].width).toBe('600');
  });

  it('the PM reads the structure as the plant does', () => {
    expect(structureText(SPEC)).toBe('CC PET . 12 Mic . 495 mm + LDPE-NATURAL . 40 Mic . 510 mm');
  });
});

describe('PM — Production Tracker', () => {
  const row = (so, spec) => ({ so, spec, customer: 'Acme', jobName: 'Job', poQty: 1000, invDisp: 0, manDisp: 0, fg: 0, dispLoc: 'Vizag' });
  const mods = { jss: [SPEC, { spec: 'B2', jobName: 'Roll', material1: 'BOPP', microns1: '20', filmWidth: 600, material: 'BOPP' }],
    oab: oabModule({ SF: [row('26/1', 'A1')], OT: [row('26/2', 'B2')] }) };

  it('shows the structure, and splits Stay Fresh from Others', async () => {
    renderApp(<PM />, { modules: mods, role: 'pm', user: 'pm1' });
    fireEvent.click(await screen.findByText('🖨 Production Tracker'));
    const sf = (await screen.findByText('26/1')).closest('tr');
    expect(within(sf).getByText('CC PET . 12 Mic . 495 mm + LDPE-NATURAL . 40 Mic . 510 mm')).toBeInTheDocument();
    expect(screen.queryByText('Film W')).toBeNull();
    expect(screen.getByText('26/2')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by OAB'), { target: { value: 'SF' } });
    expect(screen.getByText('26/1')).toBeInTheDocument();
    expect(screen.queryByText('26/2')).toBeNull();
    fireEvent.change(screen.getByLabelText('Filter by OAB'), { target: { value: 'OT' } });
    expect(screen.queryByText('26/1')).toBeNull();
    expect(screen.getByText('BOPP . 20 Mic . 600 mm')).toBeInTheDocument();
  });
});
