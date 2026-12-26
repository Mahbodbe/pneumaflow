import { describe, expect, it } from 'vitest';
import { PRESET_CIRCUITS } from './presets';
import {
  createInitialSimState,
  setManualButton,
  stepSimulation,
} from './solver';

function runFor(circuit: (typeof PRESET_CIRCUITS)[0], state: ReturnType<typeof createInitialSimState>, seconds: number) {
  let s = state;
  const dt = 0.02;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    s = stepSimulation(circuit, s, dt);
  }
  return s;
}

describe('PneumaFlow Nodal Pneumatic Solver', () => {
  it('extends and retracts cylinder in A+ A- Indirect Control preset', () => {
    const circuit = PRESET_CIRCUITS[0];
    let state = createInitialSimState(circuit);

    // Press Start
    state = setManualButton(state, 'btnStart', true);
    state = runFor(circuit, state, 0.15);
    state = setManualButton(state, 'btnStart', false);
    state = runFor(circuit, state, 1.5);

    expect(state.compStates['cylA'].position).toBeGreaterThan(0.9);

    // Press Return
    state = setManualButton(state, 'btnReturn', true);
    state = runFor(circuit, state, 0.15);
    state = setManualButton(state, 'btnReturn', false);
    state = runFor(circuit, state, 1.5);

    expect(state.compStates['cylA'].position).toBeLessThan(0.1);
  });

  it('enforces AND gate in Two-Hand Safety preset', () => {
    const circuit = PRESET_CIRCUITS[1];
    let state = createInitialSimState(circuit);

    // Press only S1
    state = setManualButton(state, 'btnS1', true);
    state = runFor(circuit, state, 0.8);
    expect(state.compStates['cylA'].position).toBeLessThan(0.05);

    // Now also press S2
    state = setManualButton(state, 'btnS2', true);
    state = runFor(circuit, state, 1.2);
    expect(state.compStates['cylA'].position).toBeGreaterThan(0.9);
  });

  it('detects simultaneous 12+14 signal conflict on 5/2 valve', () => {
    const circuit = PRESET_CIRCUITS[0];
    let state = createInitialSimState(circuit);

    state = setManualButton(state, 'btnStart', true);
    state = setManualButton(state, 'btnReturn', true);
    state = runFor(circuit, state, 0.1);

    expect(state.compStates['v52'].signalConflict).toBe(true);
    expect(state.conflicts).toContain('v52');
  });

  it('cycles continuously in Auto-Reciprocating preset when Run is enabled', () => {
    const circuit = PRESET_CIRCUITS[2];
    let state = createInitialSimState(circuit);

    state = setManualButton(state, 'btnRun', true);
    let maxPos = 0;
    let retractedAfterExtend = false;
    for (let i = 0; i < 150; i++) {
      state = stepSimulation(circuit, state, 0.02);
      const pos = state.compStates['cylA'].position;
      if (pos > maxPos) maxPos = pos;
      if (maxPos > 0.95 && pos < 0.1) {
        retractedAfterExtend = true;
      }
    }
    expect(maxPos).toBeGreaterThan(0.95);
    expect(retractedAfterExtend).toBe(true);
  });
});
