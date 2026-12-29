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

  it('supports configurable 5/3 closed-center valve stopping cylinder mid-stroke', () => {
    const circuit = {
      id: 'test-53-closed',
      name: '5/3 Closed Test',
      description: 'Test 5/3 closed center valve',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        {
          id: 'v53',
          type: 'valve-52' as const,
          label: 'V53',
          x: 100,
          y: 0,
          config: {
            valveBody: '5/3' as const,
            centerType: 'closed' as const,
            leftActuation: {
              manual: 'pushbutton' as const,
              mechanical: 'none' as const,
              pneumaticElectric: 'none' as const,
              springReturn: true,
            },
            rightActuation: {
              manual: 'pushbutton' as const,
              mechanical: 'none' as const,
              pneumaticElectric: 'none' as const,
              springReturn: true,
            },
          },
        },
        { id: 'cylA', type: 'cylinder-da' as const, label: 'A', x: 200, y: 0, config: { strokeLabel: 'A' } },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v53', toPort: '1' },
        { id: 'c2', fromComp: 'v53', fromPort: '4', toComp: 'cylA', toPort: 'A' },
        { id: 'c3', fromComp: 'v53', fromPort: '2', toComp: 'cylA', toPort: 'B' },
      ],
    };

    let state = createInitialSimState(circuit);
    // Actuate left side briefly so piston moves partway out
    state = setManualButton(state, 'v53', true, 'left');
    state = runFor(circuit, state, 0.28);
    expect(state.compStates['v53'].valvePos).toBe(1);

    // Release -> springs return 5/3 to closed center (pos=0)
    state = setManualButton(state, 'v53', false, 'left');
    state = runFor(circuit, state, 0.4);
    expect(state.compStates['v53'].valvePos).toBe(0);
    const midPos = state.compStates['cylA'].position;
    expect(midPos).toBeGreaterThan(0.1);
    expect(midPos).toBeLessThan(0.95);

    // Now actuate right side -> retracts cylinder back to 0
    state = setManualButton(state, 'v53', true, 'right');
    state = runFor(circuit, state, 1.2);
    expect(state.compStates['v53'].valvePos).toBe(2);
    expect(state.compStates['cylA'].position).toBeLessThan(0.05);
  });

  it('vents both cylinder chambers in 5/3 exhaust-center position', () => {
    const circuit = {
      id: 'test-53-exhaust',
      name: '5/3 Exhaust Test',
      description: 'Test 5/3 exhaust center valve',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        {
          id: 'v53',
          type: 'valve-52' as const,
          label: 'V53',
          x: 100,
          y: 0,
          config: {
            valveBody: '5/3' as const,
            centerType: 'exhaust' as const,
            leftActuation: {
              manual: 'pushbutton' as const,
              mechanical: 'none' as const,
              pneumaticElectric: 'none' as const,
              springReturn: true,
            },
            rightActuation: {
              manual: 'pushbutton' as const,
              mechanical: 'none' as const,
              pneumaticElectric: 'none' as const,
              springReturn: true,
            },
          },
        },
        { id: 'cylA', type: 'cylinder-da' as const, label: 'A', x: 200, y: 0, config: { strokeLabel: 'A' } },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v53', toPort: '1' },
        { id: 'c2', fromComp: 'v53', fromPort: '4', toComp: 'cylA', toPort: 'A' },
        { id: 'c3', fromComp: 'v53', fromPort: '2', toComp: 'cylA', toPort: 'B' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = setManualButton(state, 'v53', true, 'left');
    state = runFor(circuit, state, 0.5);
    expect(state.compStates['cylA'].chamberA).toBeGreaterThan(3);

    // Release -> exhaust center vents both chambers to ~0 bar
    state = setManualButton(state, 'v53', false, 'left');
    state = runFor(circuit, state, 0.8);
    expect(state.compStates['v53'].valvePos).toBe(0);
    expect(state.compStates['cylA'].chamberA).toBeLessThan(0.5);
    expect(state.compStates['cylA'].chamberB).toBeLessThan(0.5);
  });

  it('executes full A+ B+ A- B- sequence in 2-Group Cascade preset without conflicts', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'cascade-ab')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    // Let initial Group II settle
    state = runFor(circuit, state, 0.2);

    // Pulse Start button
    state = setManualButton(state, 'btnStart', true);
    state = runFor(circuit, state, 0.15);
    state = setManualButton(state, 'btnStart', false);

    let sawAExtendedFirst = false;
    let sawBothExtended = false;
    let sawARetractedWhileBOut = false;
    let sawFinalRest = false;

    for (let i = 0; i < 240; i++) {
      state = stepSimulation(circuit, state, 0.02);
      expect(state.conflicts.length).toBe(0);
      const a = state.compStates['cylA'].position;
      const b = state.compStates['cylB'].position;
      if (a > 0.9 && b < 0.2) sawAExtendedFirst = true;
      if (sawAExtendedFirst && a > 0.9 && b > 0.9) sawBothExtended = true;
      if (sawBothExtended && a < 0.15 && b > 0.85) sawARetractedWhileBOut = true;
      if (sawARetractedWhileBOut && a < 0.05 && b < 0.05) sawFinalRest = true;
    }

    expect(sawAExtendedFirst).toBe(true);
    expect(sawBothExtended).toBe(true);
    expect(sawARetractedWhileBOut).toBe(true);
    expect(sawFinalRest).toBe(true);
  });

  it('retracts single-acting cylinder via internal spring when vented', () => {
    const circuit = {
      id: 'test-single-acting',
      name: 'Single Acting Test',
      description: 'Single-acting cylinder spring return test',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        { id: 'v32', type: 'valve-32' as const, label: 'S1', x: 100, y: 0, config: { actuation32: 'pushbutton' as const } },
        {
          id: 'cyl',
          type: 'cylinder-da' as const,
          label: 'Cyl',
          x: 200,
          y: 0,
          config: { cylinderKind: 'single-acting' as const, strokeLabel: 'A' },
        },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v32', toPort: '1' },
        { id: 'c2', fromComp: 'v32', fromPort: '2', toComp: 'cyl', toPort: 'A' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = setManualButton(state, 'v32', true);
    state = runFor(circuit, state, 1.2);
    expect(state.compStates['cyl'].position).toBeGreaterThan(0.9);

    // Release 3/2 valve -> vents port A -> spring retracts cylinder
    state = setManualButton(state, 'v32', false);
    state = runFor(circuit, state, 1.5);
    expect(state.compStates['cyl'].position).toBeLessThan(0.1);
  });

  it('delays output signal in Time Delay Valve according to delaySeconds', () => {
    const circuit = {
      id: 'test-timer',
      name: 'Timer Test',
      description: 'Pneumatic time delay test',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        { id: 'td', type: 'time-delay' as const, label: 'T1', x: 100, y: 0, config: { delaySeconds: 1.0 } },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'td', toPort: '1' },
        { id: 'c2', fromComp: 'src', fromPort: '1', toComp: 'td', toPort: '12' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = runFor(circuit, state, 0.5);
    expect(state.compStates['td'].valvePos).toBe(0);
    expect(state.portPressures['td:2']).toBeLessThan(1.0);

    state = runFor(circuit, state, 0.7);
    expect(state.compStates['td'].valvePos).toBe(1);
    expect(state.portPressures['td:2']).toBeGreaterThan(4.0);
  });

  it('latches relay K1 and energizes solenoid Y1 in Electro-Pneumatic Latching preset', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'electro-latching')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    // Pulse Start (S1) briefly then release -> K1 must stay latched!
    state = setManualButton(state, 'swStart', true);
    state = runFor(circuit, state, 0.1);
    state = setManualButton(state, 'swStart', false);
    state = runFor(circuit, state, 1.2);

    expect(state.activeRelays?.['K1']).toBe(true);
    expect(state.activeSolenoids?.['Y1']).toBe(true);
    expect(state.compStates['cylA'].position).toBeGreaterThan(0.9);

    // Press Stop (S2 NC) -> breaks K1 latch -> Y1 drops -> cylinder retracts!
    state = setManualButton(state, 'swStop', true);
    state = runFor(circuit, state, 0.1);
    state = setManualButton(state, 'swStop', false);
    state = runFor(circuit, state, 1.2);

    expect(state.activeRelays?.['K1']).toBeFalsy();
    expect(state.activeSolenoids?.['Y1']).toBeFalsy();
    expect(state.compStates['cylA'].position).toBeLessThan(0.1);
  });

  it('cycles continuously in Electro-Pneumatic Auto Cycle (Y1/Y2) preset', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'electro-auto-cycle')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    state = setManualButton(state, 'swRun', true);
    let maxPos = 0;
    let retractedAfterExtend = false;
    for (let i = 0; i < 150; i++) {
      state = stepSimulation(circuit, state, 0.02);
      const pos = state.compStates['cylA'].position;
      if (pos > maxPos) maxPos = pos;
      if (maxPos > 0.95 && pos < 0.1) retractedAfterExtend = true;
    }
    expect(maxPos).toBeGreaterThan(0.95);
    expect(retractedAfterExtend).toBe(true);
  });

  it('physically slows cylinder extension via Meter-Out backpressure at 6% vs 100%', () => {
    const fastCircuit = structuredClone(PRESET_CIRCUITS[0]);
    fastCircuit.components.find((c) => c.id === 'fc1')!.config.opening = 1.0;

    const slowCircuit = structuredClone(PRESET_CIRCUITS[0]);
    slowCircuit.components.find((c) => c.id === 'fc1')!.config.opening = 0.06;

    let fastState = createInitialSimState(fastCircuit);
    fastState = runFor(fastCircuit, fastState, 0.25); // charge resting Chamber B to 6 bar
    fastState = setManualButton(fastState, 'btnStart', true);
    fastState = runFor(fastCircuit, fastState, 0.8);

    let slowState = createInitialSimState(slowCircuit);
    slowState = runFor(slowCircuit, slowState, 0.25); // charge resting Chamber B to 6 bar
    slowState = setManualButton(slowState, 'btnStart', true);
    slowState = runFor(slowCircuit, slowState, 0.8);

    // At 0.8s, 100% opening is already near full stroke, while 6% Meter-Out is strongly throttled with live backpressure!
    expect(fastState.compStates['cylA'].position).toBeGreaterThan(0.85);
    expect(slowState.compStates['cylA'].position).toBeLessThan(0.3);
    expect(slowState.compStates['cylA'].chamberB).toBeGreaterThan(3.5);
  });
});
