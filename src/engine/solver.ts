import { COMPONENT_SPECS, portKey } from './components';
import type {
  Circuit,
  ComponentRuntimeState,
  SimState,
} from './types';

const PILOT_THRESHOLD_BAR = 2.0;
const MAX_HISTORY_SAMPLES = 260;

export function createInitialSimState(circuit: Circuit): SimState {
  const portPressures: Record<string, number> = {};
  const compStates: Record<string, ComponentRuntimeState> = {};

  for (const comp of circuit.components) {
    const spec = COMPONENT_SPECS[comp.type];
    for (const port of spec.ports) {
      portPressures[portKey(comp.id, port.id)] =
        comp.type === 'air-source' ? (comp.config.supplyBar ?? 6) : 0;
    }
    compStates[comp.id] = {
      valvePos: 0,
      manualPressed: false,
      rollerActive: false,
      signalConflict: false,
      position: 0,
      velocity: 0,
      chamberA: 0,
      chamberB: 0,
    };
  }

  return {
    time: 0,
    portPressures,
    compStates,
    activeLimits: {},
    conflicts: [],
    history: [],
  };
}

export function setManualButton(
  state: SimState,
  compId: string,
  pressed: boolean
): SimState {
  const prev = state.compStates[compId];
  if (!prev) return state;
  return {
    ...state,
    compStates: {
      ...state.compStates,
      [compId]: {
        ...prev,
        manualPressed: pressed,
      },
    },
  };
}

