import type { Circuit, CircuitComponent, Connection } from './types';

export interface CascadeStep {
  cylinder: string; // 'A', 'B', 'C', ...
  dir: '+' | '-';
  raw: string; // 'A+'
  endLimit: string; // 'a1' or 'a0'
}

export interface CascadeGroup {
  index: number; // 1-based
  steps: CascadeStep[];
  entryEquation: string;
  stepEquations: string[];
}

export interface CascadeAnalysis {
  valid: boolean;
  error?: string;
  cylinders: string[];
  steps: CascadeStep[];
  groups: CascadeGroup[];
}

/**
 * Parse a sequence string like "A+ B+ B- A-" or "A+, B+, A-, B-" into structured steps
 * and partition into minimum conflict-free Cascade groups.
 */
export function analyzeCascadeSequence(input: string): CascadeAnalysis {
  const tokens = input
    .toUpperCase()
    .replace(/[,;→>-]+(?=\s|$)/g, (m) => m)
    .match(/[A-Z][+-]/g);

  if (!tokens || tokens.length < 2) {
    return {
      valid: false,
      error: 'Enter at least 2 actions like "A+ B+ B- A-" or "A+ B+ A- B-".',
      cylinders: [],
      steps: [],
      groups: [],
    };
  }

  const steps: CascadeStep[] = tokens.map((tok) => {
    const cyl = tok[0];
    const dir = tok[1] as '+' | '-';
    return {
      cylinder: cyl,
      dir,
      raw: tok,
      endLimit: `${cyl.toLowerCase()}${dir === '+' ? '1' : '0'}`,
    };
  });

  const cylOrder: string[] = [];
  const netBalance: Record<string, number> = {};
  for (const st of steps) {
    if (!cylOrder.includes(st.cylinder)) cylOrder.push(st.cylinder);
    netBalance[st.cylinder] = (netBalance[st.cylinder] ?? 0) + (st.dir === '+' ? 1 : -1);
  }

  if (cylOrder.length > 4) {
    return {
      valid: false,
      error: 'Supports up to 4 cylinders (A, B, C, D) for clean schematic layout.',
      cylinders: cylOrder,
      steps,
      groups: [],
    };
  }

  for (const cyl of cylOrder) {
    if (netBalance[cyl] !== 0) {
      return {
        valid: false,
        error: `Cylinder ${cyl} is not balanced (needs equal + and − strokes to form a closed cycle).`,
        cylinders: cylOrder,
        steps,
        groups: [],
      };
    }
  }

  // Standard Festo Cascade grouping: split whenever a cylinder repeats in the current group
  const rawGroups: CascadeStep[][] = [];
  let current: CascadeStep[] = [];
  const seenInGroup = new Set<string>();

  for (const st of steps) {
    if (seenInGroup.has(st.cylinder)) {
      rawGroups.push(current);
      current = [st];
      seenInGroup.clear();
      seenInGroup.add(st.cylinder);
    } else {
      current.push(st);
      seenInGroup.add(st.cylinder);
    }
  }
  if (current.length > 0) rawGroups.push(current);

  if (rawGroups.length < 2) {
    return {
      valid: false,
      error: 'Sequence must contain at least 2 groups (e.g., A+ A-).',
      cylinders: cylOrder,
      steps,
      groups: [],
    };
  }

  if (rawGroups.length > 4) {
    return {
      valid: false,
      error: `Detected ${rawGroups.length} groups; generator supports up to 4 Cascade groups.`,
      cylinders: cylOrder,
      steps,
      groups: [],
    };
  }

  const groups: CascadeGroup[] = rawGroups.map((gSteps, idx) => {
    const gNum = idx + 1;
    const prevGroup = rawGroups[(idx - 1 + rawGroups.length) % rawGroups.length];
    const prevLast = prevGroup[prevGroup.length - 1];
    const entryEquation =
      gNum === 1
        ? `Line ${rawGroups.length} · Start · ${prevLast.endLimit} → Set Group 1`
        : `Line ${gNum - 1} · ${prevLast.endLimit} → Set Group ${gNum}`;

    const stepEquations = gSteps.map((st, sIdx) => {
      if (sIdx === 0) {
        return `${st.raw} ← Line ${gNum} (direct)`;
      }
      const prevStep = gSteps[sIdx - 1];
      return `${st.raw} ← Line ${gNum} · ${prevStep.endLimit}`;
    });

    return {
      index: gNum,
      steps: gSteps,
      entryEquation,
      stepEquations,
    };
  });

  return {
    valid: true,
    cylinders: cylOrder,
    steps,
    groups,
  };
}

/**
 * Build a complete, conflict-free, cleanly laid-out ISO 1219-1 Pneumatic Cascade Circuit
 * for any valid sequence with 2..4 groups and 1..4 cylinders.
 */
