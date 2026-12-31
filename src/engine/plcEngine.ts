import type { HmiWidget, PlcModelId, PlcProgram, PlcRuntimeState, PortDef } from './types';

export interface PlcModelSpec {
  id: PlcModelId;
  brand: string;
  name: string;
  shortName: string;
  inputs: string[];  // e.g. '%I0.0' ..
  outputs: string[]; // e.g. '%Q0.0' ..
  analogs: string[]; // e.g. '%IW64', '%IW66'
  width: number;
  height: number;
}

export const PLC_MODELS: Record<PlcModelId, PlcModelSpec> = {
  'logo-8': {
    id: 'logo-8',
    brand: 'SIEMENS',
    name: 'LOGO! 8 (8 DI / 4 DO)',
    shortName: 'LOGO! 8',
    inputs: ['%I0.0', '%I0.1', '%I0.2', '%I0.3', '%I0.4', '%I0.5', '%I0.6', '%I0.7'],
    outputs: ['%Q0.0', '%Q0.1', '%Q0.2', '%Q0.3'],
    analogs: [],
    width: 196,
    height: 112,
  },
  's7-1212c': {
    id: 's7-1212c',
    brand: 'SIEMENS',
    name: 'SIMATIC S7-1200 CPU 1212C (8 DI / 6 DO / 2 AI)',
    shortName: 'S7-1200 1212C',
    inputs: ['%I0.0', '%I0.1', '%I0.2', '%I0.3', '%I0.4', '%I0.5', '%I0.6', '%I0.7'],
    outputs: ['%Q0.0', '%Q0.1', '%Q0.2', '%Q0.3', '%Q0.4', '%Q0.5'],
    analogs: ['%IW64', '%IW66'],
    width: 220,
    height: 112,
  },
  's7-1214c': {
    id: 's7-1214c',
    brand: 'SIEMENS',
    name: 'SIMATIC S7-1200 CPU 1214C (8 DI / 8 DO / 2 AI)',
    shortName: 'S7-1200 1214C',
    inputs: ['%I0.0', '%I0.1', '%I0.2', '%I0.3', '%I0.4', '%I0.5', '%I0.6', '%I0.7'],
    outputs: ['%Q0.0', '%Q0.1', '%Q0.2', '%Q0.3', '%Q0.4', '%Q0.5', '%Q0.6', '%Q0.7'],
    analogs: ['%IW64', '%IW66'],
    width: 220,
    height: 112,
  },
  's7-1511c': {
    id: 's7-1511c',
    brand: 'SIEMENS',
    name: 'SIMATIC S7-1500 CPU 1511C (12 DI / 12 DO / 2 AI)',
    shortName: 'S7-1500 1511C',
    inputs: [
      '%I0.0', '%I0.1', '%I0.2', '%I0.3', '%I0.4', '%I0.5', '%I0.6', '%I0.7',
      '%I1.0', '%I1.1', '%I1.2', '%I1.3',
    ],
    outputs: [
      '%Q0.0', '%Q0.1', '%Q0.2', '%Q0.3', '%Q0.4', '%Q0.5', '%Q0.6', '%Q0.7',
      '%Q1.0', '%Q1.1', '%Q1.2', '%Q1.3',
    ],
    analogs: ['%IW64', '%IW66'],
    width: 276,
    height: 116,
  },
};

export const PLC_INPUT_ADDRS = [
  '%I0.0', '%I0.1', '%I0.2', '%I0.3', '%I0.4', '%I0.5', '%I0.6', '%I0.7',
  '%I1.0', '%I1.1', '%I1.2', '%I1.3',
] as const;

export const PLC_OUTPUT_ADDRS = [
  '%Q0.0', '%Q0.1', '%Q0.2', '%Q0.3', '%Q0.4', '%Q0.5', '%Q0.6', '%Q0.7',
  '%Q1.0', '%Q1.1', '%Q1.2', '%Q1.3',
] as const;

export const PLC_MEMORY_ADDRS = [
  '%M0.0', '%M0.1', '%M0.2', '%M0.3', '%M0.4', '%M0.5', '%M0.6', '%M0.7',
  '%M1.0', '%M1.1', '%M1.2', '%M1.3', '%M1.4', '%M1.5', '%M1.6', '%M1.7',
] as const;

export const PLC_ANALOG_ADDRS = ['%IW64', '%IW66'] as const;

export function getPlcModelSpec(model?: PlcModelId): PlcModelSpec {
  return PLC_MODELS[model ?? 's7-1214c'] ?? PLC_MODELS['s7-1214c'];
}

