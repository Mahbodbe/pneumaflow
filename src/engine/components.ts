import type { CircuitComponent, ComponentConfig, ComponentType, PortDef } from './types';
import { getActiveValvePorts, isDirectionalValve } from './valveConfig';

export interface ComponentSpec {
  type: ComponentType;
  name: string;
  shortName: string;
  width: number;
  height: number;
  ports: PortDef[];
  defaultConfig: ComponentConfig;
}

export const COMPONENT_SPECS: Record<ComponentType, ComponentSpec> = {
  'air-source': {
    type: 'air-source',
    name: 'Air Supply (6 bar)',
    shortName: 'Source',
    width: 48,
    height: 48,
    ports: [{ id: '1', label: '1', dx: 0, dy: -22, kind: 'power' }],
    defaultConfig: { supplyBar: 6 },
  },
  'valve-32': {
    type: 'valve-32',
    name: '3/2-Way Valve',
    shortName: '3/2',
    width: 92,
    height: 56,
    ports: [
      { id: '2', label: '2', dx: 0, dy: -26, kind: 'power' },
      { id: '1', label: '1', dx: 12, dy: 26, kind: 'power' },
      { id: '3', label: '3', dx: -12, dy: 26, kind: 'exhaust' },
      { id: '12', label: '12', dx: -44, dy: 0, kind: 'pilot' },
    ],
    defaultConfig: {
      actuation32: 'pushbutton',
      normallyOpen: false,
      detent: false,
      rollerTarget: '',
    },
  },
  'valve-52': {
    type: 'valve-52',
    name: '5/2-Way Valve',
    shortName: '5/2',
    width: 112,
    height: 56,
    ports: [
      { id: '4', label: '4', dx: -16, dy: -26, kind: 'power' },
      { id: '2', label: '2', dx: 16, dy: -26, kind: 'power' },
      { id: '3', label: '3', dx: -20, dy: 26, kind: 'exhaust' },
      { id: '1', label: '1', dx: 0, dy: 26, kind: 'power' },
      { id: '5', label: '5', dx: 20, dy: 26, kind: 'exhaust' },
      { id: '14', label: '14', dx: -54, dy: 0, kind: 'pilot' },
      { id: '12', label: '12', dx: 54, dy: 0, kind: 'pilot' },
    ],
    defaultConfig: {
      actuation52: 'double-pilot',
    },
  },
  'flow-control': {
    type: 'flow-control',
    name: 'One-Way Flow Control',
    shortName: 'Throttle',
    width: 56,
    height: 56,
    ports: [
      { id: 'B', label: 'B', dx: 0, dy: -26, kind: 'power' },
      { id: 'A', label: 'A', dx: 0, dy: 26, kind: 'power' },
    ],
    defaultConfig: {
      opening: 0.25,
      throttleDir: 'B-to-A',
    },
  },
  'shuttle-or': {
    type: 'shuttle-or',
    name: 'Shuttle Valve (OR)',
    shortName: 'OR',
    width: 68,
    height: 48,
    ports: [
      { id: '1a', label: '1a', dx: -32, dy: 4, kind: 'power' },
      { id: '1b', label: '1b', dx: 32, dy: 4, kind: 'power' },
      { id: '2', label: '2', dx: 0, dy: -22, kind: 'power' },
    ],
    defaultConfig: {},
  },
  'twin-and': {
    type: 'twin-and',
    name: 'Two-Pressure Valve (AND)',
    shortName: 'AND',
    width: 68,
    height: 48,
    ports: [
      { id: '1a', label: '1a', dx: -32, dy: 4, kind: 'power' },
      { id: '1b', label: '1b', dx: 32, dy: 4, kind: 'power' },
      { id: '2', label: '2', dx: 0, dy: -22, kind: 'power' },
    ],
    defaultConfig: {},
  },
  'time-delay': {
    type: 'time-delay',
    name: 'Time Delay Valve',
    shortName: 'Timer',
    width: 96,
    height: 68,
    ports: [
      { id: '2', label: '2', dx: 0, dy: -30, kind: 'power' },
      { id: '1', label: '1', dx: 12, dy: 30, kind: 'power' },
      { id: '3', label: '3', dx: -12, dy: 30, kind: 'exhaust' },
      { id: '12', label: '12', dx: -46, dy: 6, kind: 'pilot' },
    ],
    defaultConfig: {
      delaySeconds: 2.0,
      normallyOpen: false,
    },
  },
  'quick-exhaust': {
    type: 'quick-exhaust',
    name: 'Quick Exhaust Valve',
    shortName: 'QEV',
    width: 68,
    height: 52,
    ports: [
      { id: '1', label: '1', dx: -32, dy: 0, kind: 'power' },
      { id: '2', label: '2', dx: 0, dy: -24, kind: 'power' },
      { id: '3', label: '3', dx: 0, dy: 24, kind: 'exhaust' },
    ],
    defaultConfig: {},
  },
  'sequence-valve': {
    type: 'sequence-valve',
    name: 'Pressure Sequence Valve',
    shortName: 'Seq',
    width: 96,
    height: 68,
    ports: [
      { id: '2', label: '2', dx: 0, dy: -30, kind: 'power' },
      { id: '1', label: '1', dx: 12, dy: 30, kind: 'power' },
      { id: '3', label: '3', dx: -12, dy: 30, kind: 'exhaust' },
      { id: '12', label: '12', dx: -46, dy: 6, kind: 'pilot' },
    ],
    defaultConfig: {
      thresholdBar: 4.5,
    },
  },
  'pressure-gauge': {
    type: 'pressure-gauge',
    name: 'Pressure Gauge',
    shortName: 'Gauge',
    width: 48,
    height: 54,
    ports: [{ id: '1', label: '1', dx: 0, dy: 24, kind: 'power' }],
    defaultConfig: {},
  },
  'cylinder-da': {
    type: 'cylinder-da',
    name: 'Double-Acting Cylinder',
    shortName: 'Cyl DA',
    width: 156,
    height: 58,
    ports: [
      { id: 'A', label: 'A', dx: -52, dy: 26, kind: 'power' },
      { id: 'B', label: 'B', dx: 24, dy: 26, kind: 'power' },
    ],
    defaultConfig: {
      strokeLabel: 'A',
      limitStart: 'a0',
      limitEnd: 'a1',
    },
  },
  'elec-24v': {
    type: 'elec-24v',
    name: '+24V DC Supply',
    shortName: '+24V',
    width: 44,
    height: 40,
    ports: [{ id: 'out', label: '+24V', dx: 0, dy: 18, kind: 'electric' }],
    defaultConfig: {},
  },
  'elec-0v': {
    type: 'elec-0v',
    name: '0V Ground',
    shortName: '0V',
    width: 44,
    height: 40,
    ports: [{ id: 'in', label: '0V', dx: 0, dy: -18, kind: 'electric' }],
    defaultConfig: {},
  },
  'elec-switch': {
    type: 'elec-switch',
    name: 'Pushbutton (NO/NC)',
    shortName: 'S1',
    width: 56,
    height: 56,
    ports: [
      { id: 'top', label: '3', dx: 0, dy: -24, kind: 'electric' },
      { id: 'bot', label: '4', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      contactType: 'NO',
      detent: false,
    },
  },
  'elec-estop': {
    type: 'elec-estop',
    name: 'Emergency Stop (NC)',
    shortName: 'E-Stop',
    width: 60,
    height: 56,
    ports: [
      { id: 'top', label: '1', dx: 0, dy: -24, kind: 'electric' },
      { id: 'bot', label: '2', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      contactType: 'NC',
      detent: true,
    },
  },
  'elec-contact': {
    type: 'elec-contact',
    name: 'Relay / Limit Contact',
    shortName: 'K1',
    width: 56,
    height: 56,
    ports: [
      { id: 'top', label: '13', dx: 0, dy: -24, kind: 'electric' },
      { id: 'bot', label: '14', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      contactType: 'NO',
      linkTag: 'K1',
    },
  },
  'elec-relay': {
    type: 'elec-relay',
    name: 'Relay Coil (K)',
    shortName: 'K1',
    width: 56,
    height: 52,
    ports: [
      { id: 'A1', label: 'A1', dx: 0, dy: -22, kind: 'electric' },
      { id: 'A2', label: 'A2', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {
      coilTag: 'K1',
    },
  },
  'elec-solenoid': {
    type: 'elec-solenoid',
    name: 'Valve Solenoid (Y)',
    shortName: 'Y1',
    width: 56,
    height: 52,
    ports: [
      { id: 'A1', label: 'A1', dx: 0, dy: -22, kind: 'electric' },
      { id: 'A2', label: 'A2', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {
      coilTag: 'Y1',
    },
  },
  'elec-timer': {
    type: 'elec-timer',
    name: 'Timer Relay (TON/TOF)',
    shortName: 'T1',
    width: 64,
    height: 54,
    ports: [
      { id: 'A1', label: 'A1', dx: 0, dy: -24, kind: 'electric' },
      { id: 'A2', label: 'A2', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      coilTag: 'T1',
      timerMode: 'TON',
      delaySeconds: 2.0,
    },
  },
  'elec-counter': {
    type: 'elec-counter',
    name: 'Counter Relay (C)',
    shortName: 'C1',
    width: 68,
    height: 56,
    ports: [
      { id: 'A1', label: 'A1 (Cnt)', dx: -14, dy: -24, kind: 'electric' },
      { id: 'R1', label: 'R1 (Rst)', dx: 14, dy: -24, kind: 'electric' },
      { id: 'A2', label: 'A2 (0V)', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      coilTag: 'C1',
      counterPreset: 3,
    },
  },
  'elec-lamp': {
    type: 'elec-lamp',
    name: 'Indicator Lamp (H)',
    shortName: 'H1',
    width: 52,
    height: 52,
    ports: [
      { id: 'X1', label: 'X1', dx: 0, dy: -22, kind: 'electric' },
      { id: 'X2', label: 'X2', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {
      lampColor: 'green',
    },
  },
  'text-note': {
    type: 'text-note',
    name: 'Text Label / Note',
    shortName: 'Note',
    width: 110,
    height: 28,
    ports: [],
    defaultConfig: {
      noteText: 'Group I',
      fontSize: 13,
    },
  },
};

export function isElectricComponent(type: ComponentType): boolean {
  return type.startsWith('elec-');
}

export function portKey(compId: string, portId: string): string {
  return `${compId}:${portId}`;
}

export function getComponentPorts(
  comp: Pick<CircuitComponent, 'type' | 'config'>
): PortDef[] {
  if (isDirectionalValve(comp.type)) {
    return getActiveValvePorts(comp);
  }
  if (comp.type === 'cylinder-da' && comp.config.cylinderKind === 'single-acting') {
    return [{ id: 'A', label: 'A', dx: -52, dy: 26, kind: 'power' }];
  }
  return COMPONENT_SPECS[comp.type].ports;
}

export function rotateLocalPoint(
  dx: number,
  dy: number,
  rotation: number = 0
): { dx: number; dy: number } {
  const r = ((rotation % 360) + 360) % 360;
  if (r === 90) return { dx: -dy, dy: dx };
  if (r === 180) return { dx: -dx, dy: -dy };
  if (r === 270) return { dx: dy, dy: -dx };
  return { dx, dy };
}

export function getPortWorldPos(
  comp: Pick<CircuitComponent, 'type' | 'config' | 'x' | 'y' | 'rotation'>,
  portId: string
): { x: number; y: number } | null {
  const ports = getComponentPorts(comp);
  const port = ports.find((p) => p.id === portId);
  if (!port) return null;
  const rot = rotateLocalPoint(port.dx, port.dy, comp.rotation ?? 0);
  return { x: comp.x + rot.dx, y: comp.y + rot.dy };
}
