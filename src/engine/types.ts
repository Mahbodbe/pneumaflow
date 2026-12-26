export type ComponentType =
  | 'air-source'
  | 'valve-32'
  | 'valve-52'
  | 'flow-control'
  | 'shuttle-or'
  | 'twin-and'
  | 'cylinder-da';

export type Valve32Actuation = 'pushbutton' | 'roller' | 'pilot';
export type Valve52Actuation = 'double-pilot' | 'single-pilot';
export type ThrottleDirection = 'A-to-B' | 'B-to-A';

export interface PortDef {
  id: string;
  label: string;
  dx: number;
  dy: number;
  kind: 'power' | 'pilot' | 'exhaust';
}

export interface ComponentConfig {
  // air-source
  supplyBar?: number;
  // valve-32
  actuation32?: Valve32Actuation;
  normallyOpen?: boolean;
  detent?: boolean;
  rollerTarget?: string; // e.g. 'a0', 'a1'
  // valve-52
  actuation52?: Valve52Actuation;
  // flow-control
  opening?: number; // 0.05 to 1.0
  throttleDir?: ThrottleDirection;
  // cylinder-da
  strokeLabel?: string; // e.g. 'A'
  limitStart?: string; // e.g. 'a0'
  limitEnd?: string; // e.g. 'a1'
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  x: number;
  y: number;
  config: ComponentConfig;
}

export interface Connection {
  id: string;
  fromComp: string;
  fromPort: string;
  toComp: string;
  toPort: string;
}

export interface Circuit {
  id: string;
  name: string;
  description: string;
  components: CircuitComponent[];
  connections: Connection[];
}

export interface ComponentRuntimeState {
  // Valve state: 0 = resting (right box), 1 = actuated (left box)
  valvePos: 0 | 1;
  manualPressed: boolean;
  rollerActive: boolean;
  signalConflict: boolean;
  // Cylinder state
  position: number; // 0.0 (retracted) to 1.0 (extended)
  velocity: number; // units/s
  chamberA: number; // bar
  chamberB: number; // bar
}

export interface HistorySample {
  t: number;
  positions: Record<string, number>;
}

export interface SimState {
  time: number;
  portPressures: Record<string, number>; // key: `${compId}:${portId}`
  compStates: Record<string, ComponentRuntimeState>;
  activeLimits: Record<string, boolean>; // e.g. { a0: true, a1: false }
  conflicts: string[]; // component IDs with active signal conflict
  history: HistorySample[];
}
