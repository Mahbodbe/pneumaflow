import type { ComponentConfig, ComponentType, PortDef } from './types';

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
};

export function portKey(compId: string, portId: string): string {
  return `${compId}:${portId}`;
}

export function getPortWorldPos(
  comp: { type: ComponentType; x: number; y: number },
  portId: string
): { x: number; y: number } | null {
  const spec = COMPONENT_SPECS[comp.type];
  const port = spec.ports.find((p) => p.id === portId);
  if (!port) return null;
  return { x: comp.x + port.dx, y: comp.y + port.dy };
}