/**
 * Generates physical electrical ports for a PLC model.
 * Keeps I0.0..I0.7 and Q0.0..Q0.7 at exact (-70..+70, ±56) coords on S7-1214C
 * so existing schematics stay 100% aligned!
 */
export function getPlcPorts(model?: PlcModelId): PortDef[] {
  const spec = getPlcModelSpec(model);
  const ports: PortDef[] = [];
  const isWide = spec.id === 's7-1511c';
  const pitch = isWide ? 18 : 20;
  const startX = isWide ? -100 : -70;
  const halfH = spec.height / 2;

  spec.inputs.forEach((addr, i) => {
    const id = addr.slice(1);
    ports.push({
      id,
      label: id,
      dx: startX + i * pitch,
      dy: -halfH,
      kind: 'electric',
    });
  });

  spec.outputs.forEach((addr, i) => {
    const id = addr.slice(1);
    ports.push({
      id,
      label: id,
      dx: startX + i * pitch,
      dy: halfH,
      kind: 'electric',
    });
  });

  // Analog inputs (%IW64 = AI0, %IW66 = AI1) on right side
  const rightX = spec.width / 2;
  spec.analogs.forEach((addr, i) => {
    const id = i === 0 ? 'AI0' : 'AI1';
    ports.push({
      id,
      label: `${id} (${addr})`,
      dx: rightX,
      dy: i === 0 ? -16 : 16,
      kind: 'electric',
    });
  });

  return ports;
}

export function createDefaultHmiWidgets(): HmiWidget[] {
  return [
    { id: 'hmi-start', kind: 'button', label: 'Start (Pushbutton)', tag: 'HMI_Start', color: 'green' },
    { id: 'hmi-stop', kind: 'button', label: 'Stop (Pushbutton)', tag: 'HMI_Stop', color: 'red' },
    { id: 'hmi-y1', kind: 'lamp', label: 'Solenoid Y1', tag: 'Y1', color: 'green' },
    { id: 'hmi-y2', kind: 'lamp', label: 'Solenoid Y2', tag: 'Y2', color: 'amber' },
    { id: 'hmi-ai0', kind: 'gauge', label: 'AI0 (%IW64)', tag: '%IW64', min: 0, max: 10, unit: 'bar' },
    { id: 'hmi-ai1', kind: 'bar', label: 'AI1 (%IW66)', tag: '%IW66', min: 0, max: 100, unit: '%' },
  ];
}

export function createDefaultPlcProgram(model: PlcModelId = 's7-1214c'): PlcProgram {
  return {
    model,
    language: 'LAD',
    tags: [
      { name: 'Start', address: '%I0.0', comment: 'Physical Start Pushbutton (NO)' },
      { name: 'Stop', address: '%I0.1', comment: 'Physical Stop Pushbutton (NO)' },
      { name: 'a0', address: '%I0.2', comment: 'Cylinder A Retracted' },
      { name: 'a1', address: '%I0.3', comment: 'Cylinder A Extended' },
      { name: 'Y1', address: '%Q0.0', comment: 'Extend Solenoid Y1' },
      { name: 'Y2', address: '%Q0.1', comment: 'Retract Solenoid Y2' },
      { name: 'Run_Lamp', address: '%Q0.2', comment: 'Cycle Active Lamp' },
      { name: 'Cycle_Run', address: '%M0.0', comment: 'Latching Run Bit' },
      { name: 'HMI_Start', address: '%M0.1', comment: 'KTP700 HMI Start Button' },
      { name: 'HMI_Stop', address: '%M0.2', comment: 'KTP700 HMI Stop Button' },
      { name: 'P_Raw', address: '%IW64', comment: 'Analog Input 0 (0-27648)' },
    ],
    networks: [
      {
        id: 'nw-1',
        title: 'Latch Cycle Run (Physical S1 OR HMI_Start)',
        branches: [
          [
            { id: 'e1', kind: 'NO', operand: 'Start' },
            { id: 'e2', kind: 'NC', operand: 'Stop' },
            { id: 'e2b', kind: 'NC', operand: 'HMI_Stop' },
          ],
          [
            { id: 'e1h', kind: 'NO', operand: 'HMI_Start' },
            { id: 'e2h', kind: 'NC', operand: 'Stop' },
            { id: 'e2hb', kind: 'NC', operand: 'HMI_Stop' },
          ],
          [
            { id: 'e3', kind: 'NO', operand: 'Cycle_Run' },
            { id: 'e4', kind: 'NC', operand: 'Stop' },
            { id: 'e4b', kind: 'NC', operand: 'HMI_Stop' },
          ],
        ],
        coilKind: 'OUT',
        coilOperand: 'Cycle_Run',
      },
      {
        id: 'nw-2',
        title: 'Extend Cylinder A (Y1)',
        branches: [
          [
            { id: 'e5', kind: 'NO', operand: 'Cycle_Run' },
            { id: 'e6', kind: 'NO', operand: 'a0' },
          ],
        ],
        coilKind: 'SET',
        coilOperand: 'Y1',
      },
      {
        id: 'nw-3',
        title: 'Retract Cylinder A on a1',
        branches: [[{ id: 'e7', kind: 'NO', operand: 'a1' }]],
        coilKind: 'RESET',
        coilOperand: 'Y1',
      },
    ],
    sclCode: `// SIMATIC S7-1200 — Main [OB1] (SCL)
"Cycle_Run" := ("Start" OR "HMI_Start" OR "Cycle_Run") AND NOT "Stop" AND NOT "HMI_Stop";
"Run_Lamp" := "Cycle_Run";

IF "Cycle_Run" AND "a0" THEN
  "Y1" := TRUE;
  "Y2" := FALSE;
ELSIF "a1" THEN
  "Y1" := FALSE;
  "Y2" := TRUE;
END_IF;`,
    hmiWidgets: createDefaultHmiWidgets(),
  };
}

