export type ComponentType =
  | 'air-source'
  | 'air-frl'
  | 'pressure-regulator'
  | 'air-reservoir'
  | 'pneumatic-tee'
  | 'valve-32'
  | 'valve-52'
  | 'flow-control'
  | 'throttle-valve'
  | 'check-valve'
  | 'quick-exhaust'
  | 'sequence-valve'
  | 'shuttle-or'
  | 'twin-and'
  | 'time-delay'
  | 'pressure-gauge'
  | 'flow-meter'
  | 'cylinder-da'
  | 'air-motor'
  | 'vacuum-gen'
  | 'elec-24v'
  | 'elec-0v'
  | 'elec-junction'
  | 'elec-switch'
  | 'elec-estop'
  | 'elec-contact'
  | 'elec-changeover'
  | 'elec-proximity'
  | 'elec-relay'
  | 'elec-solenoid'
  | 'elec-timer'
  | 'elec-counter'
  | 'elec-lamp'
  | 'elec-buzzer'
  | 'elec-pressure-switch'
  | 'elec-analog-pressure'
  | 'elec-analog-position'
  | 'elec-voltmeter'
  | 'elec-ammeter'
  | 'logic-gate'
  | 'logic-rs'
  | 'logic-clock'
  | 'grafcet-step'
  | 'grafcet-transition'
  | 'grafcet-action'
  | 'plc-s7-1200'
  | 'text-note';

export type ContactType = 'NO' | 'NC';
export type TimerMode = 'TON' | 'TOF';
export type LampColor = 'green' | 'red' | 'amber' | 'blue';
export type SensorKind = 'magnetic' | 'inductive' | 'capacitive' | 'optical';
export type LogicGateKind = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR';
export type RotationDeg = 0 | 90 | 180 | 270;
export type FaultKind = 'none' | 'leak' | 'stuck' | 'blocked-exhaust' | 'open-coil';

export type PlcLanguage = 'LAD' | 'SCL';
export type PlcModelId = 'logo-8' | 's7-1212c' | 's7-1214c' | 's7-1511c';
export type PlcContactKind = 'NO' | 'NC' | 'P_TRIG' | 'CMP_GT' | 'CMP_GE' | 'CMP_LT' | 'CMP_LE';
export type PlcCoilKind = 'OUT' | 'SET' | 'RESET' | 'TON' | 'TOF' | 'CTU';

export type HmiWidgetKind = 'button' | 'toggle' | 'lamp' | 'gauge' | 'bar' | 'counter';

export interface HmiWidget {
  id: string;
  kind: HmiWidgetKind;
  label: string;
  tag: string; // e.g. 'Start', '%M0.0', '%Q0.0', '%IW64', 'T1', 'C1'
  color?: 'green' | 'red' | 'amber' | 'blue';
  min?: number;
  max?: number;
  unit?: string;
}

export interface PlcTag {
  name: string;
  address: string; // e.g. '%I0.0', '%Q0.0', '%M0.0', '%IW64'
  comment?: string;
}

export interface PlcLadderElement {
  id: string;
  kind: PlcContactKind;
  operand: string; // tag name or direct address
  compareValue?: number; // threshold for CMP_GT / CMP_GE / CMP_LT / CMP_LE
}

export interface PlcLadderNetwork {
  id: string;
  title: string;
  branches: PlcLadderElement[][];
  coilKind: PlcCoilKind;
  coilOperand: string;
  preset?: number; // seconds for TON/TOF, count for CTU
  resetOperand?: string; // optional reset for CTU
}

export interface PlcProgram {
  model?: PlcModelId;
  language: PlcLanguage;
  tags: PlcTag[];
  networks: PlcLadderNetwork[];
  sclCode: string;
  /** PLCSIM-style forced bits (%I0.0, %Q0.0, %M0.0) from Watch & Force Table */
  forcedBits?: Record<string, boolean>;
  /** KTP700 HMI momentary/toggle writes to %M memory bits (never forces physical %I) */
  hmiBits?: Record<string, boolean>;
  /** Configured Siemens KTP700 Touch HMI screen widgets */
  hmiWidgets?: HmiWidget[];
}

export interface PlcRuntimeState {
  inputs: Record<string, boolean>;
  outputs: Record<string, boolean>;
  memory: Record<string, boolean>;
  analogInputs: Record<string, number>; // '%IW64', '%IW66' (0..27648)
  reals: Record<string, number>; // SCL numeric variables (e.g. from SCALE_X)
  timers: Record<string, { q: boolean; et: number; pt: number }>;
  counters: Record<string, { q: boolean; cv: number; pv: number; cuPrev: boolean }>;
  edges: Record<string, boolean>;
  networkPower: Record<string, { out: boolean; branchPower: boolean[] }>;
  sclError?: string;
}

