import React from 'react';
import { COMPONENT_SPECS, getComponentPorts, portKey } from '../engine/components';
import { getPlcModelSpec } from '../engine/plcEngine';
import type { CircuitComponent, ComponentRuntimeState } from '../engine/types';
import {
  getValveSpoolShiftX,
  isDirectionalValve,
  resolveValveConfig,
} from '../engine/valveConfig';
import { CylinderSvg } from './CylinderSvg';
import { DirectionalValveSvg } from './DirectionalValveSvg';

export interface PortHoverInfo {
  compId: string;
  compLabel: string;
  portId: string;
  portLabel: string;
  isElectric: boolean;
  pressure: number;
  energized: boolean;
  flowLpm?: number;
}

interface IsoSymbolProps {
  comp: CircuitComponent;
  runtime?: ComponentRuntimeState;
  portPressures: Record<string, number>;
  energizedPorts?: Record<string, boolean>;
  selected: boolean;
  wiringFrom: { compId: string; portId: string } | null;
  running: boolean;
  ladderMode?: boolean;
  onPointerDownBody: (e: React.PointerEvent, comp: CircuitComponent) => void;
  onDoubleClickBody: (e: React.MouseEvent, comp: CircuitComponent) => void;
  onPortClick: (e: React.MouseEvent, compId: string, portId: string) => void;
  onPortHover?: (info: PortHoverInfo | null) => void;
  onButtonDown: (comp: CircuitComponent, side: 'left' | 'right') => void;
  onButtonUp: (comp: CircuitComponent, side: 'left' | 'right') => void;
}

