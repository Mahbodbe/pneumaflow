import {
  getComponentPorts,
  isElectricComponent,
  isElectricPort,
  isGrafcetComponent,
  portKey,
} from './components';
import {
  createDefaultPlcProgram,
  createInitialPlcRuntime,
  executePlcScan,
  getPlcModelSpec,
} from './plcEngine';
import type {
  Circuit,
  CircuitComponent,
  ComponentRuntimeState,
  CylinderLimitSwitch,
  SimState,
} from './types';
import { isDirectionalValve, resolveValveConfig } from './valveConfig';

const PILOT_THRESHOLD_BAR = 2.0;
const MAX_HISTORY_SAMPLES = 260;

/**
 * Evaluate a GRAFCET transition condition such as "a1", "Start & a0", "!b0 | K1", or "t>1.5".
 */
export function evalGrafcetCondition(
  expr: string | undefined,
  vars: Record<string, boolean>,
  stepDwellSec: number
): boolean {
  const raw = (expr ?? '').trim();
  if (!raw || raw === '1' || raw.toLowerCase() === 'true') return true;
  if (raw === '0' || raw.toLowerCase() === 'false') return false;

  // Tokenize: (, ), !, &, |, time comparisons (t>1.5, t>=2), identifiers
  const tokens: string[] = [];
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(' || ch === ')' || ch === '!' || ch === '~') {
      tokens.push(ch === '~' ? '!' : ch);
      i++;
      continue;
    }
    if (ch === '&' || ch === '*') {
      if (raw[i + 1] === '&') i++;
      tokens.push('&');
      i++;
      continue;
    }
    if (ch === '|' || ch === '+') {
      if (raw[i + 1] === '|') i++;
      tokens.push('|');
      i++;
      continue;
    }
    // Check time expression like t>1.5 or t>=2s
    const rest = raw.slice(i);
    const tMatch = rest.match(/^t\s*(>=|>)\s*(\d+(?:\.\d+)?)\s*s?/i);
    if (tMatch) {
      tokens.push(`__TIME__${tMatch[1]}__${tMatch[2]}`);
      i += tMatch[0].length;
      continue;
    }
    const idMatch = rest.match(/^[A-Za-z0-9_]+/);
    if (idMatch) {
      const w = idMatch[0];
      if (w.toUpperCase() === 'AND') tokens.push('&');
      else if (w.toUpperCase() === 'OR') tokens.push('|');
      else if (w.toUpperCase() === 'NOT') tokens.push('!');
      else tokens.push(w);
      i += w.length;
      continue;
    }
    i++;
  }

  let pos = 0;
  const parseOr = (): boolean => {
    let left = parseAnd();
    while (tokens[pos] === '|') {
      pos++;
      const right = parseAnd();
      left = left || right;
    }
    return left;
  };
  const parseAnd = (): boolean => {
    let left = parseUnary();
    while (tokens[pos] === '&') {
      pos++;
      const right = parseUnary();
      left = left && right;
    }
    return left;
  };
  const parseUnary = (): boolean => {
    if (tokens[pos] === '!') {
      pos++;
      return !parseUnary();
    }
    if (tokens[pos] === '(') {
      pos++;
      const val = parseOr();
      if (tokens[pos] === ')') pos++;
      return val;
    }
    const tok = tokens[pos++];
    if (!tok) return false;
    if (tok.startsWith('__TIME__')) {
      const parts = tok.split('__');
      const op = parts[2];
      const thr = Number(parts[3]);
      return op === '>=' ? stepDwellSec >= thr : stepDwellSec > thr;
    }
    return Boolean(vars[tok]);
  };

  return parseOr();
}

export function resolveCylinderLimits(
  comp: Pick<CircuitComponent, 'config'>
): CylinderLimitSwitch[] {
  if (comp.config.limitSwitches && comp.config.limitSwitches.length > 0) {
    return comp.config.limitSwitches.filter((sw) => sw.label.trim().length > 0);
  }
  const list: CylinderLimitSwitch[] = [];
  if (comp.config.limitStart?.trim()) {
    list.push({ label: comp.config.limitStart.trim(), pos: 0 });
  }
  if (comp.config.limitEnd?.trim()) {
    list.push({ label: comp.config.limitEnd.trim(), pos: 100 });
  }
  return list;
}

export function createInitialSimState(circuit: Circuit): SimState {
  const portPressures: Record<string, number> = {};
  const compStates: Record<string, ComponentRuntimeState> = {};

  for (const comp of circuit.components) {
    const ports = getComponentPorts(comp);
    for (const port of ports) {
      if (port.kind !== 'electric') {
        portPressures[portKey(comp.id, port.id)] =
          comp.type === 'air-source' ? (comp.config.supplyBar ?? 6) : 0;
      }
    }
    compStates[comp.id] = {
      valvePos: 0,
      manualPressed: false,
      manualRightPressed: false,
      rollerActive: false,
      rollerRightActive: false,
      signalConflict: false,
      position:
        comp.type === 'cylinder-da'
          ? (comp.config.initialPosition ??
            (comp.config.cylinderKind === 'single-acting-ret' &&
            comp.config.springReturn !== false
              ? 1
              : 0))
          : 0,
      velocity: 0,
      chamberA: 0,
      chamberB: 0,
      timerProgress: 0,
      timerElapsed: 0,
      counterValue: 0,
      prevCountInput: false,
      energized:
        comp.type === 'grafcet-step' ? Boolean(comp.config.initialStep) : false,
      coilPowered: false,
      logicOut: false,
      flowLpm: 0,
      motorAngle: 0,
      motorRpm: 0,
      tankPressure: 0,
      voltage: 0,
      currentMa: 0,
    };
  }

  return {
    time: 0,
    portPressures,
    energizedPorts: {},
    compStates,
    activeLimits: {},
    activeRelays: {},
    activeSolenoids: {},
    conflicts: [],
    history: [],
  };
}

export function setManualButton(
  state: SimState,
  compId: string,
  pressed: boolean,
  side: 'left' | 'right' = 'left'
): SimState {
  const prev = state.compStates[compId];
  if (!prev) return state;
  return {
    ...state,
    compStates: {
      ...state.compStates,
      [compId]: {
        ...prev,
        ...(side === 'right'
          ? { manualRightPressed: pressed }
          : { manualPressed: pressed }),
      },
    },
  };
}

