export type ComponentType =
  | 'air-source'
  | 'valve-32'
  | 'valve-52'
  | 'flow-control'
  | 'shuttle-or'
  | 'twin-and'
  | 'time-delay'
  | 'quick-exhaust'
  | 'pressure-gauge'
  | 'cylinder-da'
  | 'elec-24v'
  | 'elec-0v'
  | 'elec-switch'
  | 'elec-contact'
  | 'elec-relay'
  | 'elec-solenoid';

export type ContactType = 'NO' | 'NC';

export type CylinderKind = 'double-acting' | 'single-acting';

export interface CylinderLimitSwitch {
  label: string;
  pos: number; // 0 to 100 (%)
}

export type Valve32Actuation = 'pushbutton' | 'roller' | 'pilot';
export type Valve52Actuation = 'double-pilot' | 'single-pilot';
export type ThrottleDirection = 'A-to-B' | 'B-to-A';

export type ValveBodyKind = '2/2' | '3/2' | '4/2' | '5/2' | '5/3';
export type Valve53Center = 'closed' | 'exhaust' | 'pressure';
export type ManualActuationKind = 'none' | 'pushbutton' | 'detent-button' | 'lever' | 'pedal';
export type MechanicalActuationKind = 'none' | 'roller' | 'idle-roller' | 'plunger';
export type PneumaticElectricKind = 'none' | 'pilot' | 'solenoid';

export interface ValveSideConfig {
  manual: ManualActuationKind;
  mechanical: MechanicalActuationKind;
  pneumaticElectric: PneumaticElectricKind;
  springReturn: boolean;
  rollerTarget?: string;
  solenoidLabel?: string;
}

export interface PortDef {
  id: string;
  label: string;
  dx: number;
  dy: number;
  kind: 'power' | 'pilot' | 'exhaust' | 'electric';
}

export interface ComponentConfig {
  // air-source
  supplyBar?: number;
  // legacy valve-32 / valve-52 fields (kept for full backwards compatibility)
  actuation32?: Valve32Actuation;
  normallyOpen?: boolean;
  detent?: boolean;
  rollerTarget?: string; // e.g. 'a0', 'a1'
  actuation52?: Valve52Actuation;
  // FluidSIM-style configurable directional valve fields
  valveBody?: ValveBodyKind;
  centerType?: Valve53Center;
  leftActuation?: ValveSideConfig;
  rightActuation?: ValveSideConfig;
  // flow-control
  opening?: number; // 0.05 to 1.0
  throttleDir?: ThrottleDirection;
  // time-delay
  delaySeconds?: number; // 0.2 to 10.0
  // cylinder-da / configurable cylinder
  cylinderKind?: CylinderKind;
  cushioning?: boolean;
  loadBar?: number; // opposing external load (-3..+3 bar-eq)
  initialPosition?: number; // 0..1
  strokeLabel?: string; // e.g. 'A'
  limitStart?: string; // legacy e.g. 'a0'
  limitEnd?: string; // legacy e.g. 'a1'
  limitSwitches?: CylinderLimitSwitch[];
  // electro-pneumatics (24V / 0V)
  contactType?: ContactType; // 'NO' | 'NC'
  linkTag?: string; // e.g. 'K1', 'a1' for elec-contact
  coilTag?: string; // e.g. 'K1' for elec-relay, 'Y1' for elec-solenoid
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
  // Valve state: 0 = resting (right box or 5/3 center), 1 = left box, 2 = right box (5/3)
  valvePos: 0 | 1 | 2;
  manualPressed: boolean;
  manualRightPressed?: boolean;
  rollerActive: boolean;
  rollerRightActive?: boolean;
  signalConflict: boolean;
  // Cylinder state
  position: number; // 0.0 (retracted) to 1.0 (extended)
  velocity: number; // units/s
  chamberA: number; // bar
  chamberB: number; // bar
  // Time-delay reservoir charge (0..1)
  timerProgress?: number;
  // Electrical coil/contact energized state
  energized?: boolean;
}

export interface HistorySample {
  t: number;
  positions: Record<string, number>;
}

export interface SimState {
  time: number;
  portPressures: Record<string, number>; // key: `${compId}:${portId}`
  energizedPorts?: Record<string, boolean>; // key: `${compId}:${portId}` for 24V electric ports
  compStates: Record<string, ComponentRuntimeState>;
  activeLimits: Record<string, boolean>; // e.g. { a0: true, a1: false }
  activeRelays?: Record<string, boolean>; // e.g. { K1: true }
  activeSolenoids?: Record<string, boolean>; // e.g. { Y1: true }
  conflicts: string[]; // component IDs with active signal conflict
  history: HistorySample[];
}