export function createInitialPlcRuntime(): PlcRuntimeState {
  const inputs: Record<string, boolean> = {};
  const outputs: Record<string, boolean> = {};
  const memory: Record<string, boolean> = {};
  for (const a of PLC_INPUT_ADDRS) inputs[a] = false;
  for (const a of PLC_OUTPUT_ADDRS) outputs[a] = false;
  for (const a of PLC_MEMORY_ADDRS) memory[a] = false;
  return {
    inputs,
    outputs,
    memory,
    analogInputs: { '%IW64': 0, '%IW66': 0 },
    reals: {},
    timers: {},
    counters: {},
    edges: {},
    networkPower: {},
  };
}

function normalizeAddr(raw: string): string {
  const s = raw.trim().replace(/^"|"$/g, '');
  if (/^[IQM]\d+\.\d+$/i.test(s)) return `%${s.toUpperCase()}`;
  if (/^%[IQM]\d+\.\d+$/i.test(s)) return s.toUpperCase();
  if (/^IW\d+$/i.test(s)) return `%${s.toUpperCase()}`;
  if (/^%IW\d+$/i.test(s)) return s.toUpperCase();
  return s;
}

function resolveOperand(raw: string, tagMap: Map<string, string>): string {
  const cleaned = raw.trim().replace(/^"|"$/g, '');
  if (!cleaned) return '';
  const direct = normalizeAddr(cleaned);
  if (direct.startsWith('%')) return direct;
  const mapped = tagMap.get(cleaned.toLowerCase());
  if (mapped) return normalizeAddr(mapped);
  return cleaned;
}

function readNumOperand(
  raw: string,
  tagMap: Map<string, string>,
  rt: PlcRuntimeState
): number {
  const trimmed = raw.trim();
  const num = Number(trimmed);
  if (trimmed !== '' && Number.isFinite(num)) return num;
  const key = resolveOperand(raw, tagMap);
  if (key.startsWith('%IW')) return rt.analogInputs[key] ?? 0;
  if (rt.reals[key] !== undefined) return rt.reals[key];
  if (rt.reals[trimmed.replace(/^"|"$/g, '')] !== undefined) {
    return rt.reals[trimmed.replace(/^"|"$/g, '')];
  }
  const base = key.replace(/\.(ET|CV)$/i, '');
  if (/\.ET$/i.test(key) && rt.timers[base]) return rt.timers[base].et;
  if (/\.CV$/i.test(key) && rt.counters[base]) return rt.counters[base].cv;
  return readBoolOperand(raw, tagMap, rt) ? 1 : 0;
}

function readBoolOperand(
  raw: string,
  tagMap: Map<string, string>,
  rt: PlcRuntimeState
): boolean {
  const key = resolveOperand(raw, tagMap);
  if (!key) return false;
  const upper = key.toUpperCase();
  if (upper === 'TRUE' || upper === '1') return true;
  if (upper === 'FALSE' || upper === '0') return false;
  if (key.startsWith('%I') && !key.startsWith('%IW')) return Boolean(rt.inputs[key]);
  if (key.startsWith('%Q')) return Boolean(rt.outputs[key]);
  if (key.startsWith('%M')) return Boolean(rt.memory[key]);
  if (key.startsWith('%IW')) return (rt.analogInputs[key] ?? 0) > 0;
  const base = key.replace(/\.Q$/i, '');
  if (rt.timers[base]) return Boolean(rt.timers[base].q);
  if (rt.counters[base]) return Boolean(rt.counters[base].q);
  return Boolean(rt.memory[key]);
}

