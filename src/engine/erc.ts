import { getComponentPorts, isElectricPort, portKey } from './components';
import { resolveCylinderLimits } from './solver';
import type { Circuit, SimState } from './types';
import { isDirectionalValve, resolveValveConfig } from './valveConfig';

export type ErcSeverity = 'error' | 'warning';

export interface ErcIssue {
  id: string;
  severity: ErcSeverity;
  code: string;
  title: string;
  detail: string;
  compId?: string;
}

/**
 * Runs Electrical & Pneumatic Rule Checks (ERC) on a circuit, optionally
 * enriched with live simulation diagnostics (e.g. signal conflict root causes).
 */
export function runCircuitErc(circuit: Circuit, simState?: SimState): ErcIssue[] {
  const issues: ErcIssue[] = [];
  const connectedPorts = new Set<string>();
  const wireAdj = new Map<string, Set<string>>();

  const addAdj = (a: string, b: string) => {
    if (!wireAdj.has(a)) wireAdj.set(a, new Set());
    if (!wireAdj.has(b)) wireAdj.set(b, new Set());
    wireAdj.get(a)!.add(b);
    wireAdj.get(b)!.add(a);
  };

  for (const cn of circuit.connections) {
    const kA = portKey(cn.fromComp, cn.fromPort);
    const kB = portKey(cn.toComp, cn.toPort);
    connectedPorts.add(kA);
    connectedPorts.add(kB);
    const cFrom = circuit.components.find((c) => c.id === cn.fromComp);
    const cTo = circuit.components.find((c) => c.id === cn.toComp);
    if (
      cFrom &&
      cTo &&
      isElectricPort(cFrom, cn.fromPort) &&
      isElectricPort(cTo, cn.toPort)
    ) {
      addAdj(kA, kB);
    }
  }

  // Also bridge junctions & ammeters for direct short-circuit detection
  for (const comp of circuit.components) {
    if (comp.type === 'elec-ammeter') {
      addAdj(portKey(comp.id, 'in'), portKey(comp.id, 'out'));
    }
  }

  // 1. Direct +24V to 0V short circuit check (no load in series)
  const sources24 = circuit.components.filter((c) => c.type === 'elec-24v');
  const sinks0 = new Set(
    circuit.components
      .filter((c) => c.type === 'elec-0v')
      .map((c) => portKey(c.id, 'in'))
  );
  if (sources24.length > 0 && sinks0.size > 0) {
    const visited = new Set<string>();
    const queue: string[] = [];
    for (const s of sources24) {
      const k = portKey(s.id, 'out');
      visited.add(k);
      queue.push(k);
    }
    let shortFound = false;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (sinks0.has(cur)) {
        shortFound = true;
        break;
      }
      const nexts = wireAdj.get(cur);
      if (!nexts) continue;
      for (const n of nexts) {
        if (!visited.has(n)) {
          visited.add(n);
          queue.push(n);
        }
      }
    }
    if (shortFound) {
      issues.push({
        id: 'erc-short-24v-0v',
        severity: 'error',
        code: 'ERC_SHORT_24V_0V',
        title: 'Direct +24V to 0V Short Circuit',
        detail:
          'A +24V supply rail is wired directly to 0V with no coil, lamp, or switch in series.',
        compId: sources24[0].id,
      });
    }
  }

  // Collect all defined tags across the circuit
  const definedLimits = new Set<string>();
  const definedRelays = new Set<string>();
  const definedSolenoidDrivers = new Set<string>();
  const usedValveSolenoids = new Map<string, string>(); // tag -> valve compId

  for (const comp of circuit.components) {
    if (comp.type === 'cylinder-da') {
      for (const sw of resolveCylinderLimits(comp)) {
        if (sw.label.trim()) definedLimits.add(sw.label.trim());
      }
    }
    if (
      comp.type === 'elec-relay' ||
      comp.type === 'elec-timer' ||
      comp.type === 'elec-counter'
    ) {
      const tag = comp.config.coilTag?.trim();
      if (tag) definedRelays.add(tag);
    }
    if (comp.type === 'elec-solenoid') {
      const tag = comp.config.coilTag?.trim();
      if (tag) definedSolenoidDrivers.add(tag);
    }
    if (comp.type === 'grafcet-action') {
      const tag = comp.config.actionTag?.trim();
      if (tag) {
        definedSolenoidDrivers.add(tag);
        definedRelays.add(tag);
      }
    }
    if (isDirectionalValve(comp.type)) {
      const rv = resolveValveConfig(comp);
      if (rv.left.pneumaticElectric === 'solenoid' && rv.left.solenoidLabel?.trim()) {
        usedValveSolenoids.set(rv.left.solenoidLabel.trim(), comp.id);
      }
      if (rv.right.pneumaticElectric === 'solenoid' && rv.right.solenoidLabel?.trim()) {
        usedValveSolenoids.set(rv.right.solenoidLabel.trim(), comp.id);
      }
    }
  }

  // 2. Check missing Air Supply if pneumatic actuators/valves exist
  const hasPneumaticLoads = circuit.components.some(
    (c) => c.type === 'cylinder-da' || isDirectionalValve(c.type) || c.type === 'air-motor'
  );
  const hasAirSource = circuit.components.some((c) => c.type === 'air-source');
  if (hasPneumaticLoads && !hasAirSource) {
    issues.push({
      id: 'erc-no-air-source',
      severity: 'warning',
      code: 'ERC_NO_AIR_SUPPLY',
      title: 'No Air Supply (6 bar) Found',
      detail: 'Circuit contains pneumatic valves or actuators without an Air Supply source.',
    });
  }

  // 3. Per-component checks
  for (const comp of circuit.components) {
    // 3a. Orphan solenoid coils
    if (comp.type === 'elec-solenoid') {
      const tag = comp.config.coilTag?.trim();
      if (!tag) {
        issues.push({
          id: `erc-sol-empty-${comp.id}`,
          severity: 'warning',
          code: 'ERC_EMPTY_TAG',
          title: `Solenoid "${comp.label}" has no tag`,
          detail: 'Assign a solenoid tag (e.g. Y1) to couple this coil to a directional valve.',
          compId: comp.id,
        });
      } else if (!usedValveSolenoids.has(tag)) {
        issues.push({
          id: `erc-sol-orphan-${comp.id}`,
          severity: 'warning',
          code: 'ERC_ORPHAN_SOLENOID',
          title: `Solenoid "${tag}" is not linked to any valve`,
          detail: `No directional valve in this circuit has a solenoid actuator labeled "${tag}".`,
          compId: comp.id,
        });
      }
    }

    // 3b. Directional valve checks: missing solenoid coil, missing roller limit tag, open working ports
    if (isDirectionalValve(comp.type)) {
      const rv = resolveValveConfig(comp);
      const sides = [
        { name: 'Left', side: rv.left },
        { name: 'Right', side: rv.right },
      ];
      for (const { name, side } of sides) {
        if (side.pneumaticElectric === 'solenoid') {
          const tag = side.solenoidLabel?.trim();
          if (tag && !definedSolenoidDrivers.has(tag)) {
            issues.push({
              id: `erc-valve-nosol-${comp.id}-${name}`,
              severity: 'warning',
              code: 'ERC_MISSING_SOLENOID_COIL',
              title: `Valve "${comp.label}" expects solenoid "${tag}"`,
              detail: `${name} solenoid "${tag}" has no matching Solenoid Coil or GRAFCET Action driving it.`,
              compId: comp.id,
            });
          }
        }
        if (side.mechanical !== 'none' && side.rollerTarget?.trim()) {
          const target = side.rollerTarget.trim();
          if (!definedLimits.has(target)) {
            issues.push({
              id: `erc-valve-nolim-${comp.id}-${name}`,
              severity: 'warning',
              code: 'ERC_MISSING_LIMIT_TAG',
              title: `Roller "${target}" on "${comp.label}" not found`,
              detail: `No cylinder distance rule defines limit switch "${target}".`,
              compId: comp.id,
            });
          }
        }
      }

      // Open working ports (1, 2, 4) that are neither connected nor plugged
      const ports = getComponentPorts(comp);
      for (const p of ports) {
        if (p.kind !== 'power') continue;
        const term = rv.portTerminators[p.id] ?? 'none';
        if (term === 'none' && !connectedPorts.has(portKey(comp.id, p.id))) {
          issues.push({
            id: `erc-open-port-${comp.id}-${p.id}`,
            severity: 'warning',
            code: 'ERC_OPEN_PNEU_PORT',
            title: `Open working port ${p.id} on "${comp.label}"`,
            detail: `Port ${p.id} is unconnected and has no plug/exhaust terminator.`,
            compId: comp.id,
          });
        }
      }
    }

    // 3c. Electrical contact / proximity sensor with unknown linkTag
    if (
      comp.type === 'elec-contact' ||
      comp.type === 'elec-changeover' ||
      comp.type === 'elec-proximity'
    ) {
      const tag = comp.config.linkTag?.trim();
      if (tag && !definedLimits.has(tag) && !definedRelays.has(tag)) {
        issues.push({
          id: `erc-contact-tag-${comp.id}`,
          severity: 'warning',
          code: 'ERC_MISSING_LINK_TAG',
          title: `Contact "${comp.label}" references unknown tag "${tag}"`,
          detail: `Tag "${tag}" does not match any cylinder limit switch, relay, timer, or counter.`,
          compId: comp.id,
        });
      }
    }

    // 3d. Floating electrical loads (A1/A2 or X1/X2 unconnected)
    if (
      comp.type === 'elec-relay' ||
      comp.type === 'elec-solenoid' ||
      comp.type === 'elec-timer' ||
      comp.type === 'elec-counter' ||
      comp.type === 'elec-lamp' ||
      comp.type === 'elec-buzzer'
    ) {
      const ports = getComponentPorts(comp);
      const p1 = ports[0];
      const p2 = ports[1];
      if (
        p1 &&
        p2 &&
        (!connectedPorts.has(portKey(comp.id, p1.id)) ||
          !connectedPorts.has(portKey(comp.id, p2.id)))
      ) {
        issues.push({
          id: `erc-float-load-${comp.id}`,
          severity: 'warning',
          code: 'ERC_FLOATING_COIL',
          title: `Unwired terminal on "${comp.label}"`,
          detail: `Both ${p1.label} and ${p2.label} must be connected (+24V path and 0V return) for "${comp.label}" to energize.`,
          compId: comp.id,
        });
      }
    }

    // 3e. Active injected faults
    if (comp.fault && comp.fault !== 'none') {
      issues.push({
        id: `erc-fault-${comp.id}`,
        severity: 'warning',
        code: 'ERC_INJECTED_FAULT',
        title: `Injected fault (${comp.fault}) on "${comp.label}"`,
        detail: `Component "${comp.label}" currently has an active fault simulation mode.`,
        compId: comp.id,
      });
    }
  }

  // 4. Pipe leak faults
  for (const cn of circuit.connections) {
    if (cn.faultLeak) {
      issues.push({
        id: `erc-pipe-leak-${cn.id}`,
        severity: 'warning',
        code: 'ERC_PIPE_LEAK',
        title: `Injected pipe leak (${cn.fromComp}:${cn.fromPort} ↔ ${cn.toComp}:${cn.toPort})`,
        detail: 'This pneumatic line is simulating a pressure leak fault.',
      });
    }
  }

  // 5. Live Signal Conflict root-cause diagnostics
  if (simState && simState.conflicts.length > 0) {
    for (const cid of simState.conflicts) {
      const comp = circuit.components.find((c) => c.id === cid);
      if (!comp) continue;
      const rv = resolveValveConfig(comp);
      const leftPortId = rv.body === '2/2' || rv.body === '3/2' ? '12' : '14';
      const rightPortId = rv.body === '2/2' || rv.body === '3/2' ? '10' : '12';
      const pL = simState.portPressures[portKey(comp.id, leftPortId)] ?? 0;
      const pR = simState.portPressures[portKey(comp.id, rightPortId)] ?? 0;
      const leftReason =
        pL >= 1.8
          ? `Left pilot (${leftPortId}) at ${pL.toFixed(1)} bar`
          : rv.left.solenoidLabel && simState.activeSolenoids?.[rv.left.solenoidLabel]
            ? `Left solenoid (${rv.left.solenoidLabel}) ON`
            : 'Left actuator active';
      const rightReason =
        pR >= 1.8
          ? `Right pilot (${rightPortId}) at ${pR.toFixed(1)} bar`
          : rv.right.solenoidLabel && simState.activeSolenoids?.[rv.right.solenoidLabel]
            ? `Right solenoid (${rv.right.solenoidLabel}) ON`
            : 'Right actuator active';
      issues.push({
        id: `erc-conflict-${cid}`,
        severity: 'error',
        code: 'ERC_SIGNAL_CONFLICT',
        title: `Signal Conflict on "${comp.label}"`,
        detail: `${leftReason} AND ${rightReason} simultaneously! Use Cascade group lines, an idle-roller, or clear the opposing pilot.`,
        compId: cid,
      });
    }
  }

  // Sort errors first, then warnings
  issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
  return issues;
}