export const IsoSymbol: React.FC<IsoSymbolProps> = ({
  comp,
  runtime,
  portPressures,
  energizedPorts,
  selected,
  wiringFrom,
  running,
  ladderMode = false,
  onPointerDownBody,
  onDoubleClickBody,
  onPortClick,
  onPortHover,
  onButtonDown,
  onButtonUp,
}) => {
  const spec = COMPONENT_SPECS[comp.type];
  const conflict = runtime?.signalConflict ?? false;
  const isValve = isDirectionalValve(comp.type);
  const resolvedValve = isValve ? resolveValveConfig(comp) : null;
  const haloWidth =
    resolvedValve?.body === '5/3'
      ? 152
      : resolvedValve?.body === '5/2' || resolvedValve?.body === '4/2'
        ? 116
        : spec.width;
  const ports = getComponentPorts(comp);

  const rotation = comp.rotation ?? 0;
  const sx = comp.flipX ? -1 : 1;
  const sy = comp.flipY ? -1 : 1;
  const scalePart = sx !== 1 || sy !== 1 ? ` scale(${sx}, ${sy})` : '';

  return (
    <g
      transform={`translate(${comp.x}, ${comp.y})${rotation ? ` rotate(${rotation})` : ''}${scalePart}`}
      className={`iso-comp ${selected ? 'is-selected' : ''} ${conflict ? 'is-conflict' : ''}`}
      onPointerDown={(e) => onPointerDownBody(e, comp)}
      onDoubleClick={(e) => onDoubleClickBody(e, comp)}
    >
      {/* Selection halo */}
      {selected && (
        <rect
          x={-haloWidth / 2 - 6}
          y={-spec.height / 2 - 6}
          width={haloWidth + 12}
          height={spec.height + 12}
          rx={8}
          className="selection-halo"
        />
      )}

      {/* AIR SOURCE */}
      {comp.type === 'air-source' && (
        <g>
          <polygon points="0,-16 -12,6 12,6" className="iso-stroke iso-fill-accent" />
          <line x1="0" y1="-22" x2="0" y2="-16" className="iso-stroke" />
          <text x="0" y="20" textAnchor="middle" className="iso-label">
            {comp.config.supplyBar ?? 6} bar
          </text>
        </g>
      )}

      {/* AIR SERVICE UNIT (FRL — Simplified ISO 1219-1) */}
      {comp.type === 'air-frl' && (
        <g>
          <line x1="-32" y1="0" x2="-24" y2="0" className="iso-stroke" />
          <line x1="24" y1="0" x2="32" y2="0" className="iso-stroke" />
          <rect x="-24" y="-12" width="48" height="24" className="iso-box" />
          {/* Filter dashed line */}
          <line x1="-14" y1="-12" x2="-14" y2="12" className="iso-stroke-thin" strokeDasharray="3 2" />
          {/* Pressure gauge circle in center */}
          <circle cx="0" cy="0" r="6" className="iso-stroke-thin iso-fill-bg" />
          <line x1="-3" y1="3" x2="3" y2="-3" className="iso-gauge-needle" />
          {/* Lubricator vertical tick */}
          <line x1="14" y1="-12" x2="14" y2="-4" className="iso-stroke-thin" />
          <text x="0" y="-16" textAnchor="middle" className="iso-tag">
            {(comp.config.regulatedBar ?? 6).toFixed(1)} bar
          </text>
          <text x="0" y="25" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* PRESSURE REGULATOR */}
      {comp.type === 'pressure-regulator' && (
        <g>
          <line x1="-28" y1="0" x2="-14" y2="0" className="iso-stroke" />
          <line x1="14" y1="0" x2="28" y2="0" className="iso-stroke" />
          <rect x="-14" y="-14" width="28" height="28" className="iso-box" />
          <line x1="-10" y1="0" x2="8" y2="0" className="iso-stroke-thin" />
          <polygon points="10,0 4,-3.5 4,3.5" className="iso-arrow" />
          {/* Adjustable spring above */}
          <polyline points="-8,-14 -4,-20 0,-14 4,-20 8,-14" className="iso-stroke-thin" fill="none" />
          <line x1="-7" y1="-22" x2="7" y2="-12" className="iso-stroke-thin" />
          <text x="0" y="26" textAnchor="middle" className="iso-tag">
            ≤{(comp.config.regulatedBar ?? 4).toFixed(1)}b
          </text>
          <text x="0" y="38" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* AIR RESERVOIR (TANK) */}
      {comp.type === 'air-reservoir' && (() => {
        const tp = runtime?.tankPressure ?? 0;
        const fillH = Math.min(34, (tp / 6) * 34);
        return (
          <g>
            <line x1="0" y1="16" x2="0" y2="24" className="iso-stroke" />
            <rect x="-13" y="-22" width="26" height="38" rx="11" className="iso-box" />
            {fillH > 1 && (
              <rect
                x="-11"
                y={14 - fillH}
                width="22"
                height={fillH}
                rx="8"
                className="iso-chamber-fill"
                style={{ opacity: 0.35 }}
              />
            )}
            <text x="0" y="-26" textAnchor="middle" className="iso-tag">
              {tp.toFixed(1)} bar
            </text>
            <text x="0" y="37" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* THROTTLE VALVE (2-WAY BIDIRECTIONAL) */}
      {comp.type === 'throttle-valve' && (
        <g>
          <line x1="0" y1="-24" x2="0" y2="24" className="iso-stroke" />
          <path d="M -8,-10 Q 0,0 -8,10" className="iso-stroke" fill="none" />
          <path d="M 8,-10 Q 0,0 8,10" className="iso-stroke" fill="none" />
          <line x1="-11" y1="11" x2="11" y2="-11" className="iso-stroke-thin" />
          <polygon points="12,-12 7,-11 11,-7" className="iso-arrow" />
          <text x="16" y="4" textAnchor="start" className="iso-tag">
            {Math.round((comp.config.opening ?? 0.3) * 100)}%
          </text>
          <text x="0" y="37" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* CHECK VALVE (ONE-WAY) */}
      {comp.type === 'check-valve' && (
        <g>
          <line x1="0" y1="-24" x2="0" y2="-6" className="iso-stroke" />
          <line x1="0" y1="6" x2="0" y2="24" className="iso-stroke" />
          <circle cx="0" cy="0" r="5.5" className="iso-stroke iso-fill-bg" />
          <polyline points="-8,6 0,-2 8,6" className="iso-stroke" fill="none" />
          <text x="0" y="37" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* FLOW METER (L/min) */}
      {comp.type === 'flow-meter' && (() => {
        const flow = runtime?.flowLpm ?? 0;
        return (
          <g>
            <line x1="-24" y1="0" x2="-14" y2="0" className="iso-stroke" />
            <line x1="14" y1="0" x2="24" y2="0" className="iso-stroke" />
            <circle cx="0" cy="0" r="14" className="iso-box" />
            <path d="M -6,-9 Q 0,0 -6,9" className="iso-stroke-thin" fill="none" />
            <path d="M 6,-9 Q 0,0 6,9" className="iso-stroke-thin" fill="none" />
            <text x="0" y="-19" textAnchor="middle" className="iso-tag">
              {flow.toFixed(0)} L/m
            </text>
            <text x="0" y="27" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* AIR MOTOR (ROTARY ISO 1219-1) */}
      {comp.type === 'air-motor' && (() => {
        const angle = runtime?.motorAngle ?? 0;
        const rpm = runtime?.motorRpm ?? 0;
        return (
          <g>
            <line x1="-18" y1="14" x2="-18" y2="24" className="iso-stroke" />
            <line x1="18" y1="14" x2="18" y2="24" className="iso-stroke" />
            <circle cx="0" cy="0" r="17" className="iso-box" />
            {/* Rotating shaft indicator */}
            <g transform={`rotate(${angle})`}>
              <line x1="-10" y1="0" x2="10" y2="0" className="iso-stroke-thin" />
              <circle cx="8" cy="0" r="2.2" className="iso-fill-accent" />
            </g>
            {/* Bidirectional ISO triangles */}
            <polygon points="-14,-5 -9,0 -14,5" className="iso-arrow" />
            <polygon points="14,-5 9,0 14,5" className="iso-arrow" />
            <text x="0" y="-22" textAnchor="middle" className="iso-tag">
              {Math.round(rpm)} rpm
            </text>
            <text x="0" y="38" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* VACUUM GENERATOR & SUCTION CUP */}
      {comp.type === 'vacuum-gen' && (() => {
        const vac = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="-30" y1="-6" x2="-20" y2="-6" className="iso-stroke" />
            <line x1="20" y1="-6" x2="30" y2="-6" className="iso-stroke" />
            <rect
              x="-20"
              y="-18"
              width="40"
              height="24"
              className={`iso-box ${vac ? 'iso-box-active' : ''}`}
            />
            {/* Venturi nozzle */}
            <line x1="-16" y1="-6" x2="14" y2="-6" className="iso-stroke-thin" />
            <polygon points="16,-6 10,-9 10,-3" className="iso-arrow" />
            {/* Suction cup below */}
            <line x1="0" y1="6" x2="0" y2="16" className="iso-stroke" />
            <path
              d="M -12,24 L -5,16 L 5,16 L 12,24 Z"
              className={`iso-stroke ${vac ? 'iso-fill-accent' : 'iso-fill-bg'}`}
            />
            <text x="0" y="-23" textAnchor="middle" className="iso-tag">
              {vac ? '-0.8 bar' : '0 bar'}
            </text>
            <text x="0" y="37" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* CONFIGURABLE DIRECTIONAL VALVES (2/2, 3/2, 4/2, 5/2, 5/3) */}
      {resolvedValve && (
        <DirectionalValveSvg
          rv={resolvedValve}
          label={comp.label}
          runtime={runtime}
          running={running}
          comp={comp}
          onButtonDown={onButtonDown}
          onButtonUp={onButtonUp}
        />
      )}

      {/* ONE-WAY FLOW CONTROL */}
      {comp.type === 'flow-control' && (
        <g>
          <rect x="-22" y="-20" width="44" height="40" rx="4" className="iso-box" />
          <line x1="0" y1="-26" x2="0" y2="-16" className="iso-stroke" />
          <line x1="0" y1="16" x2="0" y2="26" className="iso-stroke" />
          {/* Left branch: variable throttle */}
          <line x1="-10" y1="-16" x2="-10" y2="16" className="iso-stroke-thin" />
          <path d="M -14,-7 Q -10,0 -14,7" className="iso-stroke-thin" fill="none" />
          <path d="M -6,-7 Q -10,0 -6,7" className="iso-stroke-thin" fill="none" />
          <line x1="-16" y1="8" x2="-4" y2="-8" className="iso-stroke-thin" />
          {/* Right branch: check valve */}
          <line x1="10" y1="-16" x2="10" y2="16" className="iso-stroke-thin" />
          <circle cx="10" cy="0" r="4" className="iso-stroke-thin iso-fill-bg" />
          {(comp.config.throttleDir ?? 'B-to-A') === 'B-to-A' ? (
            <polyline points="5,-5 10,1 15,-5" className="iso-stroke-thin" fill="none" />
          ) : (
            <polyline points="5,5 10,-1 15,5" className="iso-stroke-thin" fill="none" />
          )}
          <line x1="-10" y1="-16" x2="10" y2="-16" className="iso-stroke-thin" />
          <line x1="-10" y1="16" x2="10" y2="16" className="iso-stroke-thin" />
          <text x="30" y="4" textAnchor="start" className="iso-tag">
            {Math.round((comp.config.opening ?? 0.25) * 100)}%
          </text>
          <text x="0" y="39" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* SHUTTLE OR / TWIN AND */}
      {(comp.type === 'shuttle-or' || comp.type === 'twin-and') && (
        <g>
          <rect x="-26" y="-14" width="52" height="32" rx="4" className="iso-box" />
          <line x1="-32" y1="4" x2="-26" y2="4" className="iso-stroke" />
          <line x1="26" y1="4" x2="32" y2="4" className="iso-stroke" />
          <line x1="0" y1="-22" x2="0" y2="-14" className="iso-stroke" />
          <text x="0" y="7" textAnchor="middle" className="iso-logic-glyph">
            {comp.type === 'shuttle-or' ? '≥1' : '&'}
          </text>
          <text x="0" y="32" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* TIME DELAY VALVE (ISO 1219-1: reservoir + throttle + 3/2 valve) */}
      {comp.type === 'time-delay' && (() => {
        const prog = runtime?.timerProgress ?? 0;
        const active = runtime?.valvePos === 1;
        return (
          <g>
            {/* Outer dashed functional enclosure */}
            <rect
              x="-44"
              y="-24"
              width="88"
              height="48"
              rx="4"
              className="iso-enclosure"
            />
            {/* 3/2 valve boxes on right half */}
            <rect
              x="-16"
              y="-14"
              width="24"
              height="28"
              className={`iso-box ${active ? 'iso-box-active' : ''}`}
            />
            <rect
              x="8"
              y="-14"
              width="24"
              height="28"
              className={`iso-box ${!active ? 'iso-box-active' : ''}`}
            />
            {/* Left box arrow (1->2) */}
            <line x1="-2" y1="10" x2="-6" y2="-8" className="iso-stroke-thin" />
            <polygon points="-6,-10 -9,-4 -3,-6" className="iso-arrow" />
            {/* Right box arrow (2->3) */}
            <line x1="20" y1="-8" x2="15" y2="9" className="iso-stroke-thin" />
            <polygon points="15,11 19,6 13,5" className="iso-arrow" />
            {/* Spring on right */}
            <polyline
              points="32,0 35,-4 38,4 41,-4 43,0"
              className="iso-stroke-thin"
              fill="none"
            />
            {/* Air reservoir pill + live fill progress on left */}
            <rect
              x="-39"
              y="-14"
              width="16"
              height="14"
              rx="5"
              className="iso-box"
            />
            {prog > 0.02 && (
              <rect
                x="-38"
                y={-1 - prog * 12}
                width="14"
                height={prog * 12}
                rx="3"
                className="iso-chamber-fill"
                style={{ opacity: 0.6 }}
              />
            )}
            {/* Pilot line 12 -> reservoir -> valve */}
            <line x1="-46" y1="6" x2="-31" y2="6" className="iso-stroke-thin" />
            <line x1="-31" y1="6" x2="-31" y2="0" className="iso-stroke-thin" />
            <line x1="-23" y1="-6" x2="-16" y2="-6" className="iso-stroke-thin" />
            <text x="-31" y="18" textAnchor="middle" className="iso-tag">
              {(comp.config.delaySeconds ?? 2).toFixed(1)}s
            </text>
            {/* Port stems */}
            <line x1="0" y1="-14" x2="0" y2="-30" className="iso-stroke" />
            <line x1="12" y1="14" x2="12" y2="30" className="iso-stroke" />
            <line x1="-12" y1="14" x2="-12" y2="30" className="iso-stroke" />
            <polygon points="-12,30 -16,36 -8,36" className="iso-exhaust" />
            <text x="0" y="47" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* QUICK EXHAUST VALVE */}
      {comp.type === 'quick-exhaust' && (
        <g>
          <rect x="-24" y="-18" width="48" height="36" rx="4" className="iso-box" />
          {/* Internal seat + diaphragm V */}
          <line x1="-32" y1="0" x2="-10" y2="0" className="iso-stroke" />
          <line x1="0" y1="-24" x2="0" y2="-4" className="iso-stroke" />
          <line x1="0" y1="8" x2="0" y2="24" className="iso-stroke" />
          <polyline points="-10,-6 -4,0 -10,6" className="iso-stroke-thin" fill="none" />
          <circle cx="0" cy="2" r="4.5" className="iso-stroke-thin iso-fill-bg" />
          <polygon points="0,24 -4,30 4,30" className="iso-exhaust" />
          <text x="0" y="41" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* PRESSURE SEQUENCE VALVE (ISO 1219-1: adjustable spring + 3/2 valve) */}
      {comp.type === 'sequence-valve' && (() => {
        const active = runtime?.valvePos === 1;
        const p12 = portPressures[portKey(comp.id, '12')] ?? 0;
        const thresh = comp.config.thresholdBar ?? 4.5;
        return (
          <g>
            <rect
              x="-44"
              y="-24"
              width="88"
              height="48"
              rx="4"
              className="iso-enclosure"
            />
            <rect
              x="-16"
              y="-14"
              width="24"
              height="28"
              className={`iso-box ${active ? 'iso-box-active' : ''}`}
            />
            <rect
              x="8"
              y="-14"
              width="24"
              height="28"
              className={`iso-box ${!active ? 'iso-box-active' : ''}`}
            />
            {/* Left box arrow (1->2) */}
            <line x1="-2" y1="10" x2="-6" y2="-8" className="iso-stroke-thin" />
            <polygon points="-6,-10 -9,-4 -3,-6" className="iso-arrow" />
            {/* Right box arrow (2->3) */}
            <line x1="20" y1="-8" x2="15" y2="9" className="iso-stroke-thin" />
            <polygon points="15,11 19,6 13,5" className="iso-arrow" />
            {/* Adjustable spring on right */}
            <polyline
              points="32,0 35,-4 38,4 41,-4 43,0"
              className="iso-stroke-thin"
              fill="none"
            />
            <line x1="33" y1="8" x2="42" y2="-8" className="iso-stroke-thin" />
            <polygon points="43,-9 39,-6 42,-4" className="iso-arrow" />
            {/* Pilot line 12 -> pressure sensor arrow */}
            <line x1="-46" y1="6" x2="-28" y2="6" className="iso-stroke-thin" />
            <line x1="-28" y1="6" x2="-28" y2="-6" className="iso-stroke-thin" />
            <line x1="-28" y1="-6" x2="-16" y2="-6" className="iso-stroke-thin" />
            <polygon points="-16,-6 -21,-9 -21,-3" className="iso-arrow" />
            <text x="-31" y="18" textAnchor="middle" className="iso-tag">
              ≥{thresh.toFixed(1)}b
            </text>
            {p12 > 0.1 && (
              <text x="-31" y="-12" textAnchor="middle" className="iso-port-num">
                {p12.toFixed(1)}
              </text>
            )}
            <line x1="0" y1="-14" x2="0" y2="-30" className="iso-stroke" />
            <line x1="12" y1="14" x2="12" y2="30" className="iso-stroke" />
            <line x1="-12" y1="14" x2="-12" y2="30" className="iso-stroke" />
            <polygon points="-12,30 -16,36 -8,36" className="iso-exhaust" />
            <text x="0" y="47" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* PRESSURE GAUGE (MANOMETER) */}
      {comp.type === 'pressure-gauge' && (() => {
        const bar = portPressures[portKey(comp.id, '1')] ?? 0;
        // Needle rotates from -130 deg (0 bar) to +130 deg (10 bar)
        const angleDeg = -130 + Math.min(10, Math.max(0, bar)) * 26;
        return (
          <g>
            <line x1="0" y1="14" x2="0" y2="24" className="iso-stroke" />
            <circle cx="0" cy="-2" r="16" className="iso-box" />
            <g transform={`translate(0, -2) rotate(${angleDeg})`}>
              <line x1="0" y1="3" x2="0" y2="-11" className="iso-gauge-needle" />
            </g>
            <circle cx="0" cy="-2" r="2" className="iso-arrow" />
            <text x="0" y="-23" textAnchor="middle" className="iso-tag">
              {bar.toFixed(1)} bar
            </text>
            <text x="0" y="38" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* CYLINDER (Double-Acting or Single-Acting) */}
      {comp.type === 'cylinder-da' && (
        <CylinderSvg
          config={comp.config}
          label={comp.label}
          runtime={runtime}
        />
      )}

      {/* ELECTRICAL: +24V DC SUPPLY */}
      {comp.type === 'elec-24v' && (
        <g>
          <line x1="-16" y1="0" x2="16" y2="0" className="elec-rail-24" />
          <line x1="0" y1="0" x2="0" y2="18" className="elec-rail-24" />
          <text x="0" y="-6" textAnchor="middle" className="elec-tag-24">
            +24V
          </text>
        </g>
      )}

      {/* ELECTRICAL: 0V GROUND */}
      {comp.type === 'elec-0v' && (
        <g>
          <line x1="0" y1="-18" x2="0" y2="0" className="iso-stroke" />
          <line x1="-16" y1="0" x2="16" y2="0" className="iso-stroke" />
          <text x="0" y="14" textAnchor="middle" className="iso-label">
            0V
          </text>
        </g>
      )}

      {/* ELECTRICAL: PUSHBUTTON / DETENT SWITCH (NO / NC) */}
      {comp.type === 'elec-switch' && (() => {
        const isNC = comp.config.contactType === 'NC';
        const pressed = runtime?.manualPressed ?? false;
        const closed = isNC ? !pressed : pressed;
        return (
          <g
            className="pushbutton-hit"
            onPointerDown={(e) => {
              if (running) {
                e.stopPropagation();
                onButtonDown(comp, 'left');
              }
            }}
            onPointerUp={(e) => {
              if (running) {
                e.stopPropagation();
                onButtonUp(comp, 'left');
              }
            }}
            onPointerLeave={() => {
              if (running && !comp.config.detent && pressed) {
                onButtonUp(comp, 'left');
              }
            }}
          >
            {/* Invisible hit area */}
            <rect x="-24" y="-20" width="48" height="40" fill="transparent" />
            {/* Vertical terminals */}
            <line x1="0" y1="-24" x2="0" y2="-10" className="iso-stroke" />
            <line x1="0" y1="10" x2="0" y2="24" className="iso-stroke" />
            {/* NC stationary bar */}
            {isNC && <line x1="0" y1="-10" x2="6" y2="-10" className="iso-stroke" />}
            {/* Moving contact blade */}
            <line
              x1="0"
              y1="10"
              x2={closed ? (isNC ? 3 : 0) : -9}
              y2="-10"
              className={closed ? 'elec-blade-closed' : 'iso-stroke'}
            />
            {/* Pushbutton actuator stem on left */}
            <line
              x1="-18"
              y1="0"
              x2={closed ? -2 : -5}
              y2="0"
              className="iso-stroke-thin"
              strokeDasharray="2 2"
            />
            <line x1="-18" y1="-7" x2="-18" y2="7" className="iso-stroke" />
            <line x1="-22" y1="-7" x2="-18" y2="-7" className="iso-stroke" />
            <line x1="-22" y1="7" x2="-18" y2="7" className="iso-stroke" />
            {comp.config.detent && (
              <circle cx="-18" cy="-11" r="2.2" className="iso-detent-dot" />
            )}
            <text x="12" y="4" textAnchor="start" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: RELAY / LIMIT SWITCH CONTACT (NO / NC) */}
      {comp.type === 'elec-contact' && (() => {
        const isNC = comp.config.contactType === 'NC';
        const closed = runtime?.energized ?? isNC;
        return (
          <g>
            <line x1="0" y1="-24" x2="0" y2="-10" className="iso-stroke" />
            <line x1="0" y1="10" x2="0" y2="24" className="iso-stroke" />
            {isNC && <line x1="0" y1="-10" x2="6" y2="-10" className="iso-stroke" />}
            <line
              x1="0"
              y1="10"
              x2={closed ? (isNC ? 3 : 0) : -9}
              y2="-10"
              className={closed ? 'elec-blade-closed' : 'iso-stroke'}
            />
            <text x="10" y="4" textAnchor="start" className="elec-tag-label">
              {comp.config.linkTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: RELAY COIL (K1, K2...) */}
      {comp.type === 'elec-relay' && (() => {
        const on = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-11" className="iso-stroke" />
            <line x1="0" y1="11" x2="0" y2="22" className="iso-stroke" />
            <rect
              x="-16"
              y="-11"
              width="32"
              height="22"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            <text x="0" y="4" textAnchor="middle" className="iso-label">
              {comp.config.coilTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: VALVE SOLENOID COIL (Y1, Y2...) */}
      {comp.type === 'elec-solenoid' && (() => {
        const on = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-11" className="iso-stroke" />
            <line x1="0" y1="11" x2="0" y2="22" className="iso-stroke" />
            <rect
              x="-16"
              y="-11"
              width="32"
              height="22"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            <line x1="-11" y1="11" x2="-3" y2="-11" className="iso-stroke-thin" />
            <text x="5" y="4" textAnchor="middle" className="iso-label">
              {comp.config.coilTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: TIMER RELAY (IEC 60617 TON / TOF) */}
      {comp.type === 'elec-timer' && (() => {
        const on = Boolean(runtime?.energized);
        const powered = Boolean(runtime?.coilPowered);
        const mode = comp.config.timerMode ?? 'TON';
        const delay = comp.config.delaySeconds ?? 2.0;
        const elapsed = runtime?.timerElapsed ?? 0;
        const prog = runtime?.timerProgress ?? 0;
        return (
          <g>
            <line x1="0" y1="-24" x2="0" y2="-12" className="iso-stroke" />
            <line x1="0" y1="12" x2="0" y2="24" className="iso-stroke" />
            <rect
              x="-22"
              y="-12"
              width="44"
              height="24"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            {/* IEC 60617 left block: X for TON (On-Delay), solid fill for TOF (Off-Delay) */}
            <line x1="-10" y1="-12" x2="-10" y2="12" className="iso-stroke-thin" />
            {mode === 'TON' ? (
              <>
                <line x1="-22" y1="-12" x2="-10" y2="12" className="iso-stroke-thin" />
                <line x1="-10" y1="-12" x2="-22" y2="12" className="iso-stroke-thin" />
              </>
            ) : (
              <rect x="-22" y="-12" width="12" height="24" className="iso-arrow" />
            )}
            {/* Progress bar along bottom of coil */}
            {prog > 0.01 && (
              <rect
                x="-9"
                y="9"
                width={30 * Math.min(1, prog)}
                height="2.5"
                className={on ? 'elec-progress-on' : 'iso-chamber-fill'}
              />
            )}
            <text x="6" y="0" textAnchor="middle" className="iso-label">
              {comp.config.coilTag || comp.label}
            </text>
            <text x="6" y="8.5" textAnchor="middle" className="iso-port-num">
              {powered || elapsed > 0.01
                ? `${elapsed.toFixed(1)}s`
                : `${mode} ${delay.toFixed(1)}s`}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: PRESELECTION COUNTER RELAY (C1) */}
      {comp.type === 'elec-counter' && (() => {
        const on = Boolean(runtime?.energized);
        const preset = Math.max(1, Math.round(comp.config.counterPreset ?? 3));
        const count = runtime?.counterValue ?? 0;
        return (
          <g>
            {/* A1 (Count) top-left, R1 (Reset) top-right, A2 (0V) bottom */}
            <line x1="-14" y1="-24" x2="-14" y2="-12" className="iso-stroke" />
            <line x1="14" y1="-24" x2="14" y2="-12" className="iso-stroke" />
            <line x1="0" y1="12" x2="0" y2="24" className="iso-stroke" />
            <rect
              x="-24"
              y="-12"
              width="48"
              height="24"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            <text x="-14" y="-14.5" textAnchor="middle" className="iso-port-num">
              A1
            </text>
            <text x="14" y="-14.5" textAnchor="middle" className="iso-port-num">
              R
            </text>
            <text x="0" y="-1" textAnchor="middle" className="iso-label">
              {comp.config.coilTag || comp.label}
            </text>
            <text x="0" y="9" textAnchor="middle" className="iso-tag">
              {count}/{preset}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: EMERGENCY STOP (MUSHROOM NC LATCHING) */}
      {comp.type === 'elec-estop' && (() => {
        const tripped = runtime?.manualPressed ?? false;
        const closed = !tripped;
        return (
          <g
            className="pushbutton-hit"
            onPointerDown={(e) => {
              if (running) {
                e.stopPropagation();
                onButtonDown(comp, 'left');
              }
            }}
            onPointerUp={(e) => {
              if (running) {
                e.stopPropagation();
                onButtonUp(comp, 'left');
              }
            }}
          >
            <rect x="-28" y="-22" width="56" height="44" fill="transparent" />
            <line x1="0" y1="-24" x2="0" y2="-10" className="iso-stroke" />
            <line x1="0" y1="10" x2="0" y2="24" className="iso-stroke" />
            <line x1="0" y1="-10" x2="6" y2="-10" className="iso-stroke" />
            <line
              x1="0"
              y1="10"
              x2={closed ? 3 : -9}
              y2="-10"
              className={closed ? 'elec-blade-closed' : 'iso-stroke'}
            />
            {/* Stem + Red Mushroom Cap */}
            <line
              x1="-17"
              y1="0"
              x2={closed ? -2 : -6}
              y2="0"
              className="iso-stroke-thin"
              strokeDasharray="2 2"
            />
            <path
              d="M -17,-9 A 9,9 0 0,0 -17,9 Z"
              className={`estop-cap ${tripped ? 'is-tripped' : ''}`}
            />
            <text x="11" y="4" textAnchor="start" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: INDICATOR LAMP (IEC 60617 H1) */}
      {comp.type === 'elec-lamp' && (() => {
        const lit = Boolean(runtime?.energized);
        const color = comp.config.lampColor ?? 'green';
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-12" className="iso-stroke" />
            <line x1="0" y1="12" x2="0" y2="22" className="iso-stroke" />
            <circle
              cx="0"
              cy="0"
              r="12"
              className={`iso-box ${lit ? `lamp-on lamp-${color}` : ''}`}
            />
            <line x1="-8.5" y1="-8.5" x2="8.5" y2="8.5" className="iso-stroke-thin" />
            <line x1="8.5" y1="-8.5" x2="-8.5" y2="8.5" className="iso-stroke-thin" />
            <text x="17" y="4" textAnchor="start" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: BUZZER / HORN (IEC 60617) */}
      {comp.type === 'elec-buzzer' && (() => {
        const on = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-10" className="iso-stroke" />
            <line x1="0" y1="10" x2="0" y2="22" className="iso-stroke" />
            <path
              d="M -6,-8 L 2,-8 L 12,-14 L 12,14 L 2,8 L -6,8 Z"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            {on && (
              <>
                <path d="M 16,-6 Q 20,0 16,6" className="elec-blade-closed" fill="none" />
                <path d="M 20,-10 Q 25,0 20,10" className="elec-blade-closed" fill="none" />
              </>
            )}
            <text x="-10" y="4" textAnchor="end" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: CHANGEOVER CONTACT (SPDT: COM 11 -> NC 12 / NO 14) */}
      {comp.type === 'elec-changeover' && (() => {
        const triggered = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="0" y1="-24" x2="0" y2="-8" className="iso-stroke" />
            <line x1="-14" y1="10" x2="-14" y2="24" className="iso-stroke" />
            <line x1="14" y1="10" x2="14" y2="24" className="iso-stroke" />
            <line x1="-14" y1="10" x2="-8" y2="10" className="iso-stroke-thin" />
            <line x1="14" y1="10" x2="8" y2="10" className="iso-stroke-thin" />
            <line
              x1="0"
              y1="-8"
              x2={triggered ? 11 : -11}
              y2="10"
              className={triggered ? 'elec-blade-closed' : 'iso-stroke'}
            />
            <text x="-19" y="18" textAnchor="end" className="iso-port-num">NC</text>
            <text x="19" y="18" textAnchor="start" className="iso-port-num">NO</text>
            <text x="10" y="-10" textAnchor="start" className="elec-tag-label">
              {comp.config.linkTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* ELECTRICAL: PROXIMITY SENSOR (3-WIRE: BN +24V, BU 0V, BK OUT) */}
      {comp.type === 'elec-proximity' && (() => {
        const on = Boolean(runtime?.energized);
        const kind = comp.config.sensorKind ?? 'magnetic';
        const glyph =
          kind === 'magnetic' ? 'M' : kind === 'inductive' ? 'L' : kind === 'capacitive' ? 'C' : 'O';
        return (
          <g>
            <line x1="-14" y1="-24" x2="-14" y2="-14" className="iso-stroke" />
            <line x1="14" y1="-24" x2="14" y2="-14" className="iso-stroke" />
            <line x1="0" y1="14" x2="0" y2="24" className="iso-stroke" />
            <rect
              x="-22"
              y="-14"
              width="44"
              height="28"
              className={`iso-box ${on ? 'elec-coil-on' : ''}`}
            />
            <polygon points="0,-10 5,-5 0,0 -5,-5" className="iso-stroke-thin iso-fill-bg" />
            <text x="-14" y="9" textAnchor="middle" className="iso-port-num">{glyph}</text>
            <text x="8" y="9" textAnchor="middle" className="elec-tag-label">
              {comp.config.linkTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* DIGITAL TECHNIQUE: LOGIC GATE (IEC 60617-12) */}
      {comp.type === 'logic-gate' && (() => {
        const gate = comp.config.gateKind ?? 'AND';
        const out = Boolean(runtime?.logicOut);
        const isNot = gate === 'NOT';
        const inverted = gate === 'NOT' || gate === 'NAND' || gate === 'NOR';
        const sym =
          gate === 'AND' || gate === 'NAND'
            ? '&'
            : gate === 'OR' || gate === 'NOR'
              ? '≥1'
              : gate === 'XOR'
                ? '=1'
                : '1';
        return (
          <g>
            {isNot ? (
              <line x1="-26" y1="0" x2="-18" y2="0" className="iso-stroke" />
            ) : (
              <>
                <line x1="-26" y1="-10" x2="-18" y2="-10" className="iso-stroke" />
                <line x1="-26" y1="10" x2="-18" y2="10" className="iso-stroke" />
              </>
            )}
            <line x1={inverted ? 22 : 18} y1="0" x2="26" y2="0" className="iso-stroke" />
            <rect
              x="-18"
              y="-18"
              width="36"
              height="36"
              className={`iso-box ${out ? 'elec-coil-on' : ''}`}
            />
            {inverted && (
              <circle cx="20" cy="0" r="3" className="iso-stroke-thin iso-fill-bg" />
            )}
            <text x="0" y="5" textAnchor="middle" className="iso-logic-glyph">
              {sym}
            </text>
            <text x="0" y="30" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* DIGITAL TECHNIQUE: RS LATCHING RELAY */}
      {comp.type === 'logic-rs' && (() => {
        const out = Boolean(runtime?.logicOut);
        return (
          <g>
            <line x1="-26" y1="-10" x2="-18" y2="-10" className="iso-stroke" />
            <line x1="-26" y1="10" x2="-18" y2="10" className="iso-stroke" />
            <line x1="18" y1="0" x2="26" y2="0" className="iso-stroke" />
            <rect
              x="-18"
              y="-18"
              width="36"
              height="36"
              className={`iso-box ${out ? 'elec-coil-on' : ''}`}
            />
            <text x="-13" y="-7" textAnchor="start" className="iso-port-num">S</text>
            <text x="-13" y="13" textAnchor="start" className="iso-port-num">R</text>
            <text x="4" y="4" textAnchor="middle" className="iso-label">RS</text>
            <text x="0" y="30" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* DIGITAL TECHNIQUE: PULSE / CLOCK GENERATOR */}
      {comp.type === 'logic-clock' && (() => {
        const out = Boolean(runtime?.logicOut);
        return (
          <g>
            <line x1="18" y1="0" x2="26" y2="0" className="iso-stroke" />
            <rect
              x="-18"
              y="-16"
              width="36"
              height="32"
              className={`iso-box ${out ? 'elec-coil-on' : ''}`}
            />
            <polyline
              points="-13,6 -13,-4 -5,-4 -5,6 3,6 3,-4 11,-4 11,6"
              className="iso-stroke-thin"
              fill="none"
            />
            <text x="0" y="-20" textAnchor="middle" className="iso-port-num">
              {(comp.config.periodSeconds ?? 2).toFixed(1)}s
            </text>
            <text x="0" y="29" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* PRESSURE-TO-ELECTRIC SWITCH (P/E) */}
      {comp.type === 'elec-pressure-switch' && (() => {
        const closed = Boolean(runtime?.energized);
        const isNC = comp.config.contactType === 'NC';
        const p1 = portPressures[portKey(comp.id, '1')] ?? 0;
        const thr = comp.config.thresholdBar ?? 4.0;
        return (
          <g>
            <line x1="-30" y1="0" x2="-18" y2="0" className="iso-stroke" />
            <rect x="-18" y="-14" width="22" height="28" className="iso-box" />
            <text x="-7" y="-2" textAnchor="middle" className="iso-port-num">P≥</text>
            <text x="-7" y="9" textAnchor="middle" className="iso-port-num">
              {thr.toFixed(1)}
            </text>
            {/* Dashed actuation link to contact */}
            <line x1="4" y1="0" x2="10" y2="0" className="iso-stroke-thin" strokeDasharray="2 2" />
            {/* Electrical contact on right */}
            <line x1="12" y1="-24" x2="12" y2="-10" className="iso-stroke" />
            <line x1="12" y1="10" x2="12" y2="24" className="iso-stroke" />
            {isNC && <line x1="12" y1="-10" x2="18" y2="-10" className="iso-stroke-thin" />}
            <line
              x1="12"
              y1="10"
              x2={closed ? 14 : 21}
              y2="-9"
              className={closed ? 'elec-blade-closed' : 'iso-stroke'}
            />
            <text x="0" y="-28" textAnchor="middle" className="iso-tag">
              {p1.toFixed(1)}b
            </text>
            <text x="0" y="37" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* DC VOLTMETER (0-24V) */}
      {comp.type === 'elec-voltmeter' && (() => {
        const v = runtime?.voltage ?? 0;
        const active = Math.abs(v) > 0.5;
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-15" className="iso-stroke" />
            <line x1="0" y1="15" x2="0" y2="22" className="iso-stroke" />
            <circle cx="0" cy="0" r="15" className={`iso-box ${active ? 'elec-coil-on' : ''}`} />
            <text x="0" y="-1" textAnchor="middle" className="iso-label">V</text>
            <text x="0" y="10" textAnchor="middle" className="iso-port-num">
              {v.toFixed(0)}V
            </text>
            <text x="20" y="4" textAnchor="start" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* DC AMMETER (mA) */}
      {comp.type === 'elec-ammeter' && (() => {
        const ma = runtime?.currentMa ?? 0;
        const active = ma > 0;
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-15" className="iso-stroke" />
            <line x1="0" y1="15" x2="0" y2="22" className="iso-stroke" />
            <circle cx="0" cy="0" r="15" className={`iso-box ${active ? 'elec-coil-on' : ''}`} />
            <text x="0" y="-1" textAnchor="middle" className="iso-label">A</text>
            <text x="0" y="10" textAnchor="middle" className="iso-port-num">
              {ma}mA
            </text>
            <text x="20" y="4" textAnchor="start" className="iso-label">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* GRAFCET (IEC 60848): STEP */}
      {comp.type === 'grafcet-step' && (() => {
        const active = Boolean(runtime?.energized);
        const init = Boolean(comp.config.initialStep);
        return (
          <g>
            <line x1="0" y1="-22" x2="0" y2="-17" className="iso-stroke" />
            <line x1="0" y1="17" x2="0" y2="22" className="iso-stroke" />
            <line x1="17" y1="0" x2="22" y2="0" className="iso-stroke" />
            <rect
              x="-17"
              y="-17"
              width="34"
              height="34"
              className={`iso-box ${active ? 'grafcet-step-active' : ''}`}
            />
            {init && (
              <rect
                x="-13"
                y="-13"
                width="26"
                height="26"
                fill="none"
                className="iso-stroke-thin"
              />
            )}
            <text x="0" y="4" textAnchor="middle" className="iso-label">
              {comp.label}
            </text>
            {active && (
              <circle cx="0" cy="11" r="3.2" fill="#2563eb" />
            )}
          </g>
        );
      })()}

      {/* GRAFCET (IEC 60848): TRANSITION */}
      {comp.type === 'grafcet-transition' && (() => {
        const firing = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="0" y1="-20" x2="0" y2="20" className="iso-stroke" />
            <line
              x1="-12"
              y1="0"
              x2="12"
              y2="0"
              stroke={firing ? '#16a34a' : 'var(--stroke)'}
              strokeWidth="3.2"
            />
            <text x="16" y="4" textAnchor="start" className="iso-tag">
              {comp.config.condition || '1'}
            </text>
          </g>
        );
      })()}

      {/* GRAFCET (IEC 60848): ACTION */}
      {comp.type === 'grafcet-action' && (() => {
        const active = Boolean(runtime?.energized);
        return (
          <g>
            <line x1="-38" y1="0" x2="-30" y2="0" className="iso-stroke" />
            <rect
              x="-30"
              y="-14"
              width="66"
              height="28"
              className={`iso-box ${active ? 'elec-coil-on' : ''}`}
            />
            <line x1="-14" y1="-14" x2="-14" y2="14" className="iso-stroke-thin" />
            <text x="-22" y="4" textAnchor="middle" className="iso-port-num">N</text>
            <text x="10" y="4" textAnchor="middle" className="iso-label">
              {comp.config.actionTag || comp.label}
            </text>
          </g>
        );
      })()}

      {/* LADDER OVERLAY BADGE WHEN LADDER MODE ACTIVE */}
      {ladderMode &&
        (comp.type === 'elec-contact' ||
          comp.type === 'elec-relay' ||
          comp.type === 'elec-solenoid') && (
          <text x="0" y="-28" textAnchor="middle" className="iso-port-num">
            {comp.type === 'elec-contact'
              ? comp.config.contactType === 'NC'
                ? '─┤/├─'
                : '─┤ ├─'
              : '─( )─'}
          </text>
        )}

      {/* T-JUNCTION / WIRE JUNCTION DOT */}
      {(comp.type === 'pneumatic-tee' || comp.type === 'elec-junction') && (
        <g>
          <circle cx="0" cy="0" r="11" fill="transparent" />
        </g>
      )}

      {/* SIMATIC PLC MODULE (LOGO! 8 / S7-1200 / S7-1500 — TIA PORTAL) */}
      {comp.type === 'plc-s7-1200' && (() => {
        const plcRt = runtime?.plcRuntime;
        const prog = comp.config.plcProgram;
        const lang = prog?.language ?? 'LAD';
        const spec = getPlcModelSpec(prog?.model);
        const hw = spec.width / 2;
        const hh = spec.height / 2;
        const isWide = spec.id === 's7-1511c';
        const pitch = isWide ? 18 : 20;
        const startX = isWide ? -100 : -70;
        const hasForce = Boolean(prog?.forcedBits && Object.keys(prog.forcedBits).length > 0);
        return (
          <g>
            {/* Outer chassis */}
            <rect x={-hw + 4} y={-hh + 4} width={spec.width - 8} height={spec.height - 8} rx="5" className="iso-box plc-chassis" />
            {/* Top & bottom terminal strips */}
            <rect x={-hw + 10} y={-hh + 8} width={spec.width - 20} height="19" rx="2" className="plc-strip" />
            <rect x={-hw + 10} y={hh - 27} width={spec.width - 20} height="19" rx="2" className="plc-strip" />

            {/* Input terminals + live green LEDs */}
            {spec.inputs.map((addr, i) => {
              const x = startX + i * pitch;
              const on = Boolean(plcRt?.inputs[addr]);
              const lbl = addr.slice(2);
              return (
                <g key={addr}>
                  <line x1={x} y1={-hh} x2={x} y2={-hh + 8} className="iso-stroke" />
                  <circle cx={x} cy={-hh + 15} r="2.7" className={`plc-svg-led ${on ? 'is-on' : ''}`} />
                  <text x={x} y={-hh + 24} textAnchor="middle" className="plc-pin-text">
                    {isWide ? lbl : `.${i}`}
                  </text>
                </g>
              );
            })}

            {/* Center CPU faceplate */}
            <text x={-hw + 14} y="-12" className="plc-brand-svg">{spec.brand}</text>
            <text x={-hw + 14} y="1" className="plc-model-svg">{spec.shortName}</text>
            <text x={-hw + 14} y="14" className="iso-port-num">
              {comp.label} • {lang}{hasForce ? ' • FORCE' : ''}
            </text>
            {/* RUN/STOP LED */}
            <circle cx={hw - 50} cy="-14" r="3.2" className={`plc-svg-led ${running ? 'is-on' : ''}`} />
            <text x={hw - 44} y="-11" className="plc-pin-text">{running ? 'RUN' : 'STOP'}</text>
            <text x={hw - 26} y="1" textAnchor="end" className="plc-pin-text">
              2×Click: TIA
            </text>

            {/* Analog input terminals on right edge (%IW64, %IW66) */}
            {spec.analogs.map((iwAddr, i) => {
              const y = i === 0 ? -16 : 16;
              const raw = plcRt?.analogInputs?.[iwAddr] ?? 0;
              return (
                <g key={iwAddr}>
                  <line x1={hw - 4} y1={y} x2={hw} y2={y} className="iso-stroke" />
                  <text x={hw - 8} y={y + 3} textAnchor="end" className="plc-pin-text">
                    AI{i}{raw > 0 ? '*' : ''}
                  </text>
                </g>
              );
            })}

            {/* Output terminals + live green LEDs */}
            {spec.outputs.map((addr, i) => {
              const x = startX + i * pitch;
              const on = Boolean(plcRt?.outputs[addr]);
              const lbl = addr.slice(2);
              return (
                <g key={addr}>
                  <text x={x} y={hh - 19} textAnchor="middle" className="plc-pin-text">
                    {isWide ? lbl : `.${i}`}
                  </text>
                  <circle cx={x} cy={hh - 13} r="2.7" className={`plc-svg-led ${on ? 'is-on' : ''}`} />
                  <line x1={x} y1={hh - 8} x2={x} y2={hh} className="iso-stroke" />
                </g>
              );
            })}
            <text x={-hw + 12} y={-hh + 20} textAnchor="start" className="plc-pin-text">I</text>
            <text x={-hw + 12} y={hh - 14} textAnchor="start" className="plc-pin-text">Q</text>
          </g>
        );
      })()}

      {/* ANALOG PRESSURE TRANSMITTER (0-10 bar -> 0-10V / 0-27648) */}
      {comp.type === 'elec-analog-pressure' && (() => {
        const bar = runtime?.analogEng ?? 0;
        const volts = bar;
        return (
          <g>
            <line x1="0" y1="14" x2="0" y2="24" className="iso-stroke" />
            <line x1="20" y1="0" x2="28" y2="0" className="iso-stroke" />
            <rect x="-20" y="-16" width="40" height="30" rx="3" className="iso-box" />
            <text x="0" y="-4" textAnchor="middle" className="iso-label">PT</text>
            <text x="0" y="7" textAnchor="middle" className="iso-port-num">
              {bar.toFixed(1)}b
            </text>
            <text x="0" y="-21" textAnchor="middle" className="iso-tag">
              {comp.label} ({volts.toFixed(1)}V)
            </text>
          </g>
        );
      })()}

      {/* ANALOG LINEAR POSITION SENSOR (0-100% -> 0-10V / 0-27648) */}
      {comp.type === 'elec-analog-position' && (() => {
        const pct = runtime?.analogEng ?? 0;
        return (
          <g>
            <line x1="22" y1="0" x2="30" y2="0" className="iso-stroke" />
            <rect x="-24" y="-14" width="46" height="28" rx="3" className="iso-box" />
            <text x="-1" y="-2" textAnchor="middle" className="iso-label">
              x({comp.config.linkTag || 'A'})
            </text>
            <text x="-1" y="9" textAnchor="middle" className="iso-port-num">
              {Math.round(pct)}%
            </text>
            <text x="0" y="-19" textAnchor="middle" className="iso-tag">
              {comp.label}
            </text>
          </g>
        );
      })()}

      {/* CANVAS ANNOTATION: TEXT NOTE */}
      {comp.type === 'text-note' && (
        <g>
          <rect
            x="-58"
            y="-14"
            width="116"
            height="28"
            rx="3"
            className="note-hit-box"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            className="canvas-note-text"
            style={{ fontSize: `${comp.config.fontSize ?? 13}px` }}
          >
            {comp.config.noteText || comp.label}
          </text>
        </g>
      )}

      {/* PORTS */}
      {ports.map((port) => {
        const pk = portKey(comp.id, port.id);
        const isElectric = port.kind === 'electric';
        const pressure = isElectric ? 0 : (portPressures[pk] ?? 0);
        const pressurized = !isElectric && pressure >= 1.8;
        const energized = isElectric && Boolean(energizedPorts?.[pk]);
        const isWireStart =
          wiringFrom?.compId === comp.id && wiringFrom?.portId === port.id;
        const portDx =
          port.kind === 'pilot' && runtime
            ? port.dx + getValveSpoolShiftX(comp, runtime)
            : port.dx;

        return (
          <g
            key={port.id}
            transform={`translate(${portDx}, ${port.dy})`}
            className="iso-port-group"
            onClick={(e) => onPortClick(e, comp.id, port.id)}
            onPointerDown={(e) => {
              if (comp.type !== 'pneumatic-tee' && comp.type !== 'elec-junction') {
                e.stopPropagation();
              }
            }}
            onPointerEnter={() =>
              onPortHover?.({
                compId: comp.id,
                compLabel: comp.label,
                portId: port.id,
                portLabel: port.label,
                isElectric,
                pressure,
                energized,
                flowLpm: comp.type === 'flow-meter' ? runtime?.flowLpm : undefined,
              })
            }
            onPointerLeave={() => onPortHover?.(null)}
          >
            <circle
              r={
                comp.type === 'pneumatic-tee' || comp.type === 'elec-junction'
                  ? isWireStart
                    ? 7
                    : 5
                  : isWireStart
                    ? 6.5
                    : 4.5
              }
              className={`iso-port ${
                comp.type === 'pneumatic-tee' || comp.type === 'elec-junction'
                  ? 'iso-junction-dot'
                  : ''
              } ${pressurized ? 'is-pressurized' : ''} ${
                energized ? 'is-energized' : ''
              } ${isWireStart ? 'is-wiring' : ''}`}
            />
            <title>
              {isElectric
                ? `Terminal ${port.label}: ${energized ? '24V' : '0V / Open'}`
                : `Port ${port.label}: ${pressure.toFixed(2)} bar`}
            </title>
          </g>
        );
      })}

      {/* Fault badge indicator when a live fault is injected */}
      {comp.fault && comp.fault !== 'none' && (
        <g className="fault-badge" transform={`translate(${haloWidth / 2 - 4}, ${-spec.height / 2 - 4})`}>
          <circle cx="0" cy="0" r="7" fill="#dc2626" stroke="#fff" strokeWidth="1.2" />
          <text x="0" y="3.5" textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="700">
            !
          </text>
          <title>Active Fault: {comp.fault}</title>
        </g>
      )}

      {/* No floating text hint on buttons to keep CAD canvas clean */}
    </g>
  );
};