export function generateCascadeCircuit(input: string): {
  circuit: Circuit | null;
  analysis: CascadeAnalysis;
} {
  const analysis = analyzeCascadeSequence(input);
  if (!analysis.valid) return { circuit: null, analysis };

  const components: CircuitComponent[] = [];
  const connections: Connection[] = [];
  let connIdx = 1;
  const connect = (
    fromComp: string,
    fromPort: string,
    toComp: string,
    toPort: string,
    midOffset?: number
  ) => {
    connections.push({
      id: `cg-c${connIdx++}`,
      fromComp,
      fromPort,
      toComp,
      toPort,
      ...(midOffset !== undefined ? { midOffset } : {}),
    });
  };

  const numCyl = analysis.cylinders.length;
  const numGroups = analysis.groups.length;
  const colSpacing = 220;
  const startX = 160;

  // 1. Cylinders & 5/2 Power Valves (top two rows)
  const powerValveId: Record<string, string> = {};
  analysis.cylinders.forEach((cyl, idx) => {
    const cx = startX + idx * colSpacing;
    const cylId = `cyl-${cyl}`;
    const vId = `v52-${cyl}`;
    const srcId = `src-${cyl}`;
    powerValveId[cyl] = vId;

    components.push({
      id: cylId,
      type: 'cylinder-da',
      label: `Cyl ${cyl}`,
      x: cx,
      y: 70,
      config: {
        strokeLabel: cyl,
        limitStart: `${cyl.toLowerCase()}0`,
        limitEnd: `${cyl.toLowerCase()}1`,
      },
    });

    components.push({
      id: vId,
      type: 'valve-52',
      label: `5/2 ${cyl}`,
      x: cx,
      y: 180,
      config: {
        actuation52: 'double-pilot',
      },
    });

    components.push({
      id: srcId,
      type: 'air-source',
      label: '6 bar',
      x: cx,
      y: 250,
      config: { supplyBar: 6 },
    });

    connect(vId, '4', cylId, 'A');
    connect(vId, '2', cylId, 'B');
    connect(srcId, '1', vId, '1');
  });

  // 2. Cascade Group Manifold Buses (Tees for Line 1 .. Line N)
  const busY0 = 400;
  const busGap = 40;
  const busTeeId: Record<number, string> = {};
  for (let g = 1; g <= numGroups; g++) {
    const tId = `bus-L${g}`;
    busTeeId[g] = tId;
    components.push({
      id: tId,
      type: 'pneumatic-tee',
      label: `L${g}`,
      x: 100,
      y: busY0 + (g - 1) * busGap,
      config: {},
    });
    components.push({
      id: `note-L${g}`,
      type: 'text-note',
      label: `Line ${g}`,
      x: 42,
      y: busY0 + (g - 1) * busGap,
      config: { noteText: `Line ${g}`, fontSize: 11 },
    });
  }

  // 3. Cascade Reversing Valves M1 .. M(N-1)
  // M(N-1):1 = 6 bar, M(N-1):2 = Line N, M(N-1):4 -> M(N-2):1, ..., M1:4 = Line 1, M1:2 = Line 2
  const memY = busY0 + numGroups * busGap + 60;
  const memValves: string[] = [];
  for (let k = 1; k <= numGroups - 1; k++) {
    const mId = `mem-M${k}`;
    memValves.push(mId);
    components.push({
      id: mId,
      type: 'valve-52',
      label: `M${k}`,
      x: 180 + (k - 1) * 180,
      y: memY,
      config: { actuation52: 'double-pilot' },
    });
  }

  const memSrcId = 'src-cascade';
  components.push({
    id: memSrcId,
    type: 'air-source',
    label: '6 bar',
    x: 180 + (numGroups - 2) * 180,
    y: memY + 70,
    config: { supplyBar: 6 },
  });

  // Wire Cascade manifold supply chain
  const topMem = memValves[numGroups - 2];
  connect(memSrcId, '1', topMem, '1');
  connect(topMem, '2', busTeeId[numGroups], 'p');

  for (let k = numGroups - 1; k >= 2; k--) {
    const upper = memValves[k - 1];
    const lower = memValves[k - 2];
    connect(upper, '4', lower, '1');
    connect(lower, '2', busTeeId[k], 'p');
  }
  connect(memValves[0], '4', busTeeId[1], 'p');
  if (numGroups === 2) {
    // Already connected topMem ('M1') port 2 -> Line 2 above
  }

  // 4. Action Signal Wiring (for each group & step, wire pilot of 5/2 valve)
  // If multiple actions target the same pilot port (repeated strokes in one cycle), OR them with shuttle-or!
  const pilotSources: Record<string, Array<{ comp: string; port: string }>> = {};
  const addPilotSource = (
    vId: string,
    pilotPort: '14' | '12',
    srcComp: string,
    srcPort: string
  ) => {
    const key = `${vId}:${pilotPort}`;
    if (!pilotSources[key]) pilotSources[key] = [];
    pilotSources[key].push({ comp: srcComp, port: srcPort });
  };

  let limitX = 220;
  const limitY = 310;
  let limCount = 1;

  analysis.groups.forEach((group) => {
    const lineTee = busTeeId[group.index];
    group.steps.forEach((step, sIdx) => {
      const vId = powerValveId[step.cylinder];
      const pilotPort: '14' | '12' = step.dir === '+' ? '14' : '12';
      if (sIdx === 0) {
        // First action of group: directly from Group Line
        addPilotSource(vId, pilotPort, lineTee, 'p');
      } else {
        // Subsequent action: Group Line -> Roller Limit Switch of previous step -> pilot
        const prevStep = group.steps[sIdx - 1];
        const swId = `lim-step-${limCount++}`;
        components.push({
          id: swId,
          type: 'valve-32',
          label: prevStep.endLimit,
          x: limitX,
          y: limitY,
          config: {
            actuation32: 'roller',
            rollerTarget: prevStep.endLimit,
          },
        });
        limitX += 130;
        connect(lineTee, 'p', swId, '1');
        addPilotSource(vId, pilotPort, swId, '2');
      }
    });
  });

  // Connect pilot sources (insert shuttle-or if a cylinder moves more than once in the same direction)
  let orIdx = 1;
  for (const [targetKey, srcs] of Object.entries(pilotSources)) {
    const [vId, pilotPort] = targetKey.split(':');
    if (srcs.length === 1) {
      connect(srcs[0].comp, srcs[0].port, vId, pilotPort);
    } else {
      let cur = srcs[0];
      for (let i = 1; i < srcs.length; i++) {
        const orId = `or-${orIdx++}`;
        const vComp = components.find((c) => c.id === vId)!;
        components.push({
          id: orId,
          type: 'shuttle-or',
          label: 'OR',
          x: vComp.x + (pilotPort === '14' ? -70 : 70),
          y: 245,
          config: {},
        });
        connect(cur.comp, cur.port, orId, '1a');
        connect(srcs[i].comp, srcs[i].port, orId, '1b');
        cur = { comp: orId, port: '2' };
      }
      connect(cur.comp, cur.port, vId, pilotPort);
    }
  }

  // 5. Group-Switching Limit Valves + Start Pushbutton (bottom row)
  const swRowY = memY + 115;
  const lastGroup = analysis.groups[numGroups - 1];
  const lastStepOfCycle = lastGroup.steps[lastGroup.steps.length - 1];

  // GN -> G1: Line N -> Start PB -> lastLimit(GN) -> all M1..M(N-1) port 14
  const startPbId = 'pb-start';
  const resetLimId = 'lim-gN-to-g1';
  components.push({
    id: startPbId,
    type: 'valve-32',
    label: 'Start',
    x: 100,
    y: swRowY,
    config: { actuation32: 'pushbutton', detent: false },
  });
  components.push({
    id: resetLimId,
    type: 'valve-32',
    label: lastStepOfCycle.endLimit,
    x: 230,
    y: swRowY,
    config: { actuation32: 'roller', rollerTarget: lastStepOfCycle.endLimit },
  });
  connect(busTeeId[numGroups], 'p', startPbId, '1');
  connect(startPbId, '2', resetLimId, '1');

  if (memValves.length === 1) {
    connect(resetLimId, '2', memValves[0], '14');
  } else {
    const setTeeId = 'tee-set-g1';
    components.push({
      id: setTeeId,
      type: 'pneumatic-tee',
      label: 'Set G1',
      x: 310,
      y: swRowY - 30,
      config: {},
    });
    connect(resetLimId, '2', setTeeId, 'p');
    for (const mId of memValves) {
      connect(setTeeId, 'p', mId, '14');
    }
  }

  // Gk -> G(k+1) for k = 1 .. N-1: Line k -> lastLimit(Gk) -> Mk:12
  for (let k = 1; k <= numGroups - 1; k++) {
    const g = analysis.groups[k - 1];
    const lastStep = g.steps[g.steps.length - 1];
    const swId = `lim-g${k}-to-g${k + 1}`;
    components.push({
      id: swId,
      type: 'valve-32',
      label: lastStep.endLimit,
      x: 380 + (k - 1) * 140,
      y: swRowY,
      config: { actuation32: 'roller', rollerTarget: lastStep.endLimit },
    });
    connect(busTeeId[k], 'p', swId, '1');
    connect(swId, '2', memValves[k - 1], '12');
  }

  const seqLabel = analysis.steps.map((s) => s.raw).join(' ');
  const circuit: Circuit = {
    id: `cascade-${Date.now().toString(36)}`,
    name: `Cascade: ${seqLabel} (${numGroups} Groups)`,
    description: `Auto-generated ${numGroups}-group Cascade circuit for ${seqLabel} (${numCyl} cylinders).`,
    components,
    connections,
  };

  return { circuit, analysis };
}
