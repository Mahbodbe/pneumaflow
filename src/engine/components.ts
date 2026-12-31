import type { CircuitComponent, ComponentConfig, ComponentType, PortDef } from './types';
import { createDefaultPlcProgram, getPlcPorts } from './plcEngine';
import { getActiveValvePorts, getValveSpoolShiftX, isDirectionalValve } from './valveConfig';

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
  'air-frl': {
    type: 'air-frl',
    name: 'Air Service Unit (FRL)',
    shortName: 'FRL',
    width: 72,
    height: 48,
    ports: [
      { id: '1', label: '1', dx: -32, dy: 0, kind: 'power' },
      { id: '2', label: '2', dx: 32, dy: 0, kind: 'power' },
    ],
    defaultConfig: { regulatedBar: 6.0 },
  },
  'pressure-regulator': {
    type: 'pressure-regulator',
    name: 'Pressure Regulator',
    shortName: 'Reg',
    width: 64,
    height: 52,
    ports: [
      { id: '1', label: '1', dx: -28, dy: 0, kind: 'power' },
      { id: '2', label: '2', dx: 28, dy: 0, kind: 'power' },
    ],
    defaultConfig: { regulatedBar: 4.0 },
  },
  'air-reservoir': {
    type: 'air-reservoir',
    name: 'Air Reservoir (Tank)',
    shortName: 'Tank',
    width: 48,
    height: 60,
    ports: [{ id: '1', label: '1', dx: 0, dy: 24, kind: 'power' }],
    defaultConfig: { tankVolume: 1.5 },
  },
  'pneumatic-tee': {
    type: 'pneumatic-tee',
    name: 'Pneumatic T-Junction',
    shortName: 'Tee',
    width: 24,
    height: 24,
    ports: [{ id: 'p', label: 'T', dx: 0, dy: 0, kind: 'power' }],
    defaultConfig: {},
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
  'throttle-valve': {
    type: 'throttle-valve',
    name: 'Throttle Valve (2-Way)',
    shortName: 'Orifice',
    width: 48,
    height: 56,
    ports: [
      { id: 'B', label: 'B', dx: 0, dy: -24, kind: 'power' },
      { id: 'A', label: 'A', dx: 0, dy: 24, kind: 'power' },
    ],
    defaultConfig: {
      opening: 0.3,
    },
  },
  'check-valve': {
    type: 'check-valve',
    name: 'Check Valve (One-Way)',
    shortName: 'Check',
    width: 44,
    height: 54,
    ports: [
      { id: 'B', label: 'B', dx: 0, dy: -24, kind: 'power' },
      { id: 'A', label: 'A', dx: 0, dy: 24, kind: 'power' },
    ],
    defaultConfig: {},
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
  'flow-meter': {
    type: 'flow-meter',
    name: 'Flow Meter (L/min)',
    shortName: 'Flow',
    width: 56,
    height: 48,
    ports: [
      { id: '1', label: '1', dx: -24, dy: 0, kind: 'power' },
      { id: '2', label: '2', dx: 24, dy: 0, kind: 'power' },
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
  'air-motor': {
    type: 'air-motor',
    name: 'Air Motor (Rotary)',
    shortName: 'Motor',
    width: 60,
    height: 58,
    ports: [
      { id: 'A', label: 'A', dx: -18, dy: 24, kind: 'power' },
      { id: 'B', label: 'B', dx: 18, dy: 24, kind: 'power' },
    ],
    defaultConfig: {},
  },
  'vacuum-gen': {
    type: 'vacuum-gen',
    name: 'Vacuum Generator & Cup',
    shortName: 'Vac',
    width: 72,
    height: 62,
    ports: [
      { id: '1', label: '1', dx: -30, dy: -6, kind: 'power' },
      { id: '3', label: '3', dx: 30, dy: -6, kind: 'exhaust' },
    ],
    defaultConfig: {},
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
  'elec-junction': {
    type: 'elec-junction',
    name: 'Electrical Junction Dot',
    shortName: 'Dot',
    width: 24,
    height: 24,
    ports: [{ id: 'p', label: 'J', dx: 0, dy: 0, kind: 'electric' }],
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
  'elec-changeover': {
    type: 'elec-changeover',
    name: 'Changeover Contact (SPDT)',
    shortName: 'K1',
    width: 60,
    height: 58,
    ports: [
      { id: 'COM', label: '11', dx: 0, dy: -24, kind: 'electric' },
      { id: 'NC', label: '12', dx: -14, dy: 24, kind: 'electric' },
      { id: 'NO', label: '14', dx: 14, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      linkTag: 'K1',
    },
  },
  'elec-proximity': {
    type: 'elec-proximity',
    name: 'Proximity Sensor (3-Wire)',
    shortName: 'B1',
    width: 64,
    height: 58,
    ports: [
      { id: 'BN', label: '+24V', dx: -14, dy: -24, kind: 'electric' },
      { id: 'BU', label: '0V', dx: 14, dy: -24, kind: 'electric' },
      { id: 'BK', label: 'Out', dx: 0, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      linkTag: 'a1',
      sensorKind: 'magnetic',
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
  'elec-buzzer': {
    type: 'elec-buzzer',
    name: 'Buzzer / Horn (H)',
    shortName: 'H2',
    width: 56,
    height: 52,
    ports: [
      { id: 'X1', label: 'X1', dx: 0, dy: -22, kind: 'electric' },
      { id: 'X2', label: 'X2', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {},
  },
  'elec-pressure-switch': {
    type: 'elec-pressure-switch',
    name: 'Pressure Switch (P/E)',
    shortName: 'B1',
    width: 68,
    height: 56,
    ports: [
      { id: '1', label: '1', dx: -30, dy: 0, kind: 'power' },
      { id: 'top', label: '13', dx: 12, dy: -24, kind: 'electric' },
      { id: 'bot', label: '14', dx: 12, dy: 24, kind: 'electric' },
    ],
    defaultConfig: {
      thresholdBar: 4.0,
      contactType: 'NO',
    },
  },
  'elec-voltmeter': {
    type: 'elec-voltmeter',
    name: 'DC Voltmeter (0–24V)',
    shortName: 'V',
    width: 48,
    height: 54,
    ports: [
      { id: 'pos', label: '+', dx: 0, dy: -22, kind: 'electric' },
      { id: 'neg', label: '−', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {},
  },
  'elec-analog-pressure': {
    type: 'elec-analog-pressure',
    name: 'Analog Pressure Transmitter (0–10 bar)',
    shortName: 'PT (AI)',
    width: 64,
    height: 54,
    ports: [
      { id: '1', label: '1', dx: 0, dy: 24, kind: 'power' },
      { id: 'AO', label: '0-10V', dx: 28, dy: 0, kind: 'electric' },
    ],
    defaultConfig: {},
  },
  'elec-analog-position': {
    type: 'elec-analog-position',
    name: 'Linear Position Sensor (0–100%)',
    shortName: 'Pos (AI)',
    width: 68,
    height: 44,
    ports: [{ id: 'AO', label: '0-10V', dx: 30, dy: 0, kind: 'electric' }],
    defaultConfig: {
      linkTag: 'A',
    },
  },
  'elec-ammeter': {
    type: 'elec-ammeter',
    name: 'DC Ammeter (mA)',
    shortName: 'A',
    width: 48,
    height: 54,
    ports: [
      { id: 'in', label: '+', dx: 0, dy: -22, kind: 'electric' },
      { id: 'out', label: '−', dx: 0, dy: 22, kind: 'electric' },
    ],
    defaultConfig: {},
  },
  'logic-gate': {
    type: 'logic-gate',
    name: 'Logic Gate (AND/OR/NOT)',
    shortName: 'AND',
    width: 64,
    height: 48,
    ports: [
      { id: 'I1', label: 'I1', dx: -26, dy: -10, kind: 'electric' },
      { id: 'I2', label: 'I2', dx: -26, dy: 10, kind: 'electric' },
      { id: 'Q', label: 'Q', dx: 26, dy: 0, kind: 'electric' },
    ],
    defaultConfig: {
      gateKind: 'AND',
    },
  },
  'logic-rs': {
    type: 'logic-rs',
    name: 'RS Latching Relay',
    shortName: 'RS',
    width: 64,
    height: 48,
    ports: [
      { id: 'S', label: 'S', dx: -26, dy: -10, kind: 'electric' },
      { id: 'R', label: 'R', dx: -26, dy: 10, kind: 'electric' },
      { id: 'Q', label: 'Q', dx: 26, dy: 0, kind: 'electric' },
    ],
    defaultConfig: {},
  },
  'logic-clock': {
    type: 'logic-clock',
    name: 'Pulse / Clock Generator',
    shortName: 'CLK',
    width: 64,
    height: 48,
    ports: [{ id: 'Q', label: 'Q', dx: 26, dy: 0, kind: 'electric' }],
    defaultConfig: {
      periodSeconds: 2.0,
    },
  },
  'grafcet-step': {
    type: 'grafcet-step',
    name: 'GRAFCET Step (IEC 60848)',
    shortName: 'S0',
    width: 48,
    height: 48,
    ports: [
      { id: 'in', label: 'in', dx: 0, dy: -22, kind: 'electric' },
      { id: 'out', label: 'out', dx: 0, dy: 22, kind: 'electric' },
      { id: 'act', label: 'act', dx: 22, dy: 0, kind: 'electric' },
    ],
    defaultConfig: {
      initialStep: false,
    },
  },
  'grafcet-transition': {
    type: 'grafcet-transition',
    name: 'GRAFCET Transition',
    shortName: 'T1',
    width: 64,
    height: 44,
    ports: [
      { id: 'in', label: 'in', dx: 0, dy: -20, kind: 'electric' },
      { id: 'out', label: 'out', dx: 0, dy: 20, kind: 'electric' },
    ],
    defaultConfig: {
      condition: 'a1',
    },
  },
  'grafcet-action': {
    type: 'grafcet-action',
    name: 'GRAFCET Action',
    shortName: 'Y1',
    width: 82,
    height: 36,
    ports: [{ id: 'in', label: 'in', dx: -38, dy: 0, kind: 'electric' }],
    defaultConfig: {
      actionTag: 'Y1',
    },
  },
  'plc-s7-1200': {
    type: 'plc-s7-1200',
    name: 'SIMATIC S7-1200 PLC (TIA Portal)',
    shortName: 'PLC S7-1200',
    width: 196,
    height: 112,
    ports: [
      { id: 'I0.0', label: 'I0.0', dx: -70, dy: -56, kind: 'electric' },
      { id: 'I0.1', label: 'I0.1', dx: -50, dy: -56, kind: 'electric' },
      { id: 'I0.2', label: 'I0.2', dx: -30, dy: -56, kind: 'electric' },
      { id: 'I0.3', label: 'I0.3', dx: -10, dy: -56, kind: 'electric' },
      { id: 'I0.4', label: 'I0.4', dx: 10, dy: -56, kind: 'electric' },
      { id: 'I0.5', label: 'I0.5', dx: 30, dy: -56, kind: 'electric' },
      { id: 'I0.6', label: 'I0.6', dx: 50, dy: -56, kind: 'electric' },
      { id: 'I0.7', label: 'I0.7', dx: 70, dy: -56, kind: 'electric' },
      { id: 'Q0.0', label: 'Q0.0', dx: -70, dy: 56, kind: 'electric' },
      { id: 'Q0.1', label: 'Q0.1', dx: -50, dy: 56, kind: 'electric' },
      { id: 'Q0.2', label: 'Q0.2', dx: -30, dy: 56, kind: 'electric' },
      { id: 'Q0.3', label: 'Q0.3', dx: -10, dy: 56, kind: 'electric' },
      { id: 'Q0.4', label: 'Q0.4', dx: 10, dy: 56, kind: 'electric' },
      { id: 'Q0.5', label: 'Q0.5', dx: 30, dy: 56, kind: 'electric' },
      { id: 'Q0.6', label: 'Q0.6', dx: 50, dy: 56, kind: 'electric' },
      { id: 'Q0.7', label: 'Q0.7', dx: 70, dy: 56, kind: 'electric' },
    ],
    defaultConfig: {
      plcProgram: createDefaultPlcProgram(),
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
  return (
    type.startsWith('elec-') ||
    type.startsWith('logic-') ||
    type.startsWith('grafcet-') ||
    type.startsWith('plc-')
  );
}

export function isGrafcetComponent(type: ComponentType): boolean {
  return type.startsWith('grafcet-');
}

export function isElectricPort(
  comp: Pick<CircuitComponent, 'type' | 'config'>,
  portId: string
): boolean {
  const port = getComponentPorts(comp).find((p) => p.id === portId);
  return port ? port.kind === 'electric' : isElectricComponent(comp.type);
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
  if (comp.type === 'plc-s7-1200') {
    return getPlcPorts(comp.config.plcProgram?.model);
  }
  if (comp.type === 'cylinder-da') {
    if (comp.config.cylinderKind === 'single-acting') {
      return [{ id: 'A', label: 'A', dx: -52, dy: 26, kind: 'power' }];
    }
    if (comp.config.cylinderKind === 'single-acting-ret') {
      return [{ id: 'B', label: 'B', dx: 24, dy: 26, kind: 'power' }];
    }
  }
  if (comp.type === 'logic-gate' && comp.config.gateKind === 'NOT') {
    return [
      { id: 'I1', label: 'I1', dx: -26, dy: 0, kind: 'electric' },
      { id: 'Q', label: 'Q', dx: 26, dy: 0, kind: 'electric' },
    ];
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
  comp: Pick<CircuitComponent, 'type' | 'config' | 'x' | 'y' | 'rotation' | 'flipX' | 'flipY'>,
  portId: string,
  runtime?: { valvePos: 0 | 1 | 2 }
): { x: number; y: number } | null {
  const ports = getComponentPorts(comp);
  const port = ports.find((p) => p.id === portId);
  if (!port) return null;
  const localDx =
    port.kind === 'pilot' && runtime
      ? port.dx + getValveSpoolShiftX(comp, runtime)
      : port.dx;
  const fx = comp.flipX ? -localDx : localDx;
  const fy = comp.flipY ? -port.dy : port.dy;
  const rot = rotateLocalPoint(fx, fy, comp.rotation ?? 0);
  return { x: comp.x + rot.dx, y: comp.y + rot.dy };
}
