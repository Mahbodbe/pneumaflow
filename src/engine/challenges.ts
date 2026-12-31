import { runCircuitErc } from './erc';
import { PRESET_CIRCUITS } from './presets';
import { createInitialSimState, setManualButton, stepSimulation } from './solver';
import type { Circuit } from './types';

export interface ChallengeCheck {
  label: string;
  ok: boolean;
}

export interface ChallengeResult {
  passed: boolean;
  summary: string;
  checks: ChallengeCheck[];
}

export interface LabChallenge {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  category: 'Pneumatics' | 'Troubleshooting' | 'PLC LAD' | 'PLC SCL';
  brief: string;
  hint: string;
  createStarter: () => Circuit;
  verify: (circuit: Circuit) => ChallengeResult;
}

function simRun(
  circuit: Circuit,
  state: ReturnType<typeof createInitialSimState>,
  seconds: number,
  dt = 0.02
) {
  let s = state;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    s = stepSimulation(circuit, s, dt);
  }
  return s;
}

export const LAB_CHALLENGES: LabChallenge[] = [
  {
    id: 'ch-1-fault-finding',
    title: '1. Troubleshoot the Stuck Cylinder',
    difficulty: 'Beginner',
    category: 'Troubleshooting',
    brief:
      'Cylinder A refuses to move even when S1 (Extend) is pressed! Inspect the components and pipes, find the injected faults, clear them, and verify that A extends and retracts cleanly.',
    hint: 'Check the 5/2 valve in the Inspector (Fault Injection section) and look for any dashed-red leaking pipe connected to Cylinder A.',
    createStarter: () => {
      const base = structuredClone(
        PRESET_CIRCUITS.find((p) => p.id === 'indirect-meter-out')!
      );
      base.id = 'lab-ch-1';
      base.name = 'Lab 1: Troubleshoot Stuck Cylinder';
      const v52 = base.components.find((c) => c.type === 'valve-52');
      if (v52) v52.fault = 'stuck';
      const pipeToA = base.connections.find((cn) => cn.toPort === 'A');
      if (pipeToA) pipeToA.faultLeak = true;
      return base;
    },
    verify: (circuit) => {
      const cyl = circuit.components.find((c) => c.type === 'cylinder-da');
      const v32s = circuit.components.filter((c) => c.type === 'valve-32');
      const faultsLeft =
        circuit.components.filter((c) => c.fault && c.fault !== 'none').length +
        circuit.connections.filter((cn) => cn.faultLeak).length;

      let extended = false;
      let retracted = false;
      let hadConflict = false;
      if (cyl && v32s.length >= 2) {
        let st = createInitialSimState(circuit);
        st = setManualButton(st, v32s[0].id, true);
        st = simRun(circuit, st, 1.0);
        extended = (st.compStates[cyl.id]?.position ?? 0) > 0.85;
        if (st.conflicts.length > 0) hadConflict = true;
        st = setManualButton(st, v32s[0].id, false);
        st = setManualButton(st, v32s[1].id, true);
        st = simRun(circuit, st, 1.0);
        retracted = (st.compStates[cyl.id]?.position ?? 1) < 0.15;
        if (st.conflicts.length > 0) hadConflict = true;
      }

      const checks: ChallengeCheck[] = [
        { label: 'All injected faults cleared', ok: faultsLeft === 0 },
        { label: 'Cylinder A extends (> 85%) on S1', ok: extended },
        { label: 'Cylinder A retracts (< 15%) on S2', ok: retracted },
        { label: 'Zero signal conflicts', ok: !hadConflict },
      ];
      const passed = checks.every((c) => c.ok);
      return {
        passed,
        summary: passed
          ? 'Excellent diagnostics! All faults cleared and cylinder operates smoothly.'
          : 'Some checks failed — inspect the valve and pipes for remaining faults.',
        checks,
      };
    },
  },
  {
    id: 'ch-2-two-hand-and',
    title: '2. Wire a Two-Hand Safety Press (AND)',
    difficulty: 'Beginner',
    category: 'Pneumatics',
    brief:
      'Connect the Two-Pressure Valve (AND) between pushbuttons S1, S2 and the cylinder so that pressing S1 alone or S2 alone does NOT extend the cylinder, while pressing BOTH S1 & S2 extends it.',
    hint: 'Connect S1 port 2 → AND left port (1), S2 port 2 → AND right port (1), and AND output (2) → Cylinder port A.',
    createStarter: () => {
      const base = structuredClone(
        PRESET_CIRCUITS.find((p) => p.id === 'two-hand-and')!
      );
      base.id = 'lab-ch-2';
      base.name = 'Lab 2: Two-Hand Safety Press';
      // Remove connections attached to the AND gate so the learner wires it properly
      const andComp = base.components.find((c) => c.type === 'twin-and');
      if (andComp) {
        base.connections = base.connections.filter(
          (cn) => cn.fromComp !== andComp.id && cn.toComp !== andComp.id
        );
      }
      return base;
    },
    verify: (circuit) => {
      const cyl = circuit.components.find((c) => c.type === 'cylinder-da');
      const v32s = circuit.components.filter((c) => c.type === 'valve-32');
      let safeS1Only = false;
      let safeS2Only = false;
      let extendsBoth = false;

      if (cyl && v32s.length >= 2) {
        // Test S1 only
        let st1 = createInitialSimState(circuit);
        st1 = setManualButton(st1, v32s[0].id, true);
        st1 = simRun(circuit, st1, 0.8);
        safeS1Only = (st1.compStates[cyl.id]?.position ?? 0) < 0.1;

        // Test S2 only
        let st2 = createInitialSimState(circuit);
        st2 = setManualButton(st2, v32s[1].id, true);
        st2 = simRun(circuit, st2, 0.8);
        safeS2Only = (st2.compStates[cyl.id]?.position ?? 0) < 0.1;

        // Test S1 + S2 together
        let st3 = createInitialSimState(circuit);
        st3 = setManualButton(st3, v32s[0].id, true);
        st3 = setManualButton(st3, v32s[1].id, true);
        st3 = simRun(circuit, st3, 1.0);
        extendsBoth = (st3.compStates[cyl.id]?.position ?? 0) > 0.85;
      }

      const checks: ChallengeCheck[] = [
        { label: 'S1 alone stays retracted (< 10%)', ok: safeS1Only },
        { label: 'S2 alone stays retracted (< 10%)', ok: safeS2Only },
        { label: 'S1 + S2 together extends (> 85%)', ok: extendsBoth },
      ];
      const passed = checks.every((c) => c.ok);
      return {
        passed,
        summary: passed
          ? 'Two-Hand Safety verified! Both hands required to actuate.'
          : 'Safety check failed — make sure both S1 and S2 route through the AND gate.',
        checks,
      };
    },
  },
  {
    id: 'ch-3-plc-lad-fix',
    title: '3. Fix S7-1200 LAD Dwell Cycle',
    difficulty: 'Intermediate',
    category: 'PLC LAD',
    brief:
      'Open "TIA PLC" on CPU 1214C. Network 3 (RESET Y1 after TON T1) was deleted, causing a signal conflict when Y2 turns ON! Add the missing RESET Y1 network so Cylinder A extends, dwells, and retracts cleanly.',
    hint: 'Click "TIA PLC" → "+ Add Network" → Contact NO "T1.Q" → Coil "RESET" on "Y1" (or move it right after TON T1).',
    createStarter: () => {
      const base = structuredClone(
        PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-lad-dwell')!
      );
      base.id = 'lab-ch-3';
      base.name = 'Lab 3: Fix S7-1200 LAD Dwell';
      const plc = base.components.find((c) => c.type === 'plc-s7-1200');
      if (plc?.config.plcProgram) {
        plc.config.plcProgram.networks = plc.config.plcProgram.networks.filter(
          (nw) => nw.id !== 'nw3'
        );
      }
      return base;
    },
    verify: (circuit) => {
      const cyl = circuit.components.find((c) => c.type === 'cylinder-da');
      const sw = circuit.components.find((c) => c.type === 'elec-switch');
      let extended = false;
      let retracted = false;
      let hadConflict = false;

      if (cyl && sw) {
        let st = createInitialSimState(circuit);
        st = setManualButton(st, sw.id, true);
        for (let i = 0; i < 200; i++) {
          st = stepSimulation(circuit, st, 0.02);
          const pos = st.compStates[cyl.id]?.position ?? 0;
          if (pos > 0.9) extended = true;
          if (extended && pos < 0.1) retracted = true;
          if (st.conflicts.length > 0) hadConflict = true;
        }
      }

      const ercErrors = runCircuitErc(circuit).filter((e) => e.severity === 'error');
      const checks: ChallengeCheck[] = [
        { label: 'Zero ERC errors', ok: ercErrors.length === 0 },
        { label: 'Cylinder A extends (> 90%)', ok: extended },
        { label: 'Cylinder A retracts after dwell (< 10%)', ok: retracted },
        { label: 'Zero valve signal conflicts', ok: !hadConflict },
      ];
      const passed = checks.every((c) => c.ok);
      return {
        passed,
        summary: passed
          ? 'S7-1200 LAD cycle verified! Clean A+ Dwell A- with zero conflicts.'
          : 'Check your TIA PLC Ladder networks — Y1 must be RESET before or when Y2 is SET.',
        checks,
      };
    },
  },
  {
    id: 'ch-4-plc-scl-abba',
    title: '4. Complete S7-1200 SCL for A+ B+ B- A-',
    difficulty: 'Advanced',
    category: 'PLC SCL',
    brief:
      'Open "TIA PLC" → SCL tab. Steps S1 (A+) and S2 (B+) are already written, but S3 (B-) and S4 (A-) are incomplete. Finish the SCL state machine so cylinders execute A+ → B+ → B- → A- conflict-free!',
    hint: 'Add ELSIF "S2" AND "b1" THEN "S2" := FALSE; "S3" := TRUE; and ELSIF "S3" AND "b0" THEN "S3" := FALSE; "S4" := TRUE; and ELSIF "S4" AND "a0" THEN "S4" := FALSE; plus "Y4" := "S3"; "Y2" := "S4";',
    createStarter: () => {
      const base = structuredClone(
        PRESET_CIRCUITS.find((p) => p.id === 'plc-s7-scl-abba')!
      );
      base.id = 'lab-ch-4';
      base.name = 'Lab 4: S7-1200 SCL A+ B+ B- A-';
      const plc = base.components.find((c) => c.type === 'plc-s7-1200');
      if (plc?.config.plcProgram) {
        plc.config.plcProgram.sclCode = `// Complete the A+ B+ B- A- state machine in SCL!
IF NOT "S1" AND NOT "S2" AND NOT "S3" AND NOT "S4" THEN
  IF "Start" AND "a0" AND "b0" THEN
    "S1" := TRUE;
  END_IF;
ELSIF "S1" AND "a1" THEN
  "S1" := FALSE;
  "S2" := TRUE;
// TODO: Transition S2 -> S3 on "b1", S3 -> S4 on "b0", and reset S4 on "a0"
END_IF;

"Y1" := "S1";
"Y3" := "S2";
// TODO: Drive "Y4" (B-) from "S3" and "Y2" (A-) from "S4"
"Y4" := FALSE;
"Y2" := FALSE;`;
      }
      return base;
    },
    verify: (circuit) => {
      const cylA = circuit.components.find((c) => c.id === 'cylA');
      const cylB = circuit.components.find((c) => c.id === 'cylB');
      const sw = circuit.components.find((c) => c.type === 'elec-switch');
      const plc = circuit.components.find((c) => c.type === 'plc-s7-1200');

      let aOut = false;
      let bOut = false;
      let bIn = false;
      let aIn = false;
      let hadConflict = false;
      let sclErr: string | undefined;

      if (cylA && cylB && sw) {
        let st = createInitialSimState(circuit);
        st = setManualButton(st, sw.id, true);
        for (let i = 0; i < 260; i++) {
          st = stepSimulation(circuit, st, 0.02);
          const a = st.compStates[cylA.id]?.position ?? 0;
          const b = st.compStates[cylB.id]?.position ?? 0;
          if (!aOut && a > 0.9) aOut = true;
          if (aOut && !bOut && b > 0.9) bOut = true;
          if (bOut && !bIn && b < 0.1) bIn = true;
          if (bIn && !aIn && a < 0.1) aIn = true;
          if (st.conflicts.length > 0) hadConflict = true;
          if (plc && st.compStates[plc.id]?.plcRuntime?.sclError) {
            sclErr = st.compStates[plc.id].plcRuntime?.sclError;
          }
        }
      }

      const checks: ChallengeCheck[] = [
        { label: 'No SCL syntax errors', ok: !sclErr },
        { label: 'Step 1 & 2: A+ then B+', ok: aOut && bOut },
        { label: 'Step 3: B- after B+', ok: bIn },
        { label: 'Step 4: A- after B-', ok: aIn },
        { label: 'Zero signal conflicts', ok: !hadConflict },
      ];
      const passed = checks.every((c) => c.ok);
      return {
        passed,
        summary: passed
          ? 'Awesome SCL engineering! Full A+ B+ B- A- sequence verified.'
          : sclErr
            ? `SCL syntax error: ${sclErr}`
            : 'Sequence incomplete — check transitions S2→S3 (b1), S3→S4 (b0), S4→Idle (a0).',
        checks,
      };
    },
  },
  {
    id: 'ch-5-cascade-conflict',
    title: '5. Build Conflict-Free A+ B+ B- A- (Pneumatic)',
    difficulty: 'Advanced',
    category: 'Pneumatics',
    brief:
      'Design a pure pneumatic circuit (manual or using the Cascade Generator!) that executes the full A+ → B+ → B- → A- sequence with zero signal conflicts when the Start pushbutton is pressed.',
    hint: 'You can build a 2-Group Cascade (Group 1: A+ B+, Group 2: B- A-) or click "Cascade" in the toolbar and type "A+ B+ B- A-".',
    createStarter: () => ({
      id: 'lab-ch-5',
      name: 'Lab 5: Pneumatic A+ B+ B- A-',
      description: 'Build a conflict-free A+ B+ B- A- pneumatic circuit.',
      components: [
        { id: 'cylA', type: 'cylinder-da', label: 'Cyl A', x: 200, y: 120, config: { strokeLabel: 'A', limitStart: 'a0', limitEnd: 'a1' } },
        { id: 'cylB', type: 'cylinder-da', label: 'Cyl B', x: 460, y: 120, config: { strokeLabel: 'B', limitStart: 'b0', limitEnd: 'b1' } },
      ],
      connections: [],
    }),
    verify: (circuit) => {
      const cyls = circuit.components.filter((c) => c.type === 'cylinder-da');
      const cylA = cyls.find((c) => c.config.strokeLabel === 'A') ?? cyls[0];
      const cylB = cyls.find((c) => c.config.strokeLabel === 'B') ?? cyls[1];
      const startBtn =
        circuit.components.find(
          (c) =>
            (c.type === 'valve-32' && /start|run|s1/i.test(c.label)) ||
            (c.type === 'elec-switch' && /start|run|s1/i.test(c.label))
        ) ??
        circuit.components.find(
          (c) => c.type === 'valve-32' || c.type === 'elec-switch'
        );

      let aOut = false;
      let bOut = false;
      let bIn = false;
      let aIn = false;
      let hadConflict = false;

      if (cylA && cylB) {
        let st = createInitialSimState(circuit);
        if (startBtn) st = setManualButton(st, startBtn.id, true);
        for (let i = 0; i < 320; i++) {
          if (i === 18 && startBtn) st = setManualButton(st, startBtn.id, false);
          st = stepSimulation(circuit, st, 0.02);
          const a = st.compStates[cylA.id]?.position ?? 0;
          const b = st.compStates[cylB.id]?.position ?? 0;
          if (!aOut && a > 0.9) aOut = true;
          if (aOut && !bOut && b > 0.9) bOut = true;
          if (bOut && !bIn && b < 0.1) bIn = true;
          if (bIn && !aIn && a < 0.1) aIn = true;
          if (st.conflicts.length > 0) hadConflict = true;
        }
      }

      const checks: ChallengeCheck[] = [
        { label: 'Two cylinders (A & B) present', ok: Boolean(cylA && cylB) },
        { label: 'A+ then B+ executed', ok: aOut && bOut },
        { label: 'B- then A- executed', ok: bIn && aIn },
        { label: 'Zero signal conflicts', ok: !hadConflict },
      ];
      const passed = checks.every((c) => c.ok);
      return {
        passed,
        summary: passed
          ? 'Conflict-free A+ B+ B- A- sequence verified!'
          : 'Sequence did not complete cleanly — ensure your Start button triggers A+ → B+ → B- → A- without conflicts.',
        checks,
      };
    },
  },
];