export type CylinderKind = 'double-acting' | 'single-acting' | 'single-acting-ret';

export interface CylinderLimitSwitch {
  label: string;
  pos: number; // 0 to 100 (%)
}

export type Valve32Actuation = 'pushbutton' | 'roller' | 'pilot';
export type Valve52Actuation = 'double-pilot' | 'single-pilot';
export type ThrottleDirection = 'A-to-B' | 'B-to-A';

export type ValveBodyKind = '2/2' | '3/2' | '4/2' | '5/2' | '5/3';
export type Valve53Center = 'closed' | 'exhaust' | 'pressure';
export type PortTerminator = 'none' | 'exhaust' | 'silencer' | 'plugged';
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
  // air-source / FRL / regulator / reservoir
  supplyBar?: number;
  regulatedBar?: number;
  tankVolume?: number;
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
  portTerminators?: Record<string, PortTerminator>;
  // flow-control
  opening?: number; // 0.05 to 1.0
  throttleDir?: ThrottleDirection;
  // time-delay & sequence-valve
  delaySeconds?: number; // 0.2 to 10.0
  thresholdBar?: number; // 1.0 to 9.0 bar for sequence-valve
  // cylinder-da / configurable cylinder
  cylinderKind?: CylinderKind;
  springReturn?: boolean; // default true for single-acting; false = external load return
  throughRod?: boolean; // double-ended piston rod (equal areas)
  cushioning?: boolean;
  loadBar?: number; // opposing external load (-3..+3 bar-eq)
  initialPosition?: number; // 0..1
  strokeLabel?: string; // e.g. 'A'
  limitStart?: string; // legacy e.g. 'a0'
  limitEnd?: string; // legacy e.g. 'a1'
  limitSwitches?: CylinderLimitSwitch[];
  // electro-pneumatics (24V / 0V)
  contactType?: ContactType; // 'NO' | 'NC'
  linkTag?: string; // e.g. 'K1', 'a1', 'T1', 'C1' for elec-contact
  coilTag?: string; // e.g. 'K1' for elec-relay, 'Y1' for elec-solenoid, 'T1' for elec-timer, 'C1' for elec-counter
  timerMode?: TimerMode; // 'TON' (On-Delay) | 'TOF' (Off-Delay)
  counterPreset?: number; // target pulse count for elec-counter
  lampColor?: LampColor; // 'green' | 'red' | 'amber' | 'blue' for elec-lamp
  sensorKind?: SensorKind; // proximity sensor subtype
  // digital logic
  gateKind?: LogicGateKind;
  periodSeconds?: number; // clock generator period
  // GRAFCET (IEC 60848)
  initialStep?: boolean;
  condition?: string; // e.g. 'a1', 'Start & a0', 't>1.5'
  actionTag?: string; // e.g. 'Y1', 'K1'
  // Embedded S7-1200 PLC (TIA Portal LAD / SCL)
  plcProgram?: PlcProgram;
  // canvas annotation
  noteText?: string;
  fontSize?: number;
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  x: number;
  y: number;
  rotation?: RotationDeg;
  flipX?: boolean;
  flipY?: boolean;
  fault?: FaultKind;
  config: ComponentConfig;
}

export interface Connection {
  id: string;
  fromComp: string;
  fromPort: string;
  toComp: string;
  toPort: string;
  midOffset?: number;
  waypoints?: Array<{ x: number; y: number }>;
  faultLeak?: boolean;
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
  // Time-delay / electrical timer state
  timerProgress?: number;
  timerElapsed?: number;
  // Electrical counter state
  counterValue?: number;
  prevCountInput?: boolean;
  // Electrical coil/contact energized state & digital logic output
  energized?: boolean;
  coilPowered?: boolean;
  logicOut?: boolean;
  // Pneumatic & electrical auxiliary runtime telemetry
  flowLpm?: number;
  motorAngle?: number;
  motorRpm?: number;
  tankPressure?: number;
  voltage?: number;
  currentMa?: number;
  analogRaw?: number; // 0..27648 (Siemens S7 analog integer)
  analogEng?: number; // Engineering value (bar or %)
  // Embedded S7-1200 PLC runtime state
  plcRuntime?: PlcRuntimeState;
}

export interface HistorySample {
  t: number;
  positions: Record<string, number>;
  pressures?: Record<string, number>;
  signals?: Record<string, boolean>;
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
