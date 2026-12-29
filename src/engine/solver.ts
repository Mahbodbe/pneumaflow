import { getComponentPorts, isElectricComponent, portKey } from './components';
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
    if (!isElectricComponent(comp.type)) {
      for (const port of ports) {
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
      position: comp.type === 'cylinder-da' ? (comp.config.initialPosition ?? 0) : 0,
      velocity: 0,
      chamberA: 0,
      chamberB: 0,
      timerProgress: 0,
      timerElapsed: 0,
      counterValue: 0,
      prevCountInput: false,
      energized: false,
      coilPowered: false,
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
          position: comp.type === 'cylinder-da' ? (comp.config.initialPosition ?? 0) : 0,
          velocity: 0,
          chamberA: 0,
          chamberB: 0,
          timerProgress: 0,
          timerElapsed: 0,
          counterValue: 0,
          prevCountInput: false,
          energized: false,
          coilPowered: false,
        };
    if (!isElectricComponent(comp.type)) {
      for (const port of getComponentPorts(comp)) {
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

    // 1b. Solve 24V / 0V Electrical Control Circuit (3 passes for self-latching & relay chains)
    if (hasElectric) {
      const seeds24: string[] = [];
      const seeds0: string[] = [];
      for (const comp of circuit.components) {
        if (comp.type === 'elec-24v') seeds24.push(portKey(comp.id, 'out'));
        else if (comp.type === 'elec-0v') seeds0.push(portKey(comp.id, 'in'));
      }

      for (let pass = 0; pass < 3; pass++) {
        const eAdj = new Map<string, string[]>();
        const addEEdge = (a: string, b: string) => {
          if (!eAdj.has(a)) eAdj.set(a, []);
          if (!eAdj.has(b)) eAdj.set(b, []);
          eAdj.get(a)!.push(b);
          eAdj.get(b)!.push(a);
        };

        // Electric wires
        for (const conn of circuit.connections) {
          const cf = compById.get(conn.fromComp);
          const ct = compById.get(conn.toComp);
          if (cf && ct && isElectricComponent(cf.type) && isElectricComponent(ct.type)) {
            addEEdge(
              portKey(conn.fromComp, conn.fromPort),
              portKey(conn.toComp, conn.toPort)
            );
          }
        }

        // Closed switches and contacts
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
            // Emergency Stop is always latching NC: closed until pressed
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
          }
        }

        const reach24 = runBfs(eAdj, seeds24);
        const reach0 = runBfs(eAdj, seeds0);

        const nextRelays: Record<string, boolean> = {};
        const nextSolenoids: Record<string, boolean> = {};
        for (const comp of circuit.components) {
          if (comp.type === 'elec-relay' || comp.type === 'elec-solenoid') {
            const kA1 = portKey(comp.id, 'A1');
            const kA2 = portKey(comp.id, 'A2');
            const energized =
              (reach24.has(kA1) && reach0.has(kA2)) ||
              (reach24.has(kA2) && reach0.has(kA1));
            compStates[comp.id].energized = energized;
            compStates[comp.id].coilPowered = energized;
            const tag = comp.config.coilTag?.trim() ?? '';
            if (energized && tag) {
              if (comp.type === 'elec-relay') nextRelays[tag] = true;
              else nextSolenoids[tag] = true;
            }
          } else if (comp.type === 'elec-timer') {
            const st = compStates[comp.id];
            const kA1 = portKey(comp.id, 'A1');
            const kA2 = portKey(comp.id, 'A2');
            const powered =
              (reach24.has(kA1) && reach0.has(kA2)) ||
              (reach24.has(kA2) && reach0.has(kA1));
            st.coilPowered = powered;
            const mode = comp.config.timerMode ?? 'TON';
            const delay = Math.max(0.1, comp.config.delaySeconds ?? 2.0);

            if (pass === 2) {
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
                // TOF (Off-Delay): output turns ON immediately on power, holds for delay after power-off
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

            if (pass === 2) {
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
          } else if (comp.type === 'elec-lamp') {
            const kX1 = portKey(comp.id, 'X1');
            const kX2 = portKey(comp.id, 'X2');
            const lit =
              (reach24.has(kX1) && reach0.has(kX2)) ||
              (reach24.has(kX2) && reach0.has(kX1));
            compStates[comp.id].energized = lit;
            compStates[comp.id].coilPowered = lit;
          }
        }
        activeRelays = nextRelays;
        activeSolenoids = nextSolenoids;

        if (pass === 2) {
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

    // Pneumatic pipes only (skip electric wires)
    for (const conn of circuit.connections) {
      const cf = compById.get(conn.fromComp);
      const ct = compById.get(conn.toComp);
      if (cf && ct && (isElectricComponent(cf.type) || isElectricComponent(ct.type))) {
        continue;
      }
      const a = portKey(conn.fromComp, conn.fromPort);
      const b = portKey(conn.toComp, conn.toPort);
      addEdge(a, b, 80);
    }

    // Component internal paths
    for (const comp of circuit.components) {
      const st = compStates[comp.id];
      if (comp.type === 'air-source') {
        fixedNodes.set(portKey(comp.id, '1'), comp.config.supplyBar ?? 6);
      } else if (isDirectionalValve(comp.type)) {
        const rv = resolveValveConfig(comp);
        // Apply configurable port terminators (exhaust/silencer vent to 0 bar; plugged does not vent)
        for (const [pid, term] of Object.entries(rv.portTerminators)) {
          if (term === 'exhaust' || term === 'silencer') {
            fixedNodes.set(portKey(comp.id, pid), 0);
          }
        }
        const isPlugged = (pid: string) => rv.portTerminators[pid] === 'plugged';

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
      } else if (comp.type === 'cylinder-da') {
        // Connect ports to virtual internal chamber pressure nodes
        const kA = portKey(comp.id, 'A');
        const cA = `${comp.id}:__chA`;
        fixedNodes.set(cA, st.chamberA);
        addEdge(kA, cA, 12.0);

        if (comp.config.cylinderKind !== 'single-acting') {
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

    // 5. Integrate Cylinder compressible chamber pressures & piston ODE
    for (const comp of circuit.components) {
      if (comp.type !== 'cylinder-da') continue;
      const st = compStates[comp.id];
      const isSingle = comp.config.cylinderKind === 'single-acting';
      const pPortA = pressures[portKey(comp.id, 'A')] ?? 0;
      const pPortB = isSingle ? 0 : (pressures[portKey(comp.id, 'B')] ?? 0);

      // Compressible polytropic chamber continuity: dP/dt = gamma * (Q_port ± (P + P_atm) * A * v) / V(x)
      // Creates real Meter-Out backpressure when exhaust is throttled!
      const aCap = 1.0;
      const aRod = 0.85;
      const deadVol = 0.14;
      const gPort = 12.0;
      const gamma = 1.4;
      const volA = deadVol + st.position * aCap;
      const volB = deadVol + (1 - st.position) * aRod;

      const flowA = gPort * (pPortA - st.chamberA);
      const dPA = (gamma * (flowA - (st.chamberA + 1.0) * aCap * st.velocity)) / volA;
      st.chamberA = Math.max(0, Math.min(12, st.chamberA + dPA * subDt));

      if (isSingle) {
        st.chamberB = 0;
      } else {
        const flowB = gPort * (pPortB - st.chamberB);
        const dPB = (gamma * (flowB + (st.chamberB + 1.0) * aRod * st.velocity)) / volB;
        st.chamberB = Math.max(0, Math.min(12, st.chamberB + dPB * subDt));
      }

      // Force balance: cap area = 1.0, rod area = 0.85, spring return (if single-acting), external load
      const springForce = isSingle ? 2.0 + 1.2 * st.position : 0;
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

  // Record history every ~0.04s for Displacement-Step diagram
  const history = [...prevState.history];
  const lastSample = history[history.length - 1];
  if (!lastSample || nextTime - lastSample.t >= 0.04) {
    const positions: Record<string, number> = {};
    for (const comp of circuit.components) {
      if (comp.type === 'cylinder-da') {
        positions[comp.config.strokeLabel || comp.label] =
          compStates[comp.id].position;
      }
    }
    history.push({ t: nextTime, positions });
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
