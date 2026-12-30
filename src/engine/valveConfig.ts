import type {
  CircuitComponent,
  ComponentConfig,
  PortDef,
  PortTerminator,
  Valve53Center,
  ValveBodyKind,
  ValveSideConfig,
} from './types';

export interface ResolvedValveConfig {
  body: ValveBodyKind;
  centerType: Valve53Center;
  normallyOpen: boolean;
  left: ValveSideConfig;
  right: ValveSideConfig;
  leftPilotPortId: '12' | '14';
  rightPilotPortId: '10' | '12';
  portTerminators: Record<string, PortTerminator>;
}

export function getDefaultPortTerminators(body: ValveBodyKind): Record<string, PortTerminator> {
  if (body === '2/2') return { '1': 'none', '2': 'none' };
  if (body === '3/2') return { '1': 'none', '2': 'none', '3': 'exhaust' };
  if (body === '4/2') return { '1': 'none', '2': 'none', '3': 'exhaust', '4': 'none' };
  return { '1': 'none', '2': 'none', '3': 'exhaust', '4': 'none', '5': 'exhaust' };
}

export function isDirectionalValve(type: CircuitComponent['type']): boolean {
  return type === 'valve-32' || type === 'valve-52';
}

export function resolveValveConfig(comp: Pick<CircuitComponent, 'type' | 'config'>): ResolvedValveConfig {
  const cfg = comp.config;
  const is52Default = comp.type === 'valve-52';
  const body: ValveBodyKind = cfg.valveBody ?? (is52Default ? '5/2' : '3/2');
  const centerType: Valve53Center = cfg.centerType ?? 'closed';
  const normallyOpen = Boolean(cfg.normallyOpen);

  let left: ValveSideConfig;
  let right: ValveSideConfig;

  if (cfg.leftActuation) {
    left = { ...cfg.leftActuation };
  } else if (comp.type === 'valve-32') {
    const act = cfg.actuation32 ?? 'pushbutton';
    left = {
      manual: act === 'pushbutton' ? (cfg.detent ? 'detent-button' : 'pushbutton') : 'none',
      mechanical: act === 'roller' ? 'roller' : 'none',
      pneumaticElectric: act === 'pilot' ? 'pilot' : 'none',
      springReturn: false,
      rollerTarget: cfg.rollerTarget ?? '',
      solenoidLabel: '',
    };
  } else {
    left = {
      manual: 'none',
      mechanical: 'none',
      pneumaticElectric: 'pilot',
      springReturn: false,
      rollerTarget: '',
      solenoidLabel: '',
    };
  }

  if (cfg.rightActuation) {
    right = { ...cfg.rightActuation };
  } else if (comp.type === 'valve-32') {
    right = {
      manual: 'none',
      mechanical: 'none',
      pneumaticElectric: 'none',
      springReturn: true,
      rollerTarget: '',
      solenoidLabel: '',
    };
  } else {
    const isSingle = (cfg.actuation52 ?? 'double-pilot') === 'single-pilot';
    right = {
      manual: 'none',
      mechanical: 'none',
      pneumaticElectric: isSingle ? 'none' : 'pilot',
      springReturn: isSingle,
      rollerTarget: '',
      solenoidLabel: '',
    };
  }

  // Keep pilot port ID backwards-compatible: valve-32 uses '12' on left, valve-52 uses '14' on left and '12' on right
  const leftPilotPortId: '12' | '14' = comp.type === 'valve-32' && (body === '2/2' || body === '3/2') ? '12' : '14';
  const rightPilotPortId: '10' | '12' = leftPilotPortId === '12' ? '10' : '12';

  const portTerminators: Record<string, PortTerminator> = {
    ...getDefaultPortTerminators(body),
    ...(cfg.portTerminators ?? {}),
  };

  return {
    body,
    centerType,
    normallyOpen,
    left,
    right,
    leftPilotPortId,
    rightPilotPortId,
    portTerminators,
  };
}

export type SideActuatorSlot = 'pneumaticElectric' | 'mechanical' | 'manual' | 'spring';

export function getSideActuatorSlots(side: ValveSideConfig): SideActuatorSlot[] {
  const slots: SideActuatorSlot[] = [];
  if (side.pneumaticElectric !== 'none') slots.push('pneumaticElectric');
  if (side.mechanical !== 'none') slots.push('mechanical');
  if (side.manual !== 'none') slots.push('manual');
  if (side.springReturn) slots.push('spring');
  return slots;
}

export function getSideSlotY(slotIndex: number, totalSlots: number): number {
  if (totalSlots <= 1) return 0;
  if (totalSlots === 2) return slotIndex === 0 ? -9 : 9;
  if (totalSlots === 3) return (slotIndex - 1) * 12;
  // 4 slots distributed evenly along valve edge [-18..+18]
  return -13.5 + slotIndex * 9;
}

