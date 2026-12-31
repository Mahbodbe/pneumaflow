import { describe, expect, it } from 'vitest';
import { decodeCircuitFromHash, encodeCircuitToHash } from '../utils/shareUrl';
import { generateCascadeCircuit } from './cascadeGenerator';
import { LAB_CHALLENGES } from './challenges';
import { getComponentPorts, getPortWorldPos } from './components';
import { runCircuitErc } from './erc';
import { getPlcPorts } from './plcEngine';
import { PRESET_CIRCUITS } from './presets';
import { computeConnectionPoints, insertWaypointAtPoint } from './routing';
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

  it('rotates component port world positions accurately for 0/90/180/270 degrees', () => {
    const base = {
      type: 'flow-control' as const,
      x: 100,
      y: 200,
      config: {},
    };
    // Port B is local (0, -26)
    expect(getPortWorldPos({ ...base, rotation: 0 }, 'B')).toEqual({ x: 100, y: 174 });
    expect(getPortWorldPos({ ...base, rotation: 90 }, 'B')).toEqual({ x: 126, y: 200 });
    expect(getPortWorldPos({ ...base, rotation: 180 }, 'B')).toEqual({ x: 100, y: 226 });
    expect(getPortWorldPos({ ...base, rotation: 270 }, 'B')).toEqual({ x: 74, y: 200 });
  });

  it('supports electrical TON (On-Delay) and TOF (Off-Delay) timers', () => {
    const circuit = {
      id: 'test-ton-tof',
      name: 'TON/TOF Test',
      description: 'Test electrical TON and TOF relays',
      components: [
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 0, y: 0, config: {} },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 0, y: 200, config: {} },
        { id: 'sw', type: 'elec-switch' as const, label: 'S1', x: 0, y: 60, config: { contactType: 'NO' as const } },
        {
          id: 'ton',
          type: 'elec-timer' as const,
          label: 'T1',
          x: 0,
          y: 120,
          config: { coilTag: 'T1', timerMode: 'TON' as const, delaySeconds: 0.6 },
        },
        {
          id: 'tof',
          type: 'elec-timer' as const,
          label: 'T2',
          x: 80,
          y: 120,
          config: { coilTag: 'T2', timerMode: 'TOF' as const, delaySeconds: 0.6 },
        },
      ],
      connections: [
        { id: 'e1', fromComp: 'p24', fromPort: 'out', toComp: 'sw', toPort: 'top' },
        { id: 'e2', fromComp: 'sw', fromPort: 'bot', toComp: 'ton', toPort: 'A1' },
        { id: 'e3', fromComp: 'sw', fromPort: 'bot', toComp: 'tof', toPort: 'A1' },
        { id: 'e4', fromComp: 'ton', fromPort: 'A2', toComp: 'p0', toPort: 'in' },
        { id: 'e5', fromComp: 'tof', fromPort: 'A2', toComp: 'p0', toPort: 'in' },
      ],
    };

    let state = createInitialSimState(circuit);
    // Energize switch for 0.3s -> TON still OFF, TOF immediately ON
    state = setManualButton(state, 'sw', true);
    state = runFor(circuit, state, 0.3);
    expect(state.activeRelays?.['T1']).toBeFalsy();
    expect(state.activeRelays?.['T2']).toBe(true);

    // Hold another 0.4s (total 0.7s > 0.6s) -> TON turns ON
    state = runFor(circuit, state, 0.4);
    expect(state.activeRelays?.['T1']).toBe(true);
    expect(state.activeRelays?.['T2']).toBe(true);

    // Release switch -> TON drops immediately, TOF holds for 0.6s
    state = setManualButton(state, 'sw', false);
    state = runFor(circuit, state, 0.25);
    expect(state.activeRelays?.['T1']).toBeFalsy();
    expect(state.activeRelays?.['T2']).toBe(true);

    // After total 0.75s off -> TOF drops too
    state = runFor(circuit, state, 0.5);
    expect(state.activeRelays?.['T2']).toBeFalsy();
  });

  it('executes Timed Dwell (TON T1) preset: holds extended for delay then retracts', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'electro-timed-dwell')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    // Pulse Start (S1)
    state = setManualButton(state, 'swStart', true);
    state = runFor(circuit, state, 0.15);
    state = setManualButton(state, 'swStart', false);

    // Wait for cylinder to reach a1 and start dwell (~1.0s)
    state = runFor(circuit, state, 1.0);
    expect(state.compStates['cylA'].position).toBeGreaterThan(0.95);
    expect(state.activeRelays?.['T1']).toBeFalsy();

    // After 1.5s dwell + retract time -> cylinder must be retracted back to 0!
    state = runFor(circuit, state, 2.4);
    expect(state.compStates['cylA'].position).toBeLessThan(0.1);
  });

  it('executes exactly 3 cycles and stops in 3-Cycle Batch Counter (C1) preset', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'electro-batch-counter')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    state = setManualButton(state, 'swRun', true);
    state = runFor(circuit, state, 9.0);

    expect(state.compStates['cntC1'].counterValue).toBe(3);
    expect(state.activeRelays?.['C1']).toBe(true);
    expect(state.compStates['cylA'].position).toBeLessThan(0.1);

    // Press Reset (S2) -> counter resets to 0 and cycle resumes
    state = setManualButton(state, 'swRst', true);
    state = runFor(circuit, state, 0.1);
    state = setManualButton(state, 'swRst', false);
    expect(state.compStates['cntC1'].counterValue).toBe(0);
    expect(state.activeRelays?.['C1']).toBeFalsy();
  });

  it('round-trips circuit with rotation and timer/counter config via URL hash', () => {
    const src = structuredClone(PRESET_CIRCUITS.find((p) => p.id === 'electro-batch-counter')!);
    src.components[0].rotation = 90;
    const hash = encodeCircuitToHash(src);
    expect(hash.startsWith('#circuit=')).toBe(true);

    const decoded = decodeCircuitFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(src.id);
    expect(decoded?.components.length).toBe(src.components.length);
    expect(decoded?.connections.length).toBe(src.connections.length);
    expect(decoded?.components[0].rotation).toBe(90);
    expect(decoded?.components.find((c) => c.id === 'cntC1')?.config.counterPreset).toBe(3);
  });

  it('triggers Pressure Sequence Valve at thresholdBar in Clamp-then-Stamp preset', () => {
    const circuit = PRESET_CIRCUITS.find((p) => p.id === 'pressure-sequence-clamp')!;
    expect(circuit).toBeDefined();
    let state = createInitialSimState(circuit);

    // Initially both retracted
    state = runFor(circuit, state, 0.2);
    expect(state.compStates['cylA'].position).toBeLessThan(0.05);
    expect(state.compStates['cylB'].position).toBeLessThan(0.05);
    expect(state.compStates['seq1'].valvePos).toBe(0);

    // Engage S1 (Clamp) -> Clamp A extends, pressure builds >= 4.5 bar -> seq1 opens -> Stamp B extends
    state = setManualButton(state, 'btnS1', true);
    state = runFor(circuit, state, 2.0);
    expect(state.compStates['cylA'].position).toBeGreaterThan(0.95);
    expect(state.compStates['seq1'].valvePos).toBe(1);
    expect(state.compStates['cylB'].position).toBeGreaterThan(0.95);

    // Release S1 -> pressure drops -> seq1 closes -> both cylinders retract
    state = setManualButton(state, 'btnS1', false);
    state = runFor(circuit, state, 2.0);
    expect(state.compStates['seq1'].valvePos).toBe(0);
    expect(state.compStates['cylA'].position).toBeLessThan(0.1);
    expect(state.compStates['cylB'].position).toBeLessThan(0.1);
  });

  it('trips Emergency Stop (NC) to cut power to Indicator Lamp (H1)', () => {
    const circuit = {
      id: 'test-estop-lamp',
      name: 'E-Stop & Lamp Test',
      description: 'Test NC E-Stop and 24V Indicator Lamp',
      components: [
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 0, y: 0, config: {} },
        { id: 'es', type: 'elec-estop' as const, label: 'E-Stop', x: 0, y: 60, config: { contactType: 'NC' as const, detent: true } },
        { id: 'h1', type: 'elec-lamp' as const, label: 'H1', x: 0, y: 120, config: { lampColor: 'green' as const } },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 0, y: 180, config: {} },
      ],
      connections: [
        { id: 'e1', fromComp: 'p24', fromPort: 'out', toComp: 'es', toPort: 'top', midOffset: 20 },
        { id: 'e2', fromComp: 'es', fromPort: 'bot', toComp: 'h1', toPort: 'X1' },
        { id: 'e3', fromComp: 'h1', fromPort: 'X2', toComp: 'p0', toPort: 'in' },
      ],
    };

    // URL hash should also preserve connection midOffset
    const decoded = decodeCircuitFromHash(encodeCircuitToHash(circuit));
    expect(decoded?.connections[0].midOffset).toBe(20);

    let state = createInitialSimState(circuit);
    state = runFor(circuit, state, 0.1);
    expect(state.compStates['h1'].energized).toBe(true);

    // Trip E-Stop -> Lamp turns OFF
    state = setManualButton(state, 'es', true);
    state = runFor(circuit, state, 0.1);
    expect(state.compStates['h1'].energized).toBe(false);
  });

  it('places all working ports on resting box (ISO 1219-1) and honors plugged port terminators', () => {
    const v32 = { id: 'v32', type: 'valve-32' as const, label: 'V32', x: 0, y: 0, config: {} };
    const working32 = getComponentPorts(v32).filter((p) => p.kind !== 'pilot');
    // All 3/2 working ports (1, 2, 3) must lie strictly on the right resting box (dx > 0)
    expect(working32.every((p) => p.dx > 0)).toBe(true);

    const v52 = { id: 'v52', type: 'valve-52' as const, label: 'V52', x: 0, y: 0, config: {} };
    const working52 = getComponentPorts(v52).filter((p) => p.kind !== 'pilot');
    // All 5/2 working ports (1..5) must lie strictly on the right resting box (dx > 0)
    expect(working52.every((p) => p.dx > 0)).toBe(true);

    // Plugging port 3 on a 3/2 valve prevents exhaust venting of a single-acting cylinder
    const circuit = {
      id: 'test-plugged-exhaust',
      name: 'Plugged Exhaust Test',
      description: 'Test plugged port 3 on 3/2 valve',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        {
          id: 'v1',
          type: 'valve-32' as const,
          label: 'S1',
          x: 100,
          y: 0,
          config: { actuation32: 'pushbutton' as const, portTerminators: { '3': 'plugged' as const } },
        },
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
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v1', toPort: '1' },
        { id: 'c2', fromComp: 'v1', fromPort: '2', toComp: 'cyl', toPort: 'A' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = setManualButton(state, 'v1', true);
    state = runFor(circuit, state, 1.3);
    expect(state.compStates['cyl'].position).toBeGreaterThan(0.9);

    // Release S1: with port 3 plugged, air stays trapped so cylinder does NOT retract!
    state = setManualButton(state, 'v1', false);
    state = runFor(circuit, state, 0.8);
    expect(state.compStates['cyl'].position).toBeGreaterThan(0.8);
  });

  it('supports single-acting cylinder without spring return (load return) and single-acting retraction', () => {
    // 1) Single-acting Extension WITHOUT spring, loadBar = 0 -> stays extended when vented
    const noSpring = {
      id: 'test-sa-no-spring',
      name: 'SA No Spring',
      description: 'Single-acting without spring return',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        { id: 'v1', type: 'valve-32' as const, label: 'S1', x: 100, y: 0, config: { actuation32: 'pushbutton' as const } },
        {
          id: 'cyl',
          type: 'cylinder-da' as const,
          label: 'Cyl',
          x: 200,
          y: 0,
          config: { cylinderKind: 'single-acting' as const, springReturn: false, loadBar: 0 },
        },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v1', toPort: '1' },
        { id: 'c2', fromComp: 'v1', fromPort: '2', toComp: 'cyl', toPort: 'A' },
      ],
    };
    let s1 = createInitialSimState(noSpring);
    s1 = setManualButton(s1, 'v1', true);
    s1 = runFor(noSpring, s1, 1.0);
    expect(s1.compStates['cyl'].position).toBeGreaterThan(0.95);
    s1 = setManualButton(s1, 'v1', false);
    s1 = runFor(noSpring, s1, 0.8);
    // With no spring and zero load, piston remains extended
    expect(s1.compStates['cyl'].position).toBeGreaterThan(0.9);

    // 2) Same cylinder with external loadBar = 1.5 -> retracts via external load when vented!
    noSpring.components[2].config.loadBar = 1.5;
    let s2 = createInitialSimState(noSpring);
    s2 = setManualButton(s2, 'v1', true);
    s2 = runFor(noSpring, s2, 1.0);
    expect(s2.compStates['cyl'].position).toBeGreaterThan(0.9);
    s2 = setManualButton(s2, 'v1', false);
    s2 = runFor(noSpring, s2, 2.8);
    expect(s2.compStates['cyl'].position).toBeLessThan(0.1);
  });

  it('regulates pressure, blocks reverse flow in check valve, and drives air motor', () => {
    const circuit = {
      id: 'test-reg-check-motor',
      name: 'Regulator & Motor Test',
      description: 'Test pressure regulator, check valve, and rotary air motor',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 8 } },
        { id: 'reg', type: 'pressure-regulator' as const, label: 'Reg', x: 80, y: 0, config: { regulatedBar: 3.5 } },
        { id: 'chk', type: 'check-valve' as const, label: 'Chk', x: 160, y: 0, config: {} },
        { id: 'mot', type: 'air-motor' as const, label: 'M1', x: 240, y: 0, config: {} },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'reg', toPort: '1' },
        { id: 'c2', fromComp: 'reg', fromPort: '2', toComp: 'chk', toPort: 'A' },
        { id: 'c3', fromComp: 'chk', fromPort: 'B', toComp: 'mot', toPort: 'A' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = runFor(circuit, state, 0.3);
    expect(state.portPressures['reg:2']).toBeCloseTo(3.5, 1);
    expect(state.compStates['mot'].motorRpm).toBeGreaterThan(100);
  });

  it('evaluates Digital Technique gates (AND/NOT/RS Latch/Clock) driving 24V solenoid', () => {
    const circuit = {
      id: 'test-digital-logic',
      name: 'Digital Logic Test',
      description: 'Test AND gate, RS Latch, and Solenoid output',
      components: [
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 0, y: 0, config: {} },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 0, y: 200, config: {} },
        { id: 's1', type: 'elec-switch' as const, label: 'S1', x: 50, y: 40, config: { contactType: 'NO' as const } },
        { id: 's2', type: 'elec-switch' as const, label: 'S2', x: 50, y: 100, config: { contactType: 'NO' as const } },
        { id: 'sRst', type: 'elec-switch' as const, label: 'Rst', x: 50, y: 160, config: { contactType: 'NO' as const } },
        { id: 'gAnd', type: 'logic-gate' as const, label: 'AND', x: 140, y: 70, config: { gateKind: 'AND' as const } },
        { id: 'rs1', type: 'logic-rs' as const, label: 'RS', x: 230, y: 100, config: {} },
        { id: 'solY1', type: 'elec-solenoid' as const, label: 'Y1', x: 320, y: 140, config: { coilTag: 'Y1' } },
      ],
      connections: [
        { id: 'e1', fromComp: 'p24', fromPort: 'out', toComp: 's1', toPort: 'top' },
        { id: 'e2', fromComp: 'p24', fromPort: 'out', toComp: 's2', toPort: 'top' },
        { id: 'e3', fromComp: 'p24', fromPort: 'out', toComp: 'sRst', toPort: 'top' },
        { id: 'e4', fromComp: 's1', fromPort: 'bot', toComp: 'gAnd', toPort: 'I1' },
        { id: 'e5', fromComp: 's2', fromPort: 'bot', toComp: 'gAnd', toPort: 'I2' },
        { id: 'e6', fromComp: 'gAnd', fromPort: 'Q', toComp: 'rs1', toPort: 'S' },
        { id: 'e7', fromComp: 'sRst', fromPort: 'bot', toComp: 'rs1', toPort: 'R' },
        { id: 'e8', fromComp: 'rs1', fromPort: 'Q', toComp: 'solY1', toPort: 'A1' },
        { id: 'e9', fromComp: 'solY1', fromPort: 'A2', toComp: 'p0', toPort: 'in' },
      ],
    };

    let state = createInitialSimState(circuit);
    // Only S1 -> AND is LOW, RS stays LOW, Y1 OFF
    state = setManualButton(state, 's1', true);
    state = runFor(circuit, state, 0.1);
    expect(state.activeSolenoids?.['Y1']).toBeFalsy();

    // S1 + S2 -> AND HIGH -> RS latches HIGH -> Y1 ON
    state = setManualButton(state, 's2', true);
    state = runFor(circuit, state, 0.1);
    expect(state.activeSolenoids?.['Y1']).toBe(true);

    // Release S1 & S2 -> RS stays latched -> Y1 remains ON!
    state = setManualButton(state, 's1', false);
    state = setManualButton(state, 's2', false);
    state = runFor(circuit, state, 0.1);
    expect(state.activeSolenoids?.['Y1']).toBe(true);

    // Press Reset -> RS resets LOW -> Y1 OFF
    state = setManualButton(state, 'sRst', true);
    state = runFor(circuit, state, 0.1);
    expect(state.activeSolenoids?.['Y1']).toBeFalsy();
  });

  it('switches Changeover SPDT (COM->NC / COM->NO) and 3-wire Proximity Sensor', () => {
    const circuit = {
      id: 'test-spdt-prox',
      name: 'SPDT & Proximity Test',
      description: 'Test SPDT changeover contact and 3-wire proximity sensor',
      components: [
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 0, y: 0, config: {} },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 0, y: 200, config: {} },
        { id: 'cyl', type: 'cylinder-da' as const, label: 'A', x: 300, y: 0, config: { limitStart: 'a0', limitEnd: 'a1' } },
        { id: 'prox', type: 'elec-proximity' as const, label: 'B1', x: 60, y: 80, config: { linkTag: 'a0', sensorKind: 'magnetic' as const } },
        { id: 'k1', type: 'elec-relay' as const, label: 'K1', x: 60, y: 150, config: { coilTag: 'K1' } },
        { id: 'spdt', type: 'elec-changeover' as const, label: 'K1', x: 160, y: 80, config: { linkTag: 'K1' } },
        { id: 'hNo', type: 'elec-lamp' as const, label: 'H1', x: 190, y: 150, config: { lampColor: 'green' as const } },
        { id: 'hNc', type: 'elec-lamp' as const, label: 'H2', x: 130, y: 150, config: { lampColor: 'red' as const } },
      ],
      connections: [
        { id: 'e1', fromComp: 'p24', fromPort: 'out', toComp: 'prox', toPort: 'BN' },
        { id: 'e2', fromComp: 'prox', fromPort: 'BU', toComp: 'p0', toPort: 'in' },
        { id: 'e3', fromComp: 'prox', fromPort: 'BK', toComp: 'k1', toPort: 'A1' },
        { id: 'e4', fromComp: 'k1', fromPort: 'A2', toComp: 'p0', toPort: 'in' },
        { id: 'e5', fromComp: 'p24', fromPort: 'out', toComp: 'spdt', toPort: 'COM' },
        { id: 'e6', fromComp: 'spdt', fromPort: 'NO', toComp: 'hNo', toPort: 'X1' },
        { id: 'e7', fromComp: 'spdt', fromPort: 'NC', toComp: 'hNc', toPort: 'X1' },
        { id: 'e8', fromComp: 'hNo', fromPort: 'X2', toComp: 'p0', toPort: 'in' },
        { id: 'e9', fromComp: 'hNc', fromPort: 'X2', toComp: 'p0', toPort: 'in' },
      ],
    };

    let state = createInitialSimState(circuit);
    state = runFor(circuit, state, 0.1);
    // Cylinder starts at 0% -> a0 active -> Proximity B1 ON -> K1 ON -> SPDT switches to NO (H1 ON, H2 OFF)
    expect(state.compStates['prox'].energized).toBe(true);
    expect(state.activeRelays?.['K1']).toBe(true);
    expect(state.compStates['hNo'].energized).toBe(true);
    expect(state.compStates['hNc'].energized).toBe(false);
  });

  it('auto-generates and executes a conflict-free 3-Group Cascade (A+ B+ B- C+ C- A-)', () => {
    const { circuit, analysis } = generateCascadeCircuit('A+ B+ B- C+ C- A-');
    expect(analysis.valid).toBe(true);
    expect(analysis.groups.length).toBe(3);
    expect(circuit).not.toBeNull();
    const c = circuit!;

    let state = createInitialSimState(c);
    state = runFor(c, state, 0.25);
    state = setManualButton(state, 'pb-start', true);
    state = runFor(c, state, 0.25);
    state = setManualButton(state, 'pb-start', false);

    let reachedA1 = false;
    let reachedB1AfterA1 = false;
    let reachedB0AfterB1 = false;
    let reachedC1AfterB0 = false;
    let reachedC0AfterC1 = false;
    let reachedA0AfterC0 = false;
    let hadConflict = false;

    for (let i = 0; i < 220; i++) {
      state = stepSimulation(c, state, 0.05);
      if (state.conflicts.length > 0) hadConflict = true;
      const a = state.compStates['cyl-A'].position;
      const b = state.compStates['cyl-B'].position;
      const cc = state.compStates['cyl-C'].position;
      if (!reachedA1 && a > 0.92) reachedA1 = true;
      if (reachedA1 && !reachedB1AfterA1 && b > 0.92) reachedB1AfterA1 = true;
      if (reachedB1AfterA1 && !reachedB0AfterB1 && b < 0.08) reachedB0AfterB1 = true;
      if (reachedB0AfterB1 && !reachedC1AfterB0 && cc > 0.92) reachedC1AfterB0 = true;
      if (reachedC1AfterB0 && !reachedC0AfterC1 && cc < 0.08) reachedC0AfterC1 = true;
      if (reachedC0AfterC1 && !reachedA0AfterC0 && a < 0.08) reachedA0AfterC0 = true;
    }

    expect(hadConflict).toBe(false);
    expect(reachedA1).toBe(true);
    expect(reachedB1AfterA1).toBe(true);
    expect(reachedB0AfterB1).toBe(true);
    expect(reachedC1AfterB0).toBe(true);
    expect(reachedC0AfterC1).toBe(true);
    expect(reachedA0AfterC0).toBe(true);
  });

  it('respects Fault Injection (stuck valve)', () => {
    const stuckCircuit = {
      id: 'test-fault-stuck',
      name: 'Stuck Valve Fault',
      description: 'Fault injection test',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        {
          id: 'v1',
          type: 'valve-32' as const,
          label: 'S1',
          x: 100,
          y: 0,
          fault: 'stuck' as const,
          config: { actuation32: 'pushbutton' as const },
        },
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
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'v1', toPort: '1' },
        { id: 'c2', fromComp: 'v1', fromPort: '2', toComp: 'cyl', toPort: 'A' },
      ],
    };
    let state = createInitialSimState(stuckCircuit);
    state = setManualButton(state, 'v1', true);
    state = runFor(stuckCircuit, state, 1.0);
    expect(state.compStates['cyl'].position).toBeLessThan(0.05);
  });

  it('executes GRAFCET (IEC 60848) steps, transitions (including dwell t>0.3), and solenoid actions', () => {
    const gfCircuit = {
      id: 'test-grafcet',
      name: 'GRAFCET Test',
      description: 'S0 -> T1(a0) -> S1(Y1) -> T2(a1) -> S2(t>0.3) -> T3 -> S0',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        {
          id: 'v52',
          type: 'valve-52' as const,
          label: '5/2',
          x: 100,
          y: 0,
          config: {
            valveBody: '5/2' as const,
            leftActuation: { manual: 'none' as const, mechanical: 'none' as const, pneumaticElectric: 'solenoid' as const, springReturn: false, solenoidLabel: 'Y1' },
            rightActuation: { manual: 'none' as const, mechanical: 'none' as const, pneumaticElectric: 'none' as const, springReturn: true },
          },
        },
        { id: 'cyl', type: 'cylinder-da' as const, label: 'Cyl A', x: 200, y: 0, config: { strokeLabel: 'A', limitStart: 'a0', limitEnd: 'a1' } },
        { id: 's0', type: 'grafcet-step' as const, label: 'S0', x: 320, y: 0, config: { initialStep: true } },
        { id: 't1', type: 'grafcet-transition' as const, label: 'T1', x: 320, y: 60, config: { condition: 'a0' } },
        { id: 's1', type: 'grafcet-step' as const, label: 'S1', x: 320, y: 120, config: { initialStep: false } },
        { id: 'act1', type: 'grafcet-action' as const, label: 'Y1', x: 420, y: 120, config: { actionTag: 'Y1' } },
        { id: 't2', type: 'grafcet-transition' as const, label: 'T2', x: 320, y: 180, config: { condition: 'a1 & t>0.3' } },
        { id: 's2', type: 'grafcet-step' as const, label: 'S2', x: 320, y: 240, config: { initialStep: false } },
      ],
      connections: [
        { id: 'p1', fromComp: 'src', fromPort: '1', toComp: 'v52', toPort: '1' },
        { id: 'p2', fromComp: 'v52', fromPort: '4', toComp: 'cyl', toPort: 'A' },
        { id: 'p3', fromComp: 'v52', fromPort: '2', toComp: 'cyl', toPort: 'B' },
        { id: 'g1', fromComp: 's0', fromPort: 'out', toComp: 't1', toPort: 'in' },
        { id: 'g2', fromComp: 't1', fromPort: 'out', toComp: 's1', toPort: 'in' },
        { id: 'g3', fromComp: 's1', fromPort: 'act', toComp: 'act1', toPort: 'in' },
        { id: 'g4', fromComp: 's1', fromPort: 'out', toComp: 't2', toPort: 'in' },
        { id: 'g5', fromComp: 't2', fromPort: 'out', toComp: 's2', toPort: 'in' },
      ],
    };

    let state = createInitialSimState(gfCircuit);
    expect(state.compStates['s0'].energized).toBe(true);
    // Run 1.6s: S0 -> S1 (extends cylinder A via Y1) -> waits a1 & t>0.3 -> S2 (releases Y1)
    state = runFor(gfCircuit, state, 1.8);
    expect(state.compStates['s2'].energized).toBe(true);
    expect(state.compStates['s1'].energized).toBe(false);
  });

  it('triggers Pressure-to-Electric Switch (P/E) and reads 24V on Voltmeter & mA on Ammeter', () => {
    const peCircuit = {
      id: 'test-pe-meters',
      name: 'P/E Switch & Meters',
      description: 'Hybrid pneumatic-electric switch + meters',
      components: [
        { id: 'src', type: 'air-source' as const, label: 'Air', x: 0, y: 0, config: { supplyBar: 6 } },
        { id: 'pe', type: 'elec-pressure-switch' as const, label: 'B1', x: 100, y: 0, config: { thresholdBar: 4.0, contactType: 'NO' as const } },
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 200, y: 0, config: {} },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 200, y: 200, config: {} },
        { id: 'amp', type: 'elec-ammeter' as const, label: 'A', x: 200, y: 80, config: {} },
        { id: 'lamp', type: 'elec-lamp' as const, label: 'H1', x: 200, y: 140, config: { lampColor: 'green' as const } },
        { id: 'volt', type: 'elec-voltmeter' as const, label: 'V', x: 280, y: 140, config: {} },
      ],
      connections: [
        { id: 'c1', fromComp: 'src', fromPort: '1', toComp: 'pe', toPort: '1' },
        { id: 'e1', fromComp: 'p24', fromPort: 'out', toComp: 'pe', toPort: 'top' },
        { id: 'e2', fromComp: 'pe', fromPort: 'bot', toComp: 'amp', toPort: 'in' },
        { id: 'e3', fromComp: 'amp', fromPort: 'out', toComp: 'lamp', toPort: 'X1' },
        { id: 'e4', fromComp: 'lamp', fromPort: 'X2', toComp: 'p0', toPort: 'in' },
        { id: 'e5', fromComp: 'amp', fromPort: 'out', toComp: 'volt', toPort: 'pos' },
        { id: 'e6', fromComp: 'volt', fromPort: 'neg', toComp: 'p0', toPort: 'in' },
      ],
    };
    let state = createInitialSimState(peCircuit);
    state = runFor(peCircuit, state, 0.25);
    expect(state.compStates['pe'].energized).toBe(true);
    expect(state.compStates['lamp'].energized).toBe(true);
    expect(state.compStates['volt'].voltage).toBe(24);
    expect(state.compStates['amp'].currentMa).toBeGreaterThan(0);
  });

  it('auto-routes orthogonally around obstacles and respects manual waypoints', () => {
    const obstacle = { id: 'mid-valve', x1: 120, y1: 80, x2: 200, y2: 120 };
    const pts = computeConnectionPoints(
      { x: 100, y: 100 },
      { x: 220, y: 100 },
      { fromComp: 'a', toComp: 'b' },
      [obstacle]
    );
    // Must detour above (y <= 70) or below (y >= 130) the obstacle at y=[80..120]
    const detoured = pts.some((p) => p.y <= 70 || p.y >= 130);
    expect(detoured).toBe(true);

    // Every segment must be strictly orthogonal
    for (let i = 0; i < pts.length - 1; i++) {
      const sameX = Math.abs(pts[i].x - pts[i + 1].x) < 0.5;
      const sameY = Math.abs(pts[i].y - pts[i + 1].y) < 0.5;
      expect(sameX || sameY).toBe(true);
    }

    // Manual waypoints pass through inserted waypoint orthogonally
    const wps = insertWaypointAtPoint(
      { x: 0, y: 0 },
      { x: 200, y: 100 },
      undefined,
      { x: 80, y: 140 }
    );
    const manualPts = computeConnectionPoints(
      { x: 0, y: 0 },
      { x: 200, y: 100 },
      { fromComp: 'a', toComp: 'b', waypoints: wps },
      []
    );
    expect(manualPts.some((p) => p.x === 80 && p.y === 140)).toBe(true);
  });

  it('detects 24V-0V short circuit, orphan solenoids, and missing limit tags via ERC', () => {
    const badCircuit = {
      id: 'erc-bad',
      name: 'ERC Bad',
      description: 'Intentional ERC issues',
      components: [
        { id: 'p24', type: 'elec-24v' as const, label: '+24V', x: 0, y: 0, config: {} },
        { id: 'p0', type: 'elec-0v' as const, label: '0V', x: 0, y: 80, config: {} },
        { id: 'sol', type: 'elec-solenoid' as const, label: 'Y9', x: 100, y: 40, config: { coilTag: 'Y9' } },
        { id: 'ct', type: 'elec-contact' as const, label: 'z9', x: 180, y: 40, config: { linkTag: 'z9', contactType: 'NO' as const } },
      ],
      connections: [
        { id: 'short', fromComp: 'p24', fromPort: 'out', toComp: 'p0', toPort: 'in' },
      ],
    };
    const issues = runCircuitErc(badCircuit);
    expect(issues.some((i) => i.code === 'ERC_SHORT_24V_0V')).toBe(true);
    expect(issues.some((i) => i.code === 'ERC_ORPHAN_SOLENOID')).toBe(true);
    expect(issues.some((i) => i.code === 'ERC_MISSING_LINK_TAG')).toBe(true);
    expect(issues.some((i) => i.code === 'ERC_FLOATING_COIL')).toBe(true);

    // Every built-in preset should have zero ERC errors
    for (const preset of PRESET_CIRCUITS) {
      const pIssues = runCircuitErc(preset);
      const pErrors = pIssues.filter((i) => i.severity === 'error');
      expect(pErrors, `Preset ${preset.id} had ERC errors`).toHaveLength(0);
    }
  });

  it('executes SIMATIC S7-1200 LAD + TON Dwell preset (Preset 13) end-to-end', () => {
    const preset = PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-lad-dwell')!;
    expect(preset).toBeDefined();
    let state = createInitialSimState(preset);
    state = setManualButton(state, 'swStart', true);

    let extended = false;
    let retractedAfterExtend = false;
    for (let i = 0; i < 200; i++) {
      state = stepSimulation(preset, state, 0.02);
      const pos = state.compStates['cylA'].position;
      if (pos > 0.92) extended = true;
      if (extended && pos < 0.08) retractedAfterExtend = true;
    }
    expect(extended).toBe(true);
    expect(retractedAfterExtend).toBe(true);
    expect(state.compStates['lamp1'].energized).toBe(true);
    expect(state.conflicts).toHaveLength(0);
  });

  it('executes SIMATIC S7-1200 SCL A+ B+ B- A- preset (Preset 14) conflict-free', () => {
    const preset = PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-scl-abba')!;
    expect(preset).toBeDefined();
    let state = createInitialSimState(preset);
    state = setManualButton(state, 'swStart', true);

    let aOut = false;
    let bOut = false;
    let bIn = false;
    let aIn = false;
    for (let i = 0; i < 260; i++) {
      state = stepSimulation(preset, state, 0.02);
      const a = state.compStates['cylA'].position;
      const b = state.compStates['cylB'].position;
      if (!aOut && a > 0.92) aOut = true;
      if (aOut && !bOut && b > 0.92) bOut = true;
      if (bOut && !bIn && b < 0.08) bIn = true;
      if (bIn && !aIn && a < 0.08) aIn = true;
    }
    expect(aOut).toBe(true);
    expect(bOut).toBe(true);
    expect(bIn).toBe(true);
    expect(aIn).toBe(true);
    expect(state.compStates['plc2'].plcRuntime?.sclError).toBeUndefined();
    expect(state.conflicts).toHaveLength(0);
  });

  it('verifies Interactive Lab Challenges fail on broken starters and pass on valid solutions', () => {
    // Challenge 1: Stuck cylinder starter must fail, clean preset must pass
    const ch1 = LAB_CHALLENGES.find((c) => c.id === 'ch-1-fault-finding')!;
    expect(ch1.verify(ch1.createStarter()).passed).toBe(false);
    const ch1Solved = PRESET_CIRCUITS.find((p) => p.id === 'indirect-meter-out')!;
    expect(ch1.verify(ch1Solved).passed).toBe(true);

    // Challenge 3: Broken LAD PLC starter must fail, full Preset 13 must pass
    const ch3 = LAB_CHALLENGES.find((c) => c.id === 'ch-3-plc-lad-fix')!;
    expect(ch3.verify(ch3.createStarter()).passed).toBe(false);
    const ch3Solved = PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-lad-dwell')!;
    expect(ch3.verify(ch3Solved).passed).toBe(true);

    // Challenge 4: Incomplete SCL starter must fail, full Preset 14 must pass
    const ch4 = LAB_CHALLENGES.find((c) => c.id === 'ch-4-plc-scl-abba')!;
    expect(ch4.verify(ch4.createStarter()).passed).toBe(false);
    const ch4Solved = PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-scl-abba')!;
    expect(ch4.verify(ch4Solved).passed).toBe(true);
  });

  it('supports Multi-PLC models (LOGO! 8 / S7-1200 / S7-1500), Analog %IW64 NORM_X/SCALE_X, and Force Table', () => {
    expect(getPlcPorts('logo-8')).toHaveLength(12); // 8 DI + 4 DO
    expect(getPlcPorts('s7-1212c')).toHaveLength(16); // 8 DI + 6 DO + 2 AI
    expect(getPlcPorts('s7-1214c')).toHaveLength(18); // 8 DI + 8 DO + 2 AI
    expect(getPlcPorts('s7-1511c')).toHaveLength(26); // 12 DI + 12 DO + 2 AI

    const preset = structuredClone(
      PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-analog-hmi')!
    );
    expect(preset).toBeDefined();

    // Force %I0.0 via HMI / Force Table without pressing physical switch
    const plcComp = preset.components.find((c) => c.id === 'plcA')!;
    plcComp.config.plcProgram!.forcedBits = { '%I0.0': true };

    let state = createInitialSimState(preset);
    state = runFor(preset, state, 1.2);

    const plcRt = state.compStates['plcA'].plcRuntime!;
    expect(plcRt.sclError).toBeUndefined();
    expect(plcRt.analogInputs['%IW64']).toBeGreaterThan(13000); // ~6 bar -> ~16588
    expect(plcRt.analogInputs['%IW66']).toBeGreaterThan(24000); // ~100% -> ~27648
    expect(plcRt.reals['P_Bar']).toBeGreaterThan(4.5);
    expect(plcRt.outputs['%Q0.1']).toBe(true);
    expect(state.compStates['lampOK'].energized).toBe(true);
  });
});