export function stepSimulation(
  circuit: Circuit,
  prevState: SimState,
  dt: number
): SimState {
  const substeps = 4;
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
          rollerActive: false,
          signalConflict: false,
          position: 0,
          velocity: 0,
          chamberA: 0,
          chamberB: 0,
        };
    for (const port of COMPONENT_SPECS[comp.type].ports) {
      const k = portKey(comp.id, port.id);
      if (pressures[k] === undefined) {
        pressures[k] = comp.type === 'air-source' ? (comp.config.supplyBar ?? 6) : 0;
      }
    }
  }

  let activeLimits: Record<string, boolean> = {};
  let conflicts: string[] = [];

  for (let s = 0; s < substeps; s++) {
    // 1. Evaluate cylinder limit switches
    activeLimits = {};
    for (const comp of circuit.components) {
      if (comp.type === 'cylinder-da') {
        const st = compStates[comp.id];
        if (comp.config.limitStart) {
          activeLimits[comp.config.limitStart] = st.position <= 0.03;
        }
        if (comp.config.limitEnd) {
          activeLimits[comp.config.limitEnd] = st.position >= 0.97;
        }
      }
    }

    // 2. Update valve positions & detect signal conflicts
    conflicts = [];
    for (const comp of circuit.components) {
      const st = compStates[comp.id];
      if (comp.type === 'valve-32') {
        const mode = comp.config.actuation32 ?? 'pushbutton';
        const rollerTarget = comp.config.rollerTarget?.trim();
        st.rollerActive = Boolean(
          mode === 'roller' && rollerTarget && activeLimits[rollerTarget]
        );
        const pilotBar = pressures[portKey(comp.id, '12')] ?? 0;
        const actuated =
          st.manualPressed ||
          st.rollerActive ||
          (mode === 'pilot' && pilotBar >= PILOT_THRESHOLD_BAR);
        st.valvePos = actuated ? 1 : 0;
        st.signalConflict = false;
      } else if (comp.type === 'valve-52') {
        const mode = comp.config.actuation52 ?? 'double-pilot';
        const p14 = pressures[portKey(comp.id, '14')] ?? 0;
        const p12 = pressures[portKey(comp.id, '12')] ?? 0;
        const sig14 = p14 >= PILOT_THRESHOLD_BAR;
        const sig12 = p12 >= PILOT_THRESHOLD_BAR;

        if (mode === 'single-pilot') {
          st.valvePos = sig14 ? 1 : 0;
          st.signalConflict = false;
        } else {
          if (sig14 && sig12) {
            st.signalConflict = true;
            conflicts.push(comp.id);
          } else {
            st.signalConflict = false;
            if (sig14) st.valvePos = 1;
            else if (sig12) st.valvePos = 0;
          }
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

    // Pipes
    for (const conn of circuit.connections) {
      const a = portKey(conn.fromComp, conn.fromPort);
      const b = portKey(conn.toComp, conn.toPort);
      addEdge(a, b, 180);
    }

    // Component internal paths
    for (const comp of circuit.components) {
      const st = compStates[comp.id];
      if (comp.type === 'air-source') {
        fixedNodes.set(portKey(comp.id, '1'), comp.config.supplyBar ?? 6);
      } else if (comp.type === 'valve-32') {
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
      } else if (comp.type === 'valve-52') {
        const k1 = portKey(comp.id, '1');
        const k2 = portKey(comp.id, '2');
        const k3 = portKey(comp.id, '3');
        const k4 = portKey(comp.id, '4');
        const k5 = portKey(comp.id, '5');
        fixedNodes.set(k3, 0);
        fixedNodes.set(k5, 0);
        if (st.valvePos === 1) {
          addEdge(k1, k4, 24);
          addEdge(k2, k3, 24);
        } else {
          addEdge(k1, k2, 24);
          addEdge(k4, k5, 24);
        }
      } else if (comp.type === 'flow-control') {
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const pA = pressures[kA] ?? 0;
        const pB = pressures[kB] ?? 0;
        const dir = comp.config.throttleDir ?? 'B-to-A';
        const opening = Math.max(0.05, Math.min(1, comp.config.opening ?? 0.25));
        const flowAtoB = pA >= pB;
        const isThrottled =
          (dir === 'A-to-B' && flowAtoB) || (dir === 'B-to-A' && !flowAtoB);
        const g = isThrottled ? 24 * (0.02 + 0.98 * opening * opening) : 24;
        addEdge(kA, kB, g);
      } else if (comp.type === 'cylinder-da') {
        // Connect ports to virtual internal chamber pressure nodes
        const kA = portKey(comp.id, 'A');
        const kB = portKey(comp.id, 'B');
        const cA = `${comp.id}:__chA`;
        const cB = `${comp.id}:__chB`;
        fixedNodes.set(cA, st.chamberA);
        fixedNodes.set(cB, st.chamberB);
        addEdge(kA, cA, 3.2);
        addEdge(kB, cB, 3.2);
      }
    }

    // 4. Iterative Gauss-Seidel relaxation + OR/AND logic valves
    const allNodes = Object.keys(pressures);
    for (let iter = 0; iter < 18; iter++) {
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

    // 5. Integrate Double-Acting Cylinder chamber pressures & piston ODE
    for (const comp of circuit.components) {
      if (comp.type !== 'cylinder-da') continue;
      const st = compStates[comp.id];
      const pPortA = pressures[portKey(comp.id, 'A')] ?? 0;
      const pPortB = pressures[portKey(comp.id, 'B')] ?? 0;

      // Chamber pressure fills/exhausts through port conductance (backpressure!)
      const tau = 0.14; // chamber pressure time constant (s)
      st.chamberA += ((pPortA - st.chamberA) / tau) * subDt;
      st.chamberB += ((pPortB - st.chamberB) / tau) * subDt;

      // Force balance: cap area = 1.0, rod area = 0.85, viscous damping
      const aCap = 1.0;
      const aRod = 0.85;
      const netForce = st.chamberA * aCap - st.chamberB * aRod;
      const friction = 0.35;
      let effectiveForce = 0;
      if (Math.abs(netForce) > friction) {
        effectiveForce = Math.sign(netForce) * (Math.abs(netForce) - friction);
      }

      // First-order heavily damped pneumatic actuator motion + inertia
      const mass = 0.18;
      const damping = 2.6;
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
    compStates,
    activeLimits,
    conflicts,
    history,
  };
}