export function resetCounterState(state: SimState, compId: string): SimState {
  const prev = state.compStates[compId];
  if (!prev) return state;
  return {
    ...state,
    compStates: {
      ...state.compStates,
      [compId]: {
        ...prev,
        counterValue: 0,
        energized: false,
      },
    },
  };
}

export function stepSimulation(
  circuit: Circuit,
  prevState: SimState,
  dt: number
): SimState {
  const substeps = 8;
  const subDt = dt / substeps;

  // Clone mutable copies for stepping
  const pressures: Record<string, number> = { ...prevState.portPressures };
  const compStates: Record<string, ComponentRuntimeState> = {};
  for (const comp of circuit.components) {
    const existing = prevState.compStates[comp.id];
    compStates[comp.id] = existing
      ? { ...existing }
      : {
          valvePos: 0,
          manualPressed: false,
          manualRightPressed: false,
          rollerActive: false,
          rollerRightActive: false,
          signalConflict: false,
          position:
            comp.type === 'cylinder-da'
              ? (comp.config.initialPosition ??
                (comp.config.cylinderKind === 'single-acting-ret' &&
                comp.config.springReturn !== false
                  ? 1
                  : 0))
              : 0,
          velocity: 0,
          chamberA: 0,
          chamberB: 0,
          timerProgress: 0,
          timerElapsed: 0,
          counterValue: 0,
          prevCountInput: false,
          energized: false,
          coilPowered: false,
          logicOut: false,
          flowLpm: 0,
          motorAngle: 0,
          motorRpm: 0,
          tankPressure: 0,
        };
    for (const port of getComponentPorts(comp)) {
      if (port.kind !== 'electric') {
        const k = portKey(comp.id, port.id);
        if (pressures[k] === undefined) {
          pressures[k] = comp.type === 'air-source' ? (comp.config.supplyBar ?? 6) : 0;
        }
      }
    }
  }

  let activeLimits: Record<string, boolean> = {};
  let activeRelays: Record<string, boolean> = { ...(prevState.activeRelays ?? {}) };
  let activeSolenoids: Record<string, boolean> = {};
  let energizedPorts: Record<string, boolean> = {};
  let conflicts: string[] = [];

  const compById = new Map(circuit.components.map((c) => [c.id, c]));
  const hasElectric = circuit.components.some((c) => isElectricComponent(c.type));

  const runBfs = (adj: Map<string, string[]>, seeds: string[]): Set<string> => {
    const visited = new Set<string>(seeds);
    const queue = [...seeds];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const nexts = adj.get(cur);
      if (!nexts) continue;
      for (const n of nexts) {
        if (!visited.has(n)) {
          visited.add(n);
          queue.push(n);
        }
      }
    }
    return visited;
  };

  for (let s = 0; s < substeps; s++) {
    // 1. Evaluate cylinder limit switches (supports arbitrary FluidSIM distance-rule positions)
    activeLimits = {};
    for (const comp of circuit.components) {
      if (comp.type === 'cylinder-da') {
        const st = compStates[comp.id];
        const posPct = st.position * 100;
        for (const sw of resolveCylinderLimits(comp)) {
          activeLimits[sw.label] = Math.abs(posPct - sw.pos) <= 3.5;
        }
      }
    }

    // 1b. Solve 24V / 0V Electrical & Digital Logic Circuit (5 passes for chains & latching)
    if (hasElectric) {
      const subTime = prevState.time + (s + 1) * subDt;
      const baseSeeds24: string[] = [];
      const seeds0: string[] = [];
      for (const comp of circuit.components) {
        if (comp.type === 'elec-24v') baseSeeds24.push(portKey(comp.id, 'out'));
        else if (comp.type === 'elec-0v') seeds0.push(portKey(comp.id, 'in'));
        else if (comp.type === 'logic-clock') {
          const period = Math.max(0.2, comp.config.periodSeconds ?? 2.0);
          const high = (subTime % period) < period / 2;
          compStates[comp.id].logicOut = high;
          compStates[comp.id].energized = high;
        }
      }

      const TOTAL_PASSES = 5;
      for (let pass = 0; pass < TOTAL_PASSES; pass++) {
        const seeds24 = [...baseSeeds24];
        for (const comp of circuit.components) {
          if (
            (comp.type === 'logic-gate' ||
              comp.type === 'logic-rs' ||
              comp.type === 'logic-clock') &&
            compStates[comp.id].logicOut
          ) {
            seeds24.push(portKey(comp.id, 'Q'));
          } else if (comp.type === 'plc-s7-1200') {
            const plcRt = compStates[comp.id].plcRuntime;
            const modelSpec = getPlcModelSpec(comp.config.plcProgram?.model);
            if (plcRt) {
              for (const qAddr of modelSpec.outputs) {
                if (plcRt.outputs[qAddr]) {
                  seeds24.push(portKey(comp.id, qAddr.slice(1)));
                }
              }
            }
          }
        }

        const eAdj = new Map<string, string[]>();
        const addEEdge = (a: string, b: string) => {
          if (!eAdj.has(a)) eAdj.set(a, []);
          if (!eAdj.has(b)) eAdj.set(b, []);
          eAdj.get(a)!.push(b);
          eAdj.get(b)!.push(a);
        };

        // Electric & digital wires (exclude GRAFCET links and pneumatic pipes)
        for (const conn of circuit.connections) {
          const cf = compById.get(conn.fromComp);
          const ct = compById.get(conn.toComp);
          if (
            cf &&
            ct &&
            !isGrafcetComponent(cf.type) &&
            !isGrafcetComponent(ct.type) &&
            isElectricPort(cf, conn.fromPort) &&
            isElectricPort(ct, conn.toPort)
          ) {
            addEEdge(
              portKey(conn.fromComp, conn.fromPort),
              portKey(conn.toComp, conn.toPort)
            );
          }
        }

        // Closed switches, contacts, changeover SPDT
        for (const comp of circuit.components) {
          const st = compStates[comp.id];
          if (comp.type === 'elec-switch') {
            const isNC = comp.config.contactType === 'NC';
            const closed = isNC ? !st.manualPressed : st.manualPressed;
            st.energized = closed;
            if (closed) {
              addEEdge(portKey(comp.id, 'top'), portKey(comp.id, 'bot'));
            }
          } else if (comp.type === 'elec-estop') {
            const closed = !st.manualPressed;
            st.energized = closed;
            if (closed) {
              addEEdge(portKey(comp.id, 'top'), portKey(comp.id, 'bot'));
            }
          } else if (comp.type === 'elec-contact') {
            const tag = comp.config.linkTag?.trim() ?? '';
            const triggered = Boolean(tag && (activeRelays[tag] || activeLimits[tag]));
            const isNC = comp.config.contactType === 'NC';
            const closed = isNC ? !triggered : triggered;
            st.energized = closed;
            if (closed) {
              addEEdge(portKey(comp.id, 'top'), portKey(comp.id, 'bot'));
            }
          } else if (comp.type === 'elec-changeover') {
            const tag = comp.config.linkTag?.trim() ?? '';
            const triggered = Boolean(tag && (activeRelays[tag] || activeLimits[tag]));
            st.energized = triggered;
            if (triggered) {
              addEEdge(portKey(comp.id, 'COM'), portKey(comp.id, 'NO'));
            } else {
              addEEdge(portKey(comp.id, 'COM'), portKey(comp.id, 'NC'));
            }
          } else if (comp.type === 'elec-proximity') {
            if (st.energized) {
              addEEdge(portKey(comp.id, 'BN'), portKey(comp.id, 'BK'));
            }
          } else if (comp.type === 'elec-pressure-switch') {
            const p1 = pressures[portKey(comp.id, '1')] ?? 0;
            const thr = Math.max(0.5, comp.config.thresholdBar ?? 4.0);
            const triggered = st.coilPowered
              ? p1 >= Math.max(0.2, thr - 0.2)
              : p1 >= thr;
            st.coilPowered = triggered;
            const isNC = comp.config.contactType === 'NC';
            const closed = isNC ? !triggered : triggered;
            st.energized = closed;
            if (closed) {
              addEEdge(portKey(comp.id, 'top'), portKey(comp.id, 'bot'));
            }
          } else if (comp.type === 'elec-ammeter') {
            // Series low-impedance link
            addEEdge(portKey(comp.id, 'in'), portKey(comp.id, 'out'));
          }
        }

        const reach24 = runBfs(eAdj, seeds24);
        const reach0 = runBfs(eAdj, seeds0);

        const nextRelays: Record<string, boolean> = {};
        const nextSolenoids: Record<string, boolean> = {};
        const isLastPass = pass === TOTAL_PASSES - 1;

        for (const comp of circuit.components) {
          const openCoil = comp.fault === 'open-coil';
          if (comp.type === 'elec-relay' || comp.type === 'elec-solenoid') {
            const kA1 = portKey(comp.id, 'A1');
            const kA2 = portKey(comp.id, 'A2');
            const energized =
              !openCoil &&
              ((reach24.has(kA1) && reach0.has(kA2)) ||
                (reach24.has(kA2) && reach0.has(kA1)));
            compStates[comp.id].energized = energized;
            compStates[comp.id].coilPowered = energized;
            const tag = comp.config.coilTag?.trim() ?? '';
            if (energized && tag) {
              if (comp.type === 'elec-relay') nextRelays[tag] = true;
              else nextSolenoids[tag] = true;
            }
          } else if (comp.type === 'elec-proximity') {
            const kBN = portKey(comp.id, 'BN');
            const kBU = portKey(comp.id, 'BU');
            const powered = !openCoil && reach24.has(kBN) && reach0.has(kBU);
            const tag = comp.config.linkTag?.trim() ?? '';
            const sensed = Boolean(tag && (activeLimits[tag] || activeRelays[tag]));
            compStates[comp.id].coilPowered = powered;
            compStates[comp.id].energized = powered && sensed;
          } else if (comp.type === 'elec-timer') {
            const st = compStates[comp.id];
            const kA1 = portKey(comp.id, 'A1');
            const kA2 = portKey(comp.id, 'A2');
            const powered =
              !openCoil &&
              ((reach24.has(kA1) && reach0.has(kA2)) ||
                (reach24.has(kA2) && reach0.has(kA1)));
            st.coilPowered = powered;
            const mode = comp.config.timerMode ?? 'TON';
            const delay = Math.max(0.1, comp.config.delaySeconds ?? 2.0);

            if (isLastPass) {
              let elapsed = st.timerElapsed ?? 0;
              if (mode === 'TON') {
                if (powered) {
                  elapsed = Math.min(delay, elapsed + subDt);
                  st.energized = elapsed >= delay - 1e-6;
                } else {
                  elapsed = 0;
                  st.energized = false;
                }
              } else {
                if (powered) {
                  elapsed = delay;
                  st.energized = true;
                } else {
                  elapsed = Math.max(0, elapsed - subDt);
                  st.energized = elapsed > 1e-6;
                }
              }
              st.timerElapsed = elapsed;
              st.timerProgress = delay > 0 ? elapsed / delay : 0;
            } else if (mode === 'TOF' && powered) {
              st.energized = true;
            } else if (mode === 'TON' && !powered) {
              st.energized = false;
            }

            const tag = comp.config.coilTag?.trim() ?? '';
            if (st.energized && tag) {
              nextRelays[tag] = true;
            }
          } else if (comp.type === 'elec-counter') {
            const st = compStates[comp.id];
            const kA1 = portKey(comp.id, 'A1');
            const kR1 = portKey(comp.id, 'R1');
            const kA2 = portKey(comp.id, 'A2');
            const countPowered =
              (reach24.has(kA1) && reach0.has(kA2)) ||
              (reach24.has(kA2) && reach0.has(kA1));
            const resetPowered =
              (reach24.has(kR1) && reach0.has(kA2)) ||
              (reach24.has(kA2) && reach0.has(kR1));
            st.coilPowered = countPowered;
            const preset = Math.max(1, Math.round(comp.config.counterPreset ?? 3));

            if (isLastPass) {
              let count = st.counterValue ?? 0;
              if (resetPowered) {
                count = 0;
              } else if (countPowered && !st.prevCountInput) {
                count += 1;
              }
              st.prevCountInput = countPowered;
              st.counterValue = count;
              st.energized = count >= preset;
            }

            const tag = comp.config.coilTag?.trim() ?? '';
            if (st.energized && tag) {
              nextRelays[tag] = true;
            }
          } else if (comp.type === 'elec-lamp' || comp.type === 'elec-buzzer') {
            const kX1 = portKey(comp.id, 'X1');
            const kX2 = portKey(comp.id, 'X2');
            const lit =
              !openCoil &&
              ((reach24.has(kX1) && reach0.has(kX2)) ||
                (reach24.has(kX2) && reach0.has(kX1)));
            compStates[comp.id].energized = lit;
            compStates[comp.id].coilPowered = lit;
          } else if (comp.type === 'elec-voltmeter') {
            const kPos = portKey(comp.id, 'pos');
            const kNeg = portKey(comp.id, 'neg');
            const fwd = reach24.has(kPos) && reach0.has(kNeg);
            const rev = reach24.has(kNeg) && reach0.has(kPos);
            const v = fwd ? 24.0 : rev ? -24.0 : 0.0;
            compStates[comp.id].voltage = v;
            compStates[comp.id].energized = Math.abs(v) > 0.5;
          } else if (comp.type === 'elec-ammeter') {
            const kIn = portKey(comp.id, 'in');
            const branch = runBfs(eAdj, [kIn]);
            let totalMa = 0;
            for (const other of circuit.components) {
              const ost = compStates[other.id];
              if (!ost?.energized) continue;
              if (
                other.type === 'elec-relay' ||
                other.type === 'elec-solenoid' ||
                other.type === 'elec-timer' ||
                other.type === 'elec-counter'
              ) {
                if (
                  branch.has(portKey(other.id, 'A1')) ||
                  branch.has(portKey(other.id, 'A2'))
                ) {
                  totalMa += 120;
                }
              } else if (other.type === 'elec-lamp' || other.type === 'elec-buzzer') {
                if (
                  branch.has(portKey(other.id, 'X1')) ||
                  branch.has(portKey(other.id, 'X2'))
                ) {
                  totalMa += 40;
                }
              }
            }
            compStates[comp.id].currentMa = totalMa;
            compStates[comp.id].energized = totalMa > 0;
          } else if (comp.type === 'logic-gate') {
            const gate = comp.config.gateKind ?? 'AND';
            const in1 = reach24.has(portKey(comp.id, 'I1'));
            const in2 = reach24.has(portKey(comp.id, 'I2'));
            let out = false;
            if (gate === 'AND') out = in1 && in2;
            else if (gate === 'OR') out = in1 || in2;
            else if (gate === 'NOT') out = !in1;
            else if (gate === 'NAND') out = !(in1 && in2);
            else if (gate === 'NOR') out = !(in1 || in2);
            else if (gate === 'XOR') out = in1 !== in2;
            compStates[comp.id].logicOut = out;
            compStates[comp.id].energized = out;
          } else if (comp.type === 'logic-rs') {
            const setIn = reach24.has(portKey(comp.id, 'S'));
            const rstIn = reach24.has(portKey(comp.id, 'R'));
            let out = Boolean(compStates[comp.id].logicOut);
            if (rstIn) out = false;
            else if (setIn) out = true;
            compStates[comp.id].logicOut = out;
            compStates[comp.id].energized = out;
          } else if (comp.type === 'elec-analog-pressure') {
            const pBar = Math.max(0, Math.min(10, pressures[portKey(comp.id, '1')] ?? 0));
            compStates[comp.id].analogEng = pBar;
            compStates[comp.id].analogRaw = Math.round((pBar / 10) * 27648);
            compStates[comp.id].energized = pBar > 0.1;
          } else if (comp.type === 'elec-analog-position') {
            const tag = (comp.config.linkTag || 'A').trim().toLowerCase();
            const cyl = circuit.components.find(
              (c) =>
                c.type === 'cylinder-da' &&
                ((c.config.strokeLabel || c.label).trim().toLowerCase() === tag)
            );
            const pos01 = cyl ? Math.max(0, Math.min(1, compStates[cyl.id]?.position ?? 0)) : 0;
            compStates[comp.id].analogEng = pos01 * 100;
            compStates[comp.id].analogRaw = Math.round(pos01 * 27648);
            compStates[comp.id].energized = pos01 > 0.01;
          } else if (comp.type === 'plc-s7-1200' && isLastPass) {
            const prog = comp.config.plcProgram ?? createDefaultPlcProgram();
            const modelSpec = getPlcModelSpec(prog.model);
            const physIn: Record<string, boolean> = {};
            for (const iAddr of modelSpec.inputs) {
              const portId = iAddr.slice(1);
              physIn[iAddr] = reach24.has(portKey(comp.id, portId));
            }
            // Read analog sensors wired to AI0 (%IW64) and AI1 (%IW66)
            const physAnalogs: Record<string, number> = { '%IW64': 0, '%IW66': 0 };
            const analogPortPairs: Array<[string, string]> = [
              ['AI0', '%IW64'],
              ['AI1', '%IW66'],
            ];
            for (const [aiPort, iwAddr] of analogPortPairs) {
              if (!modelSpec.analogs.includes(iwAddr)) continue;
              const aiReach = runBfs(eAdj, [portKey(comp.id, aiPort)]);
              for (const other of circuit.components) {
                if (
                  (other.type === 'elec-analog-pressure' ||
                    other.type === 'elec-analog-position') &&
                  aiReach.has(portKey(other.id, 'AO'))
                ) {
                  physAnalogs[iwAddr] = compStates[other.id]?.analogRaw ?? 0;
                  break;
                }
              }
            }
            const nextRt = executePlcScan(
              prog,
              compStates[comp.id].plcRuntime ?? createInitialPlcRuntime(),
              physIn,
              subDt,
              physAnalogs
            );
            compStates[comp.id].plcRuntime = nextRt;
            compStates[comp.id].energized = true;
            for (const qAddr of modelSpec.outputs) {
              if (nextRt.outputs[qAddr]) {
                reach24.add(portKey(comp.id, qAddr.slice(1)));
              }
            }
          }
        }
        activeRelays = nextRelays;
        activeSolenoids = nextSolenoids;

        if (isLastPass) {
          energizedPorts = {};
          for (const k of reach24) {
            energizedPorts[k] = true;
          }
        }
      }
    } else {
      activeRelays = {};
      activeSolenoids = {};
      energizedPorts = {};
    }

    // 1c. Solve GRAFCET (IEC 60848) Steps, Transitions & Actions
    const hasGrafcet = circuit.components.some((c) => isGrafcetComponent(c.type));
    if (hasGrafcet) {
      // Advance dwell timers on active steps
      for (const comp of circuit.components) {
        if (comp.type === 'grafcet-step') {
          const st = compStates[comp.id];
          if (st.energized) {
            st.timerElapsed = (st.timerElapsed ?? 0) + subDt;
          } else {
            st.timerElapsed = 0;
          }
        }
      }

      // Build boolean variable lookup for transition conditions
      const gfVars: Record<string, boolean> = {
        ...activeLimits,
        ...activeRelays,
        ...activeSolenoids,
      };
      for (const comp of circuit.components) {
        const st = compStates[comp.id];
        if (comp.type === 'elec-switch' || comp.type === 'elec-estop') {
          const isPressed = Boolean(st.manualPressed);
          if (comp.label.trim()) gfVars[comp.label.trim()] = isPressed;
        } else if (comp.type === 'grafcet-step' && comp.label.trim()) {
          gfVars[comp.label.trim()] = Boolean(st.energized);
        }
      }

      // Evaluate transitions (find connected upstream/downstream steps)
      const toDeactivate = new Set<string>();
      const toActivate = new Set<string>();
      for (const tr of circuit.components) {
        if (tr.type !== 'grafcet-transition') continue;
        const upstreamIds: string[] = [];
        const downstreamIds: string[] = [];
        for (const cn of circuit.connections) {
          if (cn.toComp === tr.id && cn.toPort === 'in') {
            const up = compById.get(cn.fromComp);
            if (up?.type === 'grafcet-step') upstreamIds.push(up.id);
          } else if (cn.fromComp === tr.id && cn.fromPort === 'in') {
            const up = compById.get(cn.toComp);
            if (up?.type === 'grafcet-step') upstreamIds.push(up.id);
          }
          if (cn.fromComp === tr.id && cn.fromPort === 'out') {
            const dn = compById.get(cn.toComp);
            if (dn?.type === 'grafcet-step') downstreamIds.push(dn.id);
          } else if (cn.toComp === tr.id && cn.toPort === 'out') {
            const dn = compById.get(cn.fromComp);
            if (dn?.type === 'grafcet-step') downstreamIds.push(dn.id);
          }
        }
        if (upstreamIds.length === 0 || downstreamIds.length === 0) {
          compStates[tr.id].energized = false;
          continue;
        }
        const allUpActive = upstreamIds.every((id) => compStates[id]?.energized);
        const minDwell = Math.min(
          ...upstreamIds.map((id) => compStates[id]?.timerElapsed ?? 0)
        );
        const condOk = evalGrafcetCondition(tr.config.condition, gfVars, minDwell);
        compStates[tr.id].energized = allUpActive && condOk;
        if (allUpActive && condOk) {
          upstreamIds.forEach((id) => toDeactivate.add(id));
          downstreamIds.forEach((id) => toActivate.add(id));
        }
      }

      for (const id of toDeactivate) {
        if (!toActivate.has(id)) {
          compStates[id].energized = false;
          compStates[id].timerElapsed = 0;
        }
      }
      for (const id of toActivate) {
        compStates[id].energized = true;
        compStates[id].timerElapsed = 0;
      }

      // Evaluate GRAFCET Actions -> drive activeSolenoids & activeRelays
      for (const act of circuit.components) {
        if (act.type !== 'grafcet-action') continue;
        let active = false;
        for (const cn of circuit.connections) {
          const otherId =
            cn.fromComp === act.id
              ? cn.toComp
              : cn.toComp === act.id
                ? cn.fromComp
                : null;
          if (!otherId) continue;
          const other = compById.get(otherId);
          if (other?.type === 'grafcet-step' && compStates[other.id]?.energized) {
            active = true;
            break;
          }
        }
        compStates[act.id].energized = active;
        const tag = (act.config.actionTag || act.label || '').trim();
        if (active && tag) {
          activeSolenoids[tag] = true;
          activeRelays[tag] = true;
        }
      }
    }

    // 2. Update valve & time-delay positions & detect signal conflicts
    conflicts = [];
    for (const comp of circuit.components) {
      const st = compStates[comp.id];

      if (comp.type === 'time-delay') {
        const p12 = pressures[portKey(comp.id, '12')] ?? 0;
        const delaySec = Math.max(0.2, comp.config.delaySeconds ?? 2.0);
        let prog = st.timerProgress ?? 0;
        if (p12 >= PILOT_THRESHOLD_BAR) {
          prog = Math.min(1, prog + subDt / delaySec);
        } else {
          // Rapid exhaust via internal check valve
          prog = Math.max(0, prog - subDt * 6);
        }
        st.timerProgress = prog;
        st.valvePos = prog >= 0.999 ? 1 : 0;
        st.signalConflict = false;
        continue;
      }

      if (comp.type === 'sequence-valve') {
        const p12 = pressures[portKey(comp.id, '12')] ?? 0;
        const threshold = Math.max(0.5, comp.config.thresholdBar ?? 4.5);
        const hysteresis = 0.25;
        if (st.valvePos === 1) {
          if (p12 < Math.max(0.2, threshold - hysteresis)) {
            st.valvePos = 0;
          }
        } else if (p12 >= threshold) {
          st.valvePos = 1;
        }
        st.signalConflict = false;
        continue;
      }

      if (!isDirectionalValve(comp.type)) continue;
      if (comp.fault === 'stuck') {
        st.signalConflict = false;
        continue;
      }
      const rv = resolveValveConfig(comp);

      const leftTarget = rv.left.rollerTarget?.trim();
      const rightTarget = rv.right.rollerTarget?.trim();
      const leftRoller = Boolean(
        rv.left.mechanical !== 'none' && leftTarget && activeLimits[leftTarget]
      );
      const rightRoller = Boolean(
        rv.right.mechanical !== 'none' && rightTarget && activeLimits[rightTarget]
      );
      st.rollerActive = leftRoller;
      st.rollerRightActive = rightRoller;

      const leftPilot =
        rv.left.pneumaticElectric === 'pilot' &&
        (pressures[portKey(comp.id, rv.leftPilotPortId)] ?? 0) >= PILOT_THRESHOLD_BAR;
      const rightPilot =
        rv.right.pneumaticElectric === 'pilot' &&
        (pressures[portKey(comp.id, rv.rightPilotPortId)] ?? 0) >= PILOT_THRESHOLD_BAR;

      const leftSolenoid =
        rv.left.pneumaticElectric === 'solenoid' &&
        Boolean(
          rv.left.solenoidLabel?.trim() &&
            activeSolenoids[rv.left.solenoidLabel.trim()]
        );
      const rightSolenoid =
        rv.right.pneumaticElectric === 'solenoid' &&
        Boolean(
          rv.right.solenoidLabel?.trim() &&
            activeSolenoids[rv.right.solenoidLabel.trim()]
        );

      const leftActive = st.manualPressed || leftRoller || leftPilot || leftSolenoid;
      const rightActive =
        Boolean(st.manualRightPressed) || rightRoller || rightPilot || rightSolenoid;

      if (rv.body === '5/3') {
        if (leftActive && rightActive) {
          st.signalConflict = true;
          conflicts.push(comp.id);
        } else {
          st.signalConflict = false;
          if (leftActive) {
            st.valvePos = 1;
          } else if (rightActive) {
            st.valvePos = 2;
          } else if (rv.left.springReturn || rv.right.springReturn) {
            st.valvePos = 0;
          }
        }
      } else {
        // 2-position valves: 2/2, 3/2, 4/2, 5/2
        if (leftActive && rightActive) {
          st.signalConflict = true;
          conflicts.push(comp.id);
        } else {
          st.signalConflict = false;
          if (leftActive) {
            st.valvePos = 1;
          } else if (rightActive) {
            st.valvePos = 0;
          } else if (rv.right.springReturn && !rv.left.springReturn) {
            st.valvePos = 0;
          } else if (rv.left.springReturn && !rv.right.springReturn) {
            st.valvePos = 1;
          }
          // Otherwise bistable: holds previous valvePos
        }
      }
    }

    // 3. Build nodal conductance edges for pneumatic pressure relaxation
    const fixedNodes = new Map<string, number>();
    const adj = new Map<string, Array<{ to: string; g: number }>>();

    const addEdge = (a: string, b: string, g: number) => {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push({ to: b, g });
      adj.get(b)!.push({ to: a, g });
    };

    // Pneumatic pipes only (skip electric wires; allows hybrid components like elec-pressure-switch)
    const ATM_NODE = '__atm__';
    fixedNodes.set(ATM_NODE, 0);
    for (const conn of circuit.connections) {
      const cf = compById.get(conn.fromComp);
      const ct = compById.get(conn.toComp);
      if (
        cf &&
        ct &&
        (isElectricPort(cf, conn.fromPort) || isElectricPort(ct, conn.toPort))
      ) {
        continue;
      }
      const a = portKey(conn.fromComp, conn.fromPort);
      const b = portKey(conn.toComp, conn.toPort);
      addEdge(a, b, 80);
      if (conn.faultLeak) {
        addEdge(a, ATM_NODE, 16);
        addEdge(b, ATM_NODE, 16);
      }
    }

    // Component internal paths
    for (const comp of circuit.components) {
      const st = compStates[comp.id];
      if (comp.fault === 'leak' && !isElectricComponent(comp.type)) {
        for (const p of getComponentPorts(comp)) {
          addEdge(portKey(comp.id, p.id), ATM_NODE, 14);
        }
      }
      if (comp.type === 'air-source') {
        fixedNodes.set(portKey(comp.id, '1'), comp.config.supplyBar ?? 6);
      } else if (isDirectionalValve(comp.type)) {
        const rv = resolveValveConfig(comp);
        const blockedExhaust = comp.fault === 'blocked-exhaust';
        // Apply configurable port terminators (exhaust/silencer vent to 0 bar; plugged does not vent)
        if (!blockedExhaust) {
          for (const [pid, term] of Object.entries(rv.portTerminators)) {
            if (term === 'exhaust' || term === 'silencer') {
              fixedNodes.set(portKey(comp.id, pid), 0);
            }
          }
        }
        const isPlugged = (pid: string) =>
          rv.portTerminators[pid] === 'plugged' ||
          (blockedExhaust &&
            (rv.portTerminators[pid] === 'exhaust' ||
              rv.portTerminators[pid] === 'silencer'));

        if (rv.body === '2/2') {
          const k1 = portKey(comp.id, '1');
          const k2 = portKey(comp.id, '2');
          const isOpen = rv.normallyOpen ? st.valvePos === 0 : st.valvePos === 1;
          if (isOpen && !isPlugged('1') && !isPlugged('2')) {
            addEdge(k1, k2, 24);
          }
        } else if (rv.body === '3/2') {
          const k1 = portKey(comp.id, '1');
          const k2 = portKey(comp.id, '2');
          const k3 = portKey(comp.id, '3');
          const isOpen = rv.normallyOpen ? st.valvePos === 0 : st.valvePos === 1;
          if (isOpen) {
            if (!isPlugged('1') && !isPlugged('2')) addEdge(k1, k2, 24);
          } else {
            if (!isPlugged('2') && !isPlugged('3')) addEdge(k2, k3, 24);
          }
        } else if (rv.body === '4/2') {
          const k1 = portKey(comp.id, '1');
          const k2 = portKey(comp.id, '2');
          const k3 = portKey(comp.id, '3');
          const k4 = portKey(comp.id, '4');
          if (st.valvePos === 1) {
            if (!isPlugged('1') && !isPlugged('4')) addEdge(k1, k4, 24);
            if (!isPlugged('2') && !isPlugged('3')) addEdge(k2, k3, 24);
          } else {
            if (!isPlugged('1') && !isPlugged('2')) addEdge(k1, k2, 24);
            if (!isPlugged('4') && !isPlugged('3')) addEdge(k4, k3, 24);
          }
        } else if (rv.body === '5/2') {
          const k1 = portKey(comp.id, '1');
          const k2 = portKey(comp.id, '2');
          const k3 = portKey(comp.id, '3');
          const k4 = portKey(comp.id, '4');
          const k5 = portKey(comp.id, '5');
          if (st.valvePos === 1) {
            if (!isPlugged('1') && !isPlugged('4')) addEdge(k1, k4, 24);
            if (!isPlugged('2') && !isPlugged('3')) addEdge(k2, k3, 24);
          } else {
            if (!isPlugged('1') && !isPlugged('2')) addEdge(k1, k2, 24);
            if (!isPlugged('4') && !isPlugged('5')) addEdge(k4, k5, 24);
          }
        } else if (rv.body === '5/3') {
          const k1 = portKey(comp.id, '1');
          const k2 = portKey(comp.id, '2');
          const k3 = portKey(comp.id, '3');
          const k4 = portKey(comp.id, '4');
          const k5 = portKey(comp.id, '5');
          if (st.valvePos === 1) {
            if (!isPlugged('1') && !isPlugged('4')) addEdge(k1, k4, 24);
            if (!isPlugged('2') && !isPlugged('3')) addEdge(k2, k3, 24);
          } else if (st.valvePos === 2) {
            if (!isPlugged('1') && !isPlugged('2')) addEdge(k1, k2, 24);
            if (!isPlugged('4') && !isPlugged('5')) addEdge(k4, k5, 24);
          } else {
            // Center position (valvePos === 0)
            if (rv.centerType === 'exhaust') {
              if (!isPlugged('4') && !isPlugged('5')) addEdge(k4, k5, 24);
              if (!isPlugged('2') && !isPlugged('3')) addEdge(k2, k3, 24);
            } else if (rv.centerType === 'pressure') {
              if (!isPlugged('1') && !isPlugged('4')) addEdge(k1, k4, 24);
              if (!isPlugged('1') && !isPlugged('2')) addEdge(k1, k2, 24);
            }
            // 'closed': all ports blocked
          }
        }
      } else if (comp.type === 'time-delay') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        const k3 = portKey(comp.id, '3');
        fixedNodes.set(k3, 0);
        const isOpen = comp.config.normallyOpen
          ? st.valvePos === 0
          : st.valvePos === 1;
        if (isOpen) {
          addEdge(k1, k2, 24);
        } else {
          addEdge(k2, k3, 24);
        }
      } else if (comp.type === 'sequence-valve') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        const k3 = portKey(comp.id, '3');
        fixedNodes.set(k3, 0);
        if (st.valvePos === 1) {
          addEdge(k1, k2, 24);
        } else {
          addEdge(k2, k3, 24);
        }
      } else if (comp.type === 'quick-exhaust') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        const k3 = portKey(comp.id, '3');
        fixedNodes.set(k3, 0);
        const p1 = pressures[k1] ?? 0;
        const p2 = pressures[k2] ?? 0;
        if (p1 >= p2 - 0.15) {
          addEdge(k1, k2, 28);
        } else {
          // Rapid direct exhaust from port 2 to port 3
          addEdge(k2, k3, 64);
        }
      } else if (comp.type === 'flow-control') {
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const pA = pressures[kA] ?? 0;
        const pB = pressures[kB] ?? 0;
        const dir = comp.config.throttleDir ?? 'B-to-A';
        const opening = Math.max(0.01, Math.min(1, comp.config.opening ?? 0.25));
        const flowAtoB = pA >= pB;
        const isThrottled =
          (dir === 'A-to-B' && flowAtoB) || (dir === 'B-to-A' && !flowAtoB);
        // Realistic quadratic orifice conductance: at 6% opening -> strong throttling
        const g = isThrottled ? 18 * (0.001 + 0.999 * opening * opening) : 24;
        addEdge(kA, kB, g);
      } else if (comp.type === 'throttle-valve') {
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const opening = Math.max(0.01, Math.min(1, comp.config.opening ?? 0.3));
        const g = 18 * (0.001 + 0.999 * opening * opening);
        addEdge(kA, kB, g);
      } else if (comp.type === 'check-valve') {
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const pA = pressures[kA] ?? 0;
        const pB = pressures[kB] ?? 0;
        if (pA >= pB) {
          addEdge(kA, kB, 28);
        }
      } else if (comp.type === 'flow-meter') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        addEdge(k1, k2, 42);
      } else if (comp.type === 'air-motor') {
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const hasConnA = circuit.connections.some(
          (cn) =>
            (cn.fromComp === comp.id && cn.fromPort === 'A') ||
            (cn.toComp === comp.id && cn.toPort === 'A')
        );
        const hasConnB = circuit.connections.some(
          (cn) =>
            (cn.fromComp === comp.id && cn.fromPort === 'B') ||
            (cn.toComp === comp.id && cn.toPort === 'B')
        );
        if (!hasConnA) fixedNodes.set(kA, 0);
        if (!hasConnB) fixedNodes.set(kB, 0);
        addEdge(kA, kB, 8);
      } else if (comp.type === 'vacuum-gen') {
        const k1 = portKey(comp.id, '1');
        const k3 = portKey(comp.id, '3');
        fixedNodes.set(k3, 0);
        const p1 = pressures[k1] ?? 0;
        st.energized = p1 >= 2.5;
        addEdge(k1, k3, 10);
      } else if (comp.type === 'air-reservoir') {
        const k1 = portKey(comp.id, '1');
        const cT = `${comp.id}:__tank`;
        fixedNodes.set(cT, st.tankPressure ?? 0);
        addEdge(k1, cT, 16);
      } else if (comp.type === 'air-frl' || comp.type === 'pressure-regulator') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        const p1 = pressures[k1] ?? 0;
        const reg = Math.max(0.5, comp.config.regulatedBar ?? (comp.type === 'air-frl' ? 6.0 : 4.0));
        if (p1 > 0.1) {
          fixedNodes.set(k2, Math.min(p1, reg));
        } else {
          addEdge(k1, k2, 24);
        }
      } else if (comp.type === 'cylinder-da') {
        const kind = comp.config.cylinderKind ?? 'double-acting';
        if (kind !== 'single-acting-ret') {
          const kA = portKey(comp.id, 'A');
          const cA = `${comp.id}:__chA`;
          fixedNodes.set(cA, st.chamberA);
          addEdge(kA, cA, 12.0);
        }
        if (kind !== 'single-acting') {
          const kB = portKey(comp.id, 'B');
          const cB = `${comp.id}:__chB`;
          fixedNodes.set(cB, st.chamberB);
          addEdge(kB, cB, 12.0);
        }
      }
    }

    // 4. Iterative Gauss-Seidel relaxation + OR/AND logic valves
    const allNodes = Object.keys(pressures);
    for (let iter = 0; iter < 36; iter++) {
      for (const [k, val] of fixedNodes) {
        pressures[k] = val;
      }

      // Logic valves (OR / AND)
      for (const comp of circuit.components) {
        if (comp.type === 'shuttle-or') {
          const p1a = pressures[portKey(comp.id, '1a')] ?? 0;
          const p1b = pressures[portKey(comp.id, '1b')] ?? 0;
          pressures[portKey(comp.id, '2')] = Math.max(p1a, p1b);
        } else if (comp.type === 'twin-and') {
          const p1a = pressures[portKey(comp.id, '1a')] ?? 0;
          const p1b = pressures[portKey(comp.id, '1b')] ?? 0;
          pressures[portKey(comp.id, '2')] = Math.min(p1a, p1b);
        }
      }

      for (const node of allNodes) {
        if (fixedNodes.has(node)) continue;
        // Skip logic valve outputs so they drive downstream nets cleanly
        const [cid, pid] = node.split(':');
        const c = circuit.components.find((x) => x.id === cid);
        if (
          c &&
          (c.type === 'shuttle-or' || c.type === 'twin-and') &&
          pid === '2'
        ) {
          continue;
        }

        const neighbors = adj.get(node);
        if (!neighbors || neighbors.length === 0) {
          // Unconnected floating port bleeds gently to atmosphere
          pressures[node] *= 0.85;
          continue;
        }
        let num = 0;
        let den = 0.001; // tiny atmospheric leakage for numerical stability
        for (const edge of neighbors) {
          const np = fixedNodes.has(edge.to)
            ? fixedNodes.get(edge.to)!
            : (pressures[edge.to] ?? 0);
          num += edge.g * np;
          den += edge.g;
        }
        pressures[node] = num / den;
      }
    }

    // 5. Integrate Cylinders, Reservoirs, Air Motors & Flow Meters
    for (const comp of circuit.components) {
      const st = compStates[comp.id];

      if (comp.type === 'air-reservoir') {
        const p1 = pressures[portKey(comp.id, '1')] ?? 0;
        const vol = Math.max(0.3, comp.config.tankVolume ?? 1.5);
        const curP = st.tankPressure ?? 0;
        const dP = (1.4 * 16 * (p1 - curP)) / vol;
        st.tankPressure = Math.max(0, Math.min(12, curP + dP * subDt));
        continue;
      }

      if (comp.type === 'flow-meter') {
        const p1 = pressures[portKey(comp.id, '1')] ?? 0;
        const p2 = pressures[portKey(comp.id, '2')] ?? 0;
        st.flowLpm = Math.abs(p1 - p2) * 240;
        continue;
      }

      if (comp.type === 'air-motor') {
        const pA = pressures[portKey(comp.id, 'A')] ?? 0;
        const pB = pressures[portKey(comp.id, 'B')] ?? 0;
        const dp = pA - pB;
        const rpm = Math.abs(dp) > 0.15 ? dp * 140 : 0;
        st.motorRpm = rpm;
        st.motorAngle = ((st.motorAngle ?? 0) + rpm * 6 * subDt) % 360;
        continue;
      }

      if (comp.type !== 'cylinder-da') continue;
      const kind = comp.config.cylinderKind ?? 'double-acting';
      const isSingleExt = kind === 'single-acting';
      const isSingleRet = kind === 'single-acting-ret';
      const hasSpring = (isSingleExt || isSingleRet) && comp.config.springReturn !== false;
      const pPortA = isSingleRet ? 0 : (pressures[portKey(comp.id, 'A')] ?? 0);
      const pPortB = isSingleExt ? 0 : (pressures[portKey(comp.id, 'B')] ?? 0);

      // Compressible polytropic chamber continuity: dP/dt = gamma * (Q_port ± (P + P_atm) * A * v) / V(x)
      // Creates real Meter-Out backpressure when exhaust is throttled!
      const aCap = !isSingleExt && !isSingleRet && comp.config.throughRod ? 0.85 : 1.0;
      const aRod = 0.85;
      const deadVol = 0.14;
      const gPort = 12.0;
      const gamma = 1.4;
      const volA = deadVol + st.position * aCap;
      const volB = deadVol + (1 - st.position) * aRod;

      if (isSingleRet) {
        st.chamberA = 0;
      } else {
        const flowA = gPort * (pPortA - st.chamberA);
        const dPA = (gamma * (flowA - (st.chamberA + 1.0) * aCap * st.velocity)) / volA;
        st.chamberA = Math.max(0, Math.min(12, st.chamberA + dPA * subDt));
      }

      if (isSingleExt) {
        st.chamberB = 0;
      } else {
        const flowB = gPort * (pPortB - st.chamberB);
        const dPB = (gamma * (flowB + (st.chamberB + 1.0) * aRod * st.velocity)) / volB;
        st.chamberB = Math.max(0, Math.min(12, st.chamberB + dPB * subDt));
      }

      // Force balance: cap area, rod area, optional spring return (ext pulls to 0, ret pushes to 1), external load
      let springForce = 0;
      if (hasSpring) {
        springForce = isSingleExt
          ? 2.0 + 1.2 * st.position
          : -(2.0 + 1.2 * (1 - st.position));
      }
      const extLoad = comp.config.loadBar ?? 0;
      const netForce = st.chamberA * aCap - st.chamberB * aRod - springForce - extLoad;
      const friction = 0.35;
      let effectiveForce = 0;
      if (Math.abs(netForce) > friction) {
        effectiveForce = Math.sign(netForce) * (Math.abs(netForce) - friction);
      }

      // End-position cushioning increases damping in first/last 12% of stroke
      const cushioned =
        Boolean(comp.config.cushioning) &&
        ((st.position < 0.12 && st.velocity < 0) ||
          (st.position > 0.88 && st.velocity > 0));

      const mass = 0.18;
      const damping = cushioned ? 9.5 : 2.6;
      const accel = (effectiveForce - damping * st.velocity) / mass;
      st.velocity += accel * subDt;
      st.position += st.velocity * subDt;

      if (st.position <= 0) {
        st.position = 0;
        if (st.velocity < 0) st.velocity = 0;
      } else if (st.position >= 1) {
        st.position = 1;
        if (st.velocity > 0) st.velocity = 0;
      }
    }
  }

  const nextTime = prevState.time + dt;

  // Record history every ~0.04s for Multi-Channel State / Displacement-Step diagram
  const history = [...prevState.history];
  const lastSample = history[history.length - 1];
  if (!lastSample || nextTime - lastSample.t >= 0.04) {
    const positions: Record<string, number> = {};
    const samplePressures: Record<string, number> = {};
    for (const comp of circuit.components) {
      if (comp.type === 'cylinder-da') {
        const lbl = comp.config.strokeLabel || comp.label;
        const st = compStates[comp.id];
        positions[lbl] = st.position;
        samplePressures[`${lbl}:P_A`] = st.chamberA;
        samplePressures[`${lbl}:P_B`] = st.chamberB;
      }
    }
    const signals: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(activeSolenoids)) {
      if (k) signals[k] = v;
    }
    for (const [k, v] of Object.entries(activeRelays)) {
      if (k) signals[k] = v;
    }
    for (const [k, v] of Object.entries(activeLimits)) {
      if (k) signals[k] = v;
    }
    history.push({ t: nextTime, positions, pressures: samplePressures, signals });
    if (history.length > MAX_HISTORY_SAMPLES) {
      history.shift();
    }
  }

  return {
    time: nextTime,
    portPressures: pressures,
    energizedPorts,
    compStates,
    activeLimits,
    activeRelays,
    activeSolenoids,
    conflicts,
    history,
  };
}