function writeBoolOperand(
  raw: string,
  value: boolean,
  tagMap: Map<string, string>,
  rt: PlcRuntimeState
): void {
  const key = resolveOperand(raw, tagMap);
  if (!key) return;
  if (key.startsWith('%Q')) {
    rt.outputs[key] = value;
  } else if (key.startsWith('%M')) {
    rt.memory[key] = value;
  } else if (!key.startsWith('%I')) {
    rt.memory[key] = value;
  }
}

function evalTon(
  name: string,
  inVal: boolean,
  ptSeconds: number,
  dt: number,
  rt: PlcRuntimeState
): boolean {
  const pt = Math.max(0.05, ptSeconds);
  const prev = rt.timers[name] ?? { q: false, et: 0, pt };
  let et = prev.et;
  let q = false;
  if (inVal) {
    et = Math.min(pt, et + dt);
    q = et >= pt - 1e-6;
  } else {
    et = 0;
    q = false;
  }
  rt.timers[name] = { q, et, pt };
  return q;
}

function evalTof(
  name: string,
  inVal: boolean,
  ptSeconds: number,
  dt: number,
  rt: PlcRuntimeState
): boolean {
  const pt = Math.max(0.05, ptSeconds);
  const prev = rt.timers[name] ?? { q: false, et: pt, pt };
  let et = prev.et;
  let q = prev.q;
  if (inVal) {
    et = 0;
    q = true;
  } else if (q) {
    et = Math.min(pt, et + dt);
    q = et < pt - 1e-6;
  }
  rt.timers[name] = { q, et, pt };
  return q;
}

function evalCtu(
  name: string,
  cuVal: boolean,
  resetVal: boolean,
  pvCount: number,
  rt: PlcRuntimeState
): boolean {
  const pv = Math.max(1, Math.round(pvCount));
  const prev = rt.counters[name] ?? { q: false, cv: 0, pv, cuPrev: false };
  let cv = prev.cv;
  if (resetVal) {
    cv = 0;
  } else if (cuVal && !prev.cuPrev) {
    cv += 1;
  }
  const q = cv >= pv;
  rt.counters[name] = { q, cv, pv, cuPrev: cuVal };
  return q;
}

// ── SCL Interpreter (IEC 61131-3 + NORM_X / SCALE_X + Comparisons) ──