export function getActiveValvePorts(comp: Pick<CircuitComponent, 'type' | 'config'>): PortDef[] {
  const rv = resolveValveConfig(comp);
  const ports: PortDef[] = [];
  const kindOf = (pid: string): 'power' | 'exhaust' =>
    rv.portTerminators[pid] === 'exhaust' || rv.portTerminators[pid] === 'silencer'
      ? 'exhaust'
      : 'power';

  // ISO 1219-1 / FluidSIM standard: all working ports attach strictly to the resting box
  // (right box for 2-position valves, center box for 5/3 valves).
  if (rv.body === '2/2') {
    ports.push(
      { id: '2', label: '2', dx: 16, dy: -26, kind: kindOf('2') },
      { id: '1', label: '1', dx: 16, dy: 26, kind: kindOf('1') }
    );
  } else if (rv.body === '3/2') {
    ports.push(
      { id: '2', label: '2', dx: 9, dy: -26, kind: kindOf('2') },
      { id: '1', label: '1', dx: 9, dy: 26, kind: kindOf('1') },
      { id: '3', label: '3', dx: 23, dy: 26, kind: kindOf('3') }
    );
  } else if (rv.body === '4/2') {
    ports.push(
      { id: '4', label: '4', dx: 12, dy: -26, kind: kindOf('4') },
      { id: '2', label: '2', dx: 28, dy: -26, kind: kindOf('2') },
      { id: '1', label: '1', dx: 12, dy: 26, kind: kindOf('1') },
      { id: '3', label: '3', dx: 28, dy: 26, kind: kindOf('3') }
    );
  } else if (rv.body === '5/2') {
    ports.push(
      { id: '4', label: '4', dx: 12, dy: -26, kind: kindOf('4') },
      { id: '2', label: '2', dx: 28, dy: -26, kind: kindOf('2') },
      { id: '5', label: '5', dx: 8, dy: 26, kind: kindOf('5') },
      { id: '1', label: '1', dx: 20, dy: 26, kind: kindOf('1') },
      { id: '3', label: '3', dx: 32, dy: 26, kind: kindOf('3') }
    );
  } else {
    // 5/3: center resting box [-19..19]
    ports.push(
      { id: '4', label: '4', dx: -8, dy: -26, kind: kindOf('4') },
      { id: '2', label: '2', dx: 8, dy: -26, kind: kindOf('2') },
      { id: '5', label: '5', dx: -12, dy: 26, kind: kindOf('5') },
      { id: '1', label: '1', dx: 0, dy: 26, kind: kindOf('1') },
      { id: '3', label: '3', dx: 12, dy: 26, kind: kindOf('3') }
    );
  }

  const pilotOffset = rv.body === '5/3' ? 72 : rv.body === '5/2' || rv.body === '4/2' ? 54 : 44;

  const leftSlots = getSideActuatorSlots(rv.left);
  const rightSlots = getSideActuatorSlots(rv.right);

  if (rv.left.pneumaticElectric === 'pilot') {
    const idx = leftSlots.indexOf('pneumaticElectric');
    ports.push({
      id: rv.leftPilotPortId,
      label: rv.leftPilotPortId,
      dx: -pilotOffset,
      dy: getSideSlotY(idx, leftSlots.length),
      kind: 'pilot',
    });
  }
  if (rv.right.pneumaticElectric === 'pilot') {
    const idx = rightSlots.indexOf('pneumaticElectric');
    ports.push({
      id: rv.rightPilotPortId,
      label: rv.rightPilotPortId,
      dx: pilotOffset,
      dy: getSideSlotY(idx, rightSlots.length),
      kind: 'pilot',
    });
  }

  return ports;
}

export function isDetentSide(side: ValveSideConfig): boolean {
  return side.manual === 'detent-button' || side.manual === 'lever';
}

export function hasManualSide(side: ValveSideConfig): boolean {
  return side.manual !== 'none';
}

export function applyValveConfigPatch(
  comp: Pick<CircuitComponent, 'type' | 'config'>,
  next: {
    body: ValveBodyKind;
    centerType: Valve53Center;
    normallyOpen: boolean;
    left: ValveSideConfig;
    right: ValveSideConfig;
    portTerminators: Record<string, PortTerminator>;
  }
): Partial<ComponentConfig> {
  const patch: Partial<ComponentConfig> = {
    valveBody: next.body,
    centerType: next.centerType,
    normallyOpen: next.normallyOpen,
    leftActuation: { ...next.left },
    rightActuation: { ...next.right },
    portTerminators: { ...next.portTerminators },
    // Sync legacy fields so existing code/inspectors remain consistent
    detent: isDetentSide(next.left),
    rollerTarget: next.left.rollerTarget ?? '',
  };
  if (comp.type === 'valve-32') {
    patch.actuation32 =
      next.left.mechanical !== 'none'
        ? 'roller'
        : next.left.pneumaticElectric === 'pilot'
          ? 'pilot'
          : 'pushbutton';
  } else if (comp.type === 'valve-52') {
    patch.actuation52 =
      next.right.pneumaticElectric === 'pilot' ? 'double-pilot' : 'single-pilot';
  }
  return patch;
}

/**
 * Horizontal local-space shift (px) of a directional valve's sliding spool body
 * so the active flow box aligns directly over the stationary working ports (1..5).
 */
export function getValveSpoolShiftX(
  comp: Pick<CircuitComponent, 'type' | 'config'>,
  runtime?: { valvePos: 0 | 1 | 2 }
): number {
  if (!runtime || !isDirectionalValve(comp.type)) return 0;
  const rv = resolveValveConfig(comp);
  const boxW =
    rv.body === '5/3' ? 38 : rv.body === '4/2' || rv.body === '5/2' ? 40 : 32;
  if (rv.body === '5/3') {
    return runtime.valvePos === 1 ? boxW : runtime.valvePos === 2 ? -boxW : 0;
  }
  return runtime.valvePos === 1 ? boxW : 0;
}
