import React from 'react';
import { COMPONENT_SPECS, portKey } from '../engine/components';
import type { CircuitComponent, ComponentRuntimeState } from '../engine/types';

interface IsoSymbolProps {
  comp: CircuitComponent;
  runtime?: ComponentRuntimeState;
  portPressures: Record<string, number>;
  selected: boolean;
  wiringFrom: { compId: string; portId: string } | null;
  running: boolean;
  onPointerDownBody: (e: React.PointerEvent, comp: CircuitComponent) => void;
  onPortClick: (e: React.MouseEvent, compId: string, portId: string) => void;
  onButtonDown: (comp: CircuitComponent) => void;
  onButtonUp: (comp: CircuitComponent) => void;
}

export const IsoSymbol: React.FC<IsoSymbolProps> = ({
  comp,
  runtime,
  portPressures,
  selected,
  wiringFrom,
  running,
  onPointerDownBody,
  onPortClick,
  onButtonDown,
  onButtonUp,
}) => {
  const spec = COMPONENT_SPECS[comp.type];
  const valvePos = runtime?.valvePos ?? 0;
  const pressed = runtime?.manualPressed ?? false;
  const conflict = runtime?.signalConflict ?? false;

  const isManual32 =
    comp.type === 'valve-32' &&
    (comp.config.actuation32 ?? 'pushbutton') === 'pushbutton';

  return (
    <g
      transform={`translate(${comp.x}, ${comp.y})`}
      className={`iso-comp ${selected ? 'is-selected' : ''} ${conflict ? 'is-conflict' : ''}`}
      onPointerDown={(e) => onPointerDownBody(e, comp)}
    >
      {/* Selection halo */}
      {selected && (
        <rect
          x={-spec.width / 2 - 6}
          y={-spec.height / 2 - 6}
          width={spec.width + 12}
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

      {/* 3/2-WAY VALVE */}
      {comp.type === 'valve-32' && (
        <g>
          {/* Left box (actuated pos=1) */}
          <rect
            x="-32"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          {/* Right box (resting pos=0) */}
          <rect
            x="0"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box arrows (1->2 open, 3 blocked for NC) */}
          <line x1="-10" y1="14" x2="-16" y2="-12" className="iso-stroke-thin" />
          <polygon points="-16,-14 -19,-7 -12,-9" className="iso-arrow" />
          <line x1="-24" y1="14" x2="-24" y2="6" className="iso-stroke-thin" />
          <line x1="-28" y1="6" x2="-20" y2="6" className="iso-stroke-thin" />

          {/* Right box arrows (2->3 exhaust, 1 blocked for NC) */}
          <line x1="16" y1="-12" x2="8" y2="12" className="iso-stroke-thin" />
          <polygon points="8,14 13,8 6,6" className="iso-arrow" />
          <line x1="22" y1="14" x2="22" y2="6" className="iso-stroke-thin" />
          <line x1="18" y1="6" x2="26" y2="6" className="iso-stroke-thin" />

          {/* Port stems */}
          <line x1="0" y1="-18" x2="0" y2="-26" className="iso-stroke" />
          <line x1="12" y1="18" x2="12" y2="26" className="iso-stroke" />
          <line x1="-12" y1="18" x2="-12" y2="26" className="iso-stroke" />
          {/* Exhaust triangle on port 3 */}
          <polygon points="-12,26 -16,32 -8,32" className="iso-exhaust" />

          {/* Right spring return */}
          <polyline
            points="32,0 35,-6 38,6 41,-6 44,6 47,0"
            className="iso-stroke-thin"
            fill="none"
          />

          {/* Left actuation symbol */}
          {(comp.config.actuation32 ?? 'pushbutton') === 'pushbutton' && (
            <g
              className={`pushbutton-hit ${pressed ? 'is-pressed' : ''}`}
              onPointerDown={(e) => {
                if (running) {
                  e.stopPropagation();
                  onButtonDown(comp);
                }
              }}
              onPointerUp={(e) => {
                if (running) {
                  e.stopPropagation();
                  onButtonUp(comp);
                }
              }}
              onPointerLeave={() => {
                if (running && !comp.config.detent && pressed) {
                  onButtonUp(comp);
                }
              }}
            >
              <rect
                x="-52"
                y="-14"
                width="20"
                height="28"
                rx="4"
                className={`iso-btn ${pressed ? 'is-pressed' : ''}`}
              />
              <line x1="-44" y1="0" x2="-32" y2="0" className="iso-stroke" />
              <path d="M -44,-9 A 5,9 0 0 0 -44,9" className="iso-stroke" fill="none" />
              {comp.config.detent && (
                <circle cx="-42" cy="-10" r="2.2" className="iso-detent-dot" />
              )}
            </g>
          )}
          {comp.config.actuation32 === 'roller' && (
            <g>
              <line x1="-42" y1="0" x2="-32" y2="0" className="iso-stroke" />
              <circle
                cx="-45"
                cy="0"
                r="5"
                className={`iso-stroke ${runtime?.rollerActive ? 'iso-fill-accent' : 'iso-fill-bg'}`}
              />
              <text x="-45" y="-10" textAnchor="middle" className="iso-tag">
                {comp.config.rollerTarget || 'a?'}
              </text>
            </g>
          )}
          {comp.config.actuation32 === 'pilot' && (
            <polygon points="-32,-7 -44,0 -32,7" className="iso-stroke iso-fill-bg" />
          )}

          <text x="0" y="42" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
      )}

      {/* 5/2-WAY VALVE */}
      {comp.type === 'valve-52' && (
        <g>
          {/* Left box (pos=1: 1->4, 2->3) */}
          <rect
            x="-40"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          {/* Right box (pos=0: 1->2, 4->5) */}
          <rect
            x="0"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box flow symbols */}
          <line x1="-20" y1="14" x2="-30" y2="-12" className="iso-stroke-thin" />
          <polygon points="-31,-14 -33,-7 -26,-9" className="iso-arrow" />
          <line x1="-10" y1="-12" x2="-26" y2="12" className="iso-stroke-thin" />
          <polygon points="-27,14 -21,10 -27,6" className="iso-arrow" />

          {/* Right box flow symbols */}
          <line x1="20" y1="14" x2="30" y2="-12" className="iso-stroke-thin" />
          <polygon points="31,-14 26,-9 33,-7" className="iso-arrow" />
          <line x1="10" y1="-12" x2="26" y2="12" className="iso-stroke-thin" />
          <polygon points="27,14 27,6 21,10" className="iso-arrow" />

          {/* Port stems */}
          <line x1="-16" y1="-18" x2="-16" y2="-26" className="iso-stroke" />
          <line x1="16" y1="-18" x2="16" y2="-26" className="iso-stroke" />
          <line x1="0" y1="18" x2="0" y2="26" className="iso-stroke" />
          <line x1="-20" y1="18" x2="-20" y2="26" className="iso-stroke" />
          <line x1="20" y1="18" x2="20" y2="26" className="iso-stroke" />
          <polygon points="-20,26 -24,32 -16,32" className="iso-exhaust" />
          <polygon points="20,26 16,32 24,32" className="iso-exhaust" />

          {/* Left pilot 14 */}
          <polygon points="-40,-7 -52,0 -40,7" className="iso-stroke iso-fill-bg" />
          <text x="-46" y="-11" textAnchor="middle" className="iso-port-num">14</text>

          {/* Right pilot 12 or Spring */}
          {(comp.config.actuation52 ?? 'double-pilot') === 'double-pilot' ? (
            <>
              <polygon points="40,-7 52,0 40,7" className="iso-stroke iso-fill-bg" />
              <text x="46" y="-11" textAnchor="middle" className="iso-port-num">12</text>
            </>
          ) : (
            <polyline
              points="40,0 43,-6 46,6 49,-6 52,6 55,0"
              className="iso-stroke-thin"
              fill="none"
            />
          )}

          {conflict && (
            <g transform="translate(0, -38)">
              <rect x="-46" y="-10" width="92" height="18" rx="9" className="conflict-badge" />
              <text x="0" y="3" textAnchor="middle" className="conflict-text">
                ⚠ SIGNAL CONFLICT
              </text>
            </g>
          )}

          <text x="0" y="42" textAnchor="middle" className="iso-label">
            {comp.label}
          </text>
        </g>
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

      {/* DOUBLE-ACTING CYLINDER */}
      {comp.type === 'cylinder-da' && (() => {
        const pos = runtime?.position ?? 0;
        const pA = runtime?.chamberA ?? 0;
        const pB = runtime?.chamberB ?? 0;
        const pistonX = -48 + pos * 62; // travels from -48 to +14 inside barrel (-62..+32)
        const strokeBarX = 32;
        return (
          <g>
            {/* Limit switch ruler above rod */}
            <line x1="36" y1="-24" x2="98" y2="-24" className="iso-ruler" />
            {comp.config.limitStart && (
              <g transform="translate(36, -24)">
                <line x1="0" y1="-5" x2="0" y2="5" className="iso-stroke-thin" />
                <text
                  x="0"
                  y="-9"
                  textAnchor="middle"
                  className={`iso-limit ${pos <= 0.03 ? 'is-active' : ''}`}
                >
                  {comp.config.limitStart}
                </text>
              </g>
            )}
            {comp.config.limitEnd && (
              <g transform="translate(98, -24)">
                <line x1="0" y1="-5" x2="0" y2="5" className="iso-stroke-thin" />
                <text
                  x="0"
                  y="-9"
                  textAnchor="middle"
                  className={`iso-limit ${pos >= 0.97 ? 'is-active' : ''}`}
                >
                  {comp.config.limitEnd}
                </text>
              </g>
            )}

            {/* Chamber pressure shading */}
            <rect
              x="-62"
              y="-15"
              width={Math.max(2, pistonX - -62)}
              height="30"
              className="iso-chamber-fill"
              style={{ opacity: Math.min(0.45, (pA / 6) * 0.45) }}
            />
            <rect
              x={pistonX + 8}
              y="-15"
              width={Math.max(2, strokeBarX - (pistonX + 8))}
              height="30"
              className="iso-chamber-fill"
              style={{ opacity: Math.min(0.45, (pB / 6) * 0.45) }}
            />

            {/* Barrel */}
            <rect x="-62" y="-16" width="94" height="32" className="iso-box-clear" />

            {/* Piston + Rod */}
            <rect x={pistonX} y="-15" width="8" height="30" className="iso-piston" />
            <rect x={pistonX + 8} y="-4" width={76} height="8" className="iso-rod" />
            <rect x={pistonX + 84} y="-7" width="5" height="14" rx="1" className="iso-piston" />

            {/* Port stems */}
            <line x1="-52" y1="16" x2="-52" y2="26" className="iso-stroke" />
            <line x1="24" y1="16" x2="24" y2="26" className="iso-stroke" />

            <text x="-15" y="-22" textAnchor="middle" className="iso-label">
              {comp.label} ({Math.round(pos * 100)}%)
            </text>
          </g>
        );
      })()}

      {/* PORTS */}
      {spec.ports.map((port) => {
        if (
          comp.type === 'valve-52' &&
          (comp.config.actuation52 ?? 'double-pilot') === 'single-pilot' &&
          port.id === '12'
        ) {
          return null;
        }
        if (
          comp.type === 'valve-32' &&
          (comp.config.actuation32 ?? 'pushbutton') !== 'pilot' &&
          port.id === '12'
        ) {
          return null;
        }
        const pressure = portPressures[portKey(comp.id, port.id)] ?? 0;
        const pressurized = pressure >= 1.8;
        const isWireStart =
          wiringFrom?.compId === comp.id && wiringFrom?.portId === port.id;

        return (
          <g
            key={port.id}
            transform={`translate(${port.dx}, ${port.dy})`}
            className="iso-port-group"
            onClick={(e) => onPortClick(e, comp.id, port.id)}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <circle
              r={isWireStart ? 6.5 : 4.5}
              className={`iso-port ${pressurized ? 'is-pressurized' : ''} ${
                isWireStart ? 'is-wiring' : ''
              }`}
            />
            <title>
              Port {port.label}: {pressure.toFixed(1)} bar
            </title>
          </g>
        );
      })}

      {/* Quick hint on manual button when running */}
      {running && isManual32 && (
        <text x="-42" y="-20" textAnchor="middle" className="iso-btn-hint">
          {comp.config.detent ? (pressed ? 'ON' : 'OFF') : 'HOLD'}
        </text>
      )}
    </g>
  );
};