function parseDurationSeconds(raw: string): number {
  const s = raw.trim().toUpperCase();
  const msMatch = s.match(/^T#(\d+(?:\.\d+)?)MS$/);
  if (msMatch) return Number(msMatch[1]) / 1000;
  const sMatch = s.match(/^T#(\d+(?:\.\d+)?)S$/);
  if (sMatch) return Number(sMatch[1]);
  const num = Number(s);
  return Number.isFinite(num) ? num : 1.0;
}

/**
 * Evaluates numeric expressions including NORM_X(min, val, max),
 * SCALE_X(min, val, max), and basic arithmetic (+, -, *, /).
 */
function evalSclNumExpr(
  rawExpr: string,
  tagMap: Map<string, string>,
  rt: PlcRuntimeState
): number | null {
  let expr = rawExpr.trim();
  // Resolve NORM_X(a, b, c) and SCALE_X(a, b, c) from innermost outward
  for (let iter = 0; iter < 6; iter++) {
    const fnMatch = expr.match(/(NORM_X|SCALE_X)\s*\(([^()]+)\)/i);
    if (!fnMatch) break;
    const fnName = fnMatch[1].toUpperCase();
    const args = fnMatch[2].split(',').map((a) => {
      const v = evalSclNumExpr(a, tagMap, rt);
      return v ?? 0;
    });
    const [aMin = 0, aVal = 0, aMax = 1] = args;
    let res = 0;
    if (fnName === 'NORM_X') {
      res = Math.abs(aMax - aMin) > 1e-9 ? (aVal - aMin) / (aMax - aMin) : 0;
    } else {
      // SCALE_X(MIN, VALUE, MAX)
      res = aMin + aVal * (aMax - aMin);
    }
    expr = expr.slice(0, fnMatch.index) + String(res) + expr.slice((fnMatch.index ?? 0) + fnMatch[0].length);
  }

  // Only treat as numeric expression if it's a literal, %IW, real var, or arithmetic
  const isSimpleNum = /^-?\d+(?:\.\d+)?$/.test(expr);
  if (isSimpleNum) return Number(expr);

  const hasArith = /[+\-*/]/.test(expr) && !/\b(AND|OR|XOR|NOT|TRUE|FALSE)\b/i.test(expr);
  const key = resolveOperand(expr, tagMap);
  if (!hasArith) {
    if (key.startsWith('%IW') || rt.reals[key] !== undefined || /\.(ET|CV)$/i.test(key)) {
      return readNumOperand(expr, tagMap, rt);
    }
    return null;
  }

  // Simple left-to-right arithmetic tokenizer for +, -, *, /
  const replaced = expr.replace(/"[^"]+"|%IW\d+|[A-Za-z_][A-Za-z0-9_.]*/g, (tok) =>
    String(readNumOperand(tok, tagMap, rt))
  );
  if (!/^[\d.\s+\-*/()]+$/.test(replaced)) return null;
  try {
    // Safe arithmetic-only evaluation (only digits, dots, spaces, +-*/())
    const val = Function(`"use strict"; return (${replaced});`)() as number;
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

type SclToken =
  | { type: 'LP' | 'RP' | 'AND' | 'OR' | 'XOR' | 'NOT' | 'EQ' | 'NEQ' | 'GT' | 'GE' | 'LT' | 'LE' }
  | { type: 'ID'; value: string };

function tokenizeBoolExpr(expr: string): SclToken[] {
  const tokens: SclToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') { tokens.push({ type: 'LP' }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'RP' }); i++; continue; }
    if (ch === '<' && expr[i + 1] === '>') { tokens.push({ type: 'NEQ' }); i += 2; continue; }
    if (ch === '>' && expr[i + 1] === '=') { tokens.push({ type: 'GE' }); i += 2; continue; }
    if (ch === '<' && expr[i + 1] === '=') { tokens.push({ type: 'LE' }); i += 2; continue; }
    if (ch === '>') { tokens.push({ type: 'GT' }); i++; continue; }
    if (ch === '<') { tokens.push({ type: 'LT' }); i++; continue; }
    if (ch === '=') { tokens.push({ type: 'EQ' }); i++; continue; }
    if (ch === '&') { tokens.push({ type: 'AND' }); i++; continue; }
    if (ch === '|') { tokens.push({ type: 'OR' }); i++; continue; }
    if (ch === '!') { tokens.push({ type: 'NOT' }); i++; continue; }
    if (ch === '"') {
      let j = i + 1;
      while (j < expr.length && expr[j] !== '"') j++;
      let id = expr.slice(i + 1, j);
      j++;
      const suf = expr.slice(j).match(/^\.(Q|ET|CV)\b/i);
      if (suf) {
        id += suf[0];
        j += suf[0].length;
      }
      tokens.push({ type: 'ID', value: id });
      i = j;
      continue;
    }
    const m = expr.slice(i).match(/^[%A-Za-z0-9_.]+/);
    if (m) {
      const word = m[0];
      const up = word.toUpperCase();
      if (up === 'AND') tokens.push({ type: 'AND' });
      else if (up === 'OR') tokens.push({ type: 'OR' });
      else if (up === 'XOR') tokens.push({ type: 'XOR' });
      else if (up === 'NOT') tokens.push({ type: 'NOT' });
      else tokens.push({ type: 'ID', value: word });
      i += word.length;
      continue;
    }
    throw new Error(`Unexpected token "${ch}" in expression "${expr}"`);
  }
  return tokens;
}

function evalSclBoolExpr(
  expr: string,
  tagMap: Map<string, string>,
  rt: PlcRuntimeState
): boolean {
  const tokens = tokenizeBoolExpr(expr);
  let pos = 0;

  const parseOr = (): boolean => {
    let left = parseXor();
    while (pos < tokens.length && tokens[pos].type === 'OR') {
      pos++;
      left = left || parseXor();
    }
    return left;
  };

  const parseXor = (): boolean => {
    let left = parseAnd();
    while (pos < tokens.length && tokens[pos].type === 'XOR') {
      pos++;
      left = left !== parseAnd();
    }
    return left;
  };

  const parseAnd = (): boolean => {
    let left = parseCmp();
    while (pos < tokens.length && tokens[pos].type === 'AND') {
      pos++;
      left = left && parseCmp();
    }
    return left;
  };

  const parseCmp = (): boolean => {
    // Check numeric comparison: ID (GT|GE|LT|LE|EQ|NEQ) ID
    const cur = tokens[pos];
    const op = tokens[pos + 1];
    const rhs = tokens[pos + 2];
    if (
      cur?.type === 'ID' &&
      rhs?.type === 'ID' &&
      op &&
      (op.type === 'GT' || op.type === 'GE' || op.type === 'LT' || op.type === 'LE')
    ) {
      const a = readNumOperand(cur.value, tagMap, rt);
      const b = readNumOperand(rhs.value, tagMap, rt);
      pos += 3;
      if (op.type === 'GT') return a > b;
      if (op.type === 'GE') return a >= b;
      if (op.type === 'LT') return a < b;
      return a <= b;
    }

    let left = parseNot();
    while (
      pos < tokens.length &&
      (tokens[pos].type === 'EQ' || tokens[pos].type === 'NEQ')
    ) {
      const t = tokens[pos].type;
      pos++;
      const right = parseNot();
      left = t === 'EQ' ? left === right : left !== right;
    }
    return left;
  };

  const parseNot = (): boolean => {
    if (pos < tokens.length && tokens[pos].type === 'NOT') {
      pos++;
      return !parseNot();
    }
    return parsePrimary();
  };

  const parsePrimary = (): boolean => {
    if (pos >= tokens.length) return false;
    const tok = tokens[pos];
    if (tok.type === 'LP') {
      pos++;
      const v = parseOr();
      if (tokens[pos]?.type === 'RP') pos++;
      return v;
    }
    if (tok.type === 'ID') {
      pos++;
      return readBoolOperand(tok.value, tagMap, rt);
    }
    return false;
  };

  return parseOr();
}

function stripSclComments(src: string): string {
  return src
    .replace(/\(\*[\s\S]*?\*\)/g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function executeSclCode(
  code: string,
  tagMap: Map<string, string>,
  dt: number,
  rt: PlcRuntimeState
): string | undefined {
  const cleaned = stripSclComments(code);
  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const ifStack: Array<{ parentActive: boolean; branchMatched: boolean; currentActive: boolean }> = [];
  const isActive = () =>
    ifStack.length === 0 || ifStack[ifStack.length - 1].currentActive;

  try {
    for (const rawLine of rawLines) {
      const upper = rawLine.toUpperCase();

      const ifMatch = rawLine.match(/^IF\s+(.+?)\s+THEN$/i);
      if (ifMatch) {
        const parent = isActive();
        const cond = parent ? evalSclBoolExpr(ifMatch[1], tagMap, rt) : false;
        ifStack.push({
          parentActive: parent,
          branchMatched: cond,
          currentActive: parent && cond,
        });
        continue;
      }

      const elsifMatch = rawLine.match(/^ELSIF\s+(.+?)\s+THEN$/i);
      if (elsifMatch) {
        if (ifStack.length === 0) throw new Error('ELSIF without matching IF');
        const top = ifStack[ifStack.length - 1];
        if (top.parentActive && !top.branchMatched) {
          const cond = evalSclBoolExpr(elsifMatch[1], tagMap, rt);
          top.branchMatched = cond;
          top.currentActive = cond;
        } else {
          top.currentActive = false;
        }
        continue;
      }

      if (/^ELSE$/i.test(upper)) {
        if (ifStack.length === 0) throw new Error('ELSE without matching IF');
        const top = ifStack[ifStack.length - 1];
        top.currentActive = top.parentActive && !top.branchMatched;
        top.branchMatched = true;
        continue;
      }

      if (/^END_IF\s*;?$/i.test(upper)) {
        if (ifStack.length === 0) throw new Error('END_IF without matching IF');
        ifStack.pop();
        continue;
      }

      if (!isActive()) continue;

      const stmts = rawLine
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      for (const stmt of stmts) {
        const timerCall = stmt.match(
          /^(TON|TOF)\s*\(\s*("[^"]+"|[A-Za-z0-9_]+)\s*,\s*IN\s*:=\s*(.+?)\s*,\s*PT\s*:=\s*([^)]+)\s*\)$/i
        );
        if (timerCall) {
          const mode = timerCall[1].toUpperCase();
          const tName = timerCall[2].replace(/^"|"$/g, '');
          const inVal = evalSclBoolExpr(timerCall[3], tagMap, rt);
          const ptSec = parseDurationSeconds(timerCall[4]);
          if (mode === 'TON') evalTon(tName, inVal, ptSec, dt, rt);
          else evalTof(tName, inVal, ptSec, dt, rt);
          continue;
        }

        const ctuCall = stmt.match(
          /^CTU\s*\(\s*("[^"]+"|[A-Za-z0-9_]+)\s*,\s*CU\s*:=\s*(.+?)\s*,\s*R\s*:=\s*(.+?)\s*,\s*PV\s*:=\s*(\d+)\s*\)$/i
        );
        if (ctuCall) {
          const cName = ctuCall[1].replace(/^"|"$/g, '');
          const cuVal = evalSclBoolExpr(ctuCall[2], tagMap, rt);
          const rVal = evalSclBoolExpr(ctuCall[3], tagMap, rt);
          const pv = Number(ctuCall[4]);
          evalCtu(cName, cuVal, rVal, pv, rt);
          continue;
        }

        const assignIdx = stmt.indexOf(':=');
        if (assignIdx > 0) {
          const lhs = stmt.slice(0, assignIdx).trim();
          const rhs = stmt.slice(assignIdx + 2).trim();
          const lhsClean = lhs.replace(/^"|"$/g, '');
          const lhsAddr = resolveOperand(lhs, tagMap);

          // Check if RHS is a numeric/analog expression (NORM_X, SCALE_X, %IW, arithmetic)
          const numVal =
            !lhsAddr.startsWith('%Q') && !lhsAddr.startsWith('%M')
              ? evalSclNumExpr(rhs, tagMap, rt)
              : null;
          if (numVal !== null) {
            rt.reals[lhsClean] = numVal;
          } else {
            const val = evalSclBoolExpr(rhs, tagMap, rt);
            writeBoolOperand(lhs, val, tagMap, rt);
          }
          continue;
        }

        throw new Error(`Unsupported SCL statement: "${stmt}"`);
      }
    }
    if (ifStack.length > 0) {
      return 'Missing END_IF statement';
    }
    return undefined;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/**
 * Executes a single PLC OB1 scan cycle:
 * Inputs (+ Force Table) -> Logic (LAD or SCL) -> Outputs (+ Force Table).
 */
export function executePlcScan(
  program: PlcProgram,
  prevRuntime: PlcRuntimeState | undefined,
  physicalInputs: Record<string, boolean>,
  dt: number,
  physicalAnalogs?: Record<string, number>
): PlcRuntimeState {
  const base = prevRuntime ?? createInitialPlcRuntime();
  const rt: PlcRuntimeState = {
    inputs: { ...base.inputs },
    outputs: { ...base.outputs },
    memory: { ...base.memory },
    analogInputs: {
      '%IW64': Math.round(physicalAnalogs?.['%IW64'] ?? 0),
      '%IW66': Math.round(physicalAnalogs?.['%IW66'] ?? 0),
    },
    reals: { ...(base.reals ?? {}) },
    timers: structuredClone(base.timers),
    counters: structuredClone(base.counters),
    edges: { ...base.edges },
    networkPower: {},
  };

  const forced = program.forcedBits ?? {};
  const hmiBits = program.hmiBits ?? {};
  for (const addr of PLC_INPUT_ADDRS) {
    rt.inputs[addr] =
      forced[addr] !== undefined ? Boolean(forced[addr]) : Boolean(physicalInputs[addr]);
  }
  for (const addr of PLC_MEMORY_ADDRS) {
    if (forced[addr] !== undefined) {
      rt.memory[addr] = Boolean(forced[addr]);
    } else if (hmiBits[addr] !== undefined) {
      rt.memory[addr] = Boolean(hmiBits[addr]);
    }
  }

  const tagMap = new Map<string, string>();
  for (const tag of program.tags) {
    if (tag.name.trim() && tag.address.trim()) {
      tagMap.set(tag.name.trim().toLowerCase(), tag.address.trim());
    }
  }

  if (program.language === 'LAD') {
    for (const net of program.networks) {
      const branchPower: boolean[] = [];
      for (const branch of net.branches) {
        let pwr = branch.length > 0;
        for (const el of branch) {
          let contactClosed = false;
          if (el.kind === 'NO') {
            contactClosed = readBoolOperand(el.operand, tagMap, rt);
          } else if (el.kind === 'NC') {
            contactClosed = !readBoolOperand(el.operand, tagMap, rt);
          } else if (el.kind === 'P_TRIG') {
            const rawVal = readBoolOperand(el.operand, tagMap, rt);
            const prev = Boolean(rt.edges[el.id]);
            contactClosed = rawVal && !prev;
            rt.edges[el.id] = rawVal;
          } else {
            // Analog / Numeric comparators: CMP_GT, CMP_GE, CMP_LT, CMP_LE
            const lhs = readNumOperand(el.operand, tagMap, rt);
            const rhs = el.compareValue ?? 0;
            if (el.kind === 'CMP_GT') contactClosed = lhs > rhs;
            else if (el.kind === 'CMP_GE') contactClosed = lhs >= rhs;
            else if (el.kind === 'CMP_LT') contactClosed = lhs < rhs;
            else if (el.kind === 'CMP_LE') contactClosed = lhs <= rhs;
          }
          if (!contactClosed) pwr = false;
        }
        branchPower.push(pwr);
      }

      const rungPower = branchPower.some(Boolean);
      rt.networkPower[net.id] = { out: rungPower, branchPower };

      const target = net.coilOperand.trim();
      if (!target) continue;

      if (net.coilKind === 'OUT') {
        writeBoolOperand(target, rungPower, tagMap, rt);
      } else if (net.coilKind === 'SET') {
        if (rungPower) writeBoolOperand(target, true, tagMap, rt);
      } else if (net.coilKind === 'RESET') {
        if (rungPower) writeBoolOperand(target, false, tagMap, rt);
      } else if (net.coilKind === 'TON') {
        evalTon(target, rungPower, net.preset ?? 1.0, dt, rt);
      } else if (net.coilKind === 'TOF') {
        evalTof(target, rungPower, net.preset ?? 1.0, dt, rt);
      } else if (net.coilKind === 'CTU') {
        const rst = net.resetOperand
          ? readBoolOperand(net.resetOperand, tagMap, rt)
          : false;
        evalCtu(target, rungPower, rst, net.preset ?? 3, rt);
      }
    }
  } else {
    rt.sclError = executeSclCode(program.sclCode, tagMap, dt, rt);
  }

  // Apply output forces if any
  for (const addr of PLC_OUTPUT_ADDRS) {
    if (forced[addr] !== undefined) {
      rt.outputs[addr] = Boolean(forced[addr]);
    }
  }

  return rt;
}

export function ladderToScl(program: PlcProgram): string {
  const spec = getPlcModelSpec(program.model);
  const lines: string[] = [
    `// Generated by PneumaFlow — ${spec.name} Main [OB1]`,
    '',
  ];
  const fmtOp = (op: string) => {
    const t = op.trim();
    if (!t) return 'FALSE';
    if (t.startsWith('%')) return t;
    if (/\.Q$/i.test(t)) return `"${t.slice(0, -2)}".Q`;
    return `"${t}"`;
  };

  for (let i = 0; i < program.networks.length; i++) {
    const net = program.networks[i];
    lines.push(`// Network ${i + 1}: ${net.title || 'Untitled'}`);
    const branchExprs = net.branches
      .filter((b) => b.length > 0)
      .map((b) => {
        const parts = b.map((el) => {
          const sym = fmtOp(el.operand);
          if (el.kind === 'NC') return `NOT ${sym}`;
          if (el.kind === 'CMP_GT') return `(${sym} > ${el.compareValue ?? 0})`;
          if (el.kind === 'CMP_GE') return `(${sym} >= ${el.compareValue ?? 0})`;
          if (el.kind === 'CMP_LT') return `(${sym} < ${el.compareValue ?? 0})`;
          if (el.kind === 'CMP_LE') return `(${sym} <= ${el.compareValue ?? 0})`;
          return sym;
        });
        return parts.length > 1 ? `(${parts.join(' AND ')})` : parts[0];
      });
    const cond =
      branchExprs.length === 0
        ? 'FALSE'
        : branchExprs.length === 1
          ? branchExprs[0]
          : `(${branchExprs.join(' OR ')})`;

    const target = fmtOp(net.coilOperand);
    if (net.coilKind === 'OUT') {
      lines.push(`${target} := ${cond};`);
    } else if (net.coilKind === 'SET') {
      lines.push(`IF ${cond} THEN`);
      lines.push(`  ${target} := TRUE;`);
      lines.push(`END_IF;`);
    } else if (net.coilKind === 'RESET') {
      lines.push(`IF ${cond} THEN`);
      lines.push(`  ${target} := FALSE;`);
      lines.push(`END_IF;`);
    } else if (net.coilKind === 'TON' || net.coilKind === 'TOF') {
      lines.push(
        `${net.coilKind}(${target}, IN := ${cond}, PT := T#${(net.preset ?? 1).toFixed(1)}s);`
      );
    } else if (net.coilKind === 'CTU') {
      const rst = net.resetOperand ? fmtOp(net.resetOperand) : 'FALSE';
      lines.push(
        `CTU(${target}, CU := ${cond}, R := ${rst}, PV := ${Math.max(1, Math.round(net.preset ?? 3))});`
      );
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function exportPlcTagsCsv(program: PlcProgram): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = [
    ['Name', 'Path', 'Data Type', 'Logical Address', 'Comment'].map(esc).join(','),
    ...program.tags.map((t) => {
      const dtype = t.address.toUpperCase().startsWith('%IW') ? 'Int' : 'Bool';
      return [t.name, 'Default tag table', dtype, t.address, t.comment ?? '']
        .map(esc)
        .join(',');
    }),
  ];
  return rows.join('\n');
}
