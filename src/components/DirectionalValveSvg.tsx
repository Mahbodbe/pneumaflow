import React from 'react';
import type {
  CircuitComponent,
  ComponentRuntimeState,
  PortTerminator,
  ValveSideConfig,
} from '../engine/types';
import {
  getSideActuatorSlots,
  getSideSlotY,
  isDetentSide,
  type ResolvedValveConfig,
} from '../engine/valveConfig';

interface DirectionalValveSvgProps {
  rv: ResolvedValveConfig;
  label?: string;
  runtime?: ComponentRuntimeState;
  running?: boolean;
  comp?: CircuitComponent;
  onButtonDown?: (comp: CircuitComponent, side: 'left' | 'right') => void;
  onButtonUp?: (comp: CircuitComponent, side: 'left' | 'right') => void;
}

function renderSideActuation(
  side: 'left' | 'right',
  cfg: ValveSideConfig,
  edgeX: number,
  pilotPortId: string,
  opts: {
    pressed: boolean;
    rollerActive: boolean;
    running: boolean;
    comp?: CircuitComponent;
    onButtonDown?: (comp: CircuitComponent, side: 'left' | 'right') => void;
    onButtonUp?: (comp: CircuitComponent, side: 'left' | 'right') => void;
  }
) {
  const dir = side === 'left' ? -1 : 1;
  const elements: React.ReactNode[] = [];
  const slots = getSideActuatorSlots(cfg);
  const total = slots.length;
  const compact = total >= 2;
  const tight = total >= 3;
  const rowY = (slot: (typeof slots)[number]) =>
    getSideSlotY(slots.indexOf(slot), total);

  // 1. Pneumatic Pilot or Solenoid (parallel row, directly attached to valve edge)
  if (cfg.pneumaticElectric === 'pilot') {
    const y = rowY('pneumaticElectric');
    const tipX = edgeX + dir * 13;
    const h = tight ? 4 : compact ? 5.5 : 7;
    elements.push(
      <g key={`${side}-pilot`} transform={`translate(0, ${y})`}>
        <polygon
          points={`${edgeX},${-h} ${tipX},0 ${edgeX},${h}`}
          className="iso-stroke iso-fill-bg"
        />
        <text
          x={edgeX + dir * 6.5}
          y={-h - 2.5}
          textAnchor="middle"
          className="iso-port-num"
        >
          {pilotPortId}
        </text>
      </g>
    );
  } else if (cfg.pneumaticElectric === 'solenoid') {
    const y = rowY('pneumaticElectric');
    const x0 = dir === -1 ? edgeX - 16 : edgeX;
    const h = tight ? 4.5 : compact ? 6.5 : 8;
    elements.push(
      <g key={`${side}-solenoid`} transform={`translate(0, ${y})`}>
        <rect
          x={x0}
          y={-h}
          width="16"
          height={h * 2}
          className="iso-stroke iso-fill-bg"
        />
        <line
          x1={x0 + 3}
          y1={h}
          x2={x0 + 13}
          y2={-h}
          className="iso-stroke-thin"
        />
        {cfg.solenoidLabel && (
          <text
            x={x0 + 8}
            y={-h - 2.5}
            textAnchor="middle"
            className="iso-tag"
          >
            {cfg.solenoidLabel}
          </text>
        )}
      </g>
    );
  }

  // 2. Mechanical (roller, idle-roller, plunger — parallel row directly attached to valve edge)
  if (cfg.mechanical !== 'none') {
    const y = rowY('mechanical');
    const stemEnd = edgeX + dir * 10;
    const r = tight ? 3.2 : compact ? 4 : 5;
    if (cfg.mechanical === 'roller') {
      const cx = stemEnd + dir * (r + 0.5);
      elements.push(
        <g key={`${side}-mech`} transform={`translate(0, ${y})`}>
          <line x1={edgeX} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
          <circle
            cx={cx}
            cy="0"
            r={r}
            className={`iso-stroke ${opts.rollerActive ? 'iso-fill-accent' : 'iso-fill-bg'}`}
          />
          <text
            x={cx + dir * (tight ? 8 : 0)}
            y={tight ? 3 : -r - 3}
            textAnchor={tight ? (dir === 1 ? 'start' : 'end') : 'middle'}
            className="iso-tag"
          >
            {cfg.rollerTarget || 'a?'}
          </text>
        </g>
      );
    } else if (cfg.mechanical === 'idle-roller') {
      const kneeX = edgeX + dir * 7;
      const cx = kneeX + dir * 5;
      elements.push(
        <g key={`${side}-mech`} transform={`translate(0, ${y})`}>
          <polyline
            points={`${edgeX},0 ${kneeX},0 ${cx},${tight ? -3 : -5}`}
            className="iso-stroke"
            fill="none"
          />
          <circle
            cx={cx}
            cy={tight ? -3 : -5}
            r={r}
            className={`iso-stroke ${opts.rollerActive ? 'iso-fill-accent' : 'iso-fill-bg'}`}
          />
          <text
            x={cx + dir * (tight ? 8 : 0)}
            y={tight ? 2 : -11}
            textAnchor={tight ? (dir === 1 ? 'start' : 'end') : 'middle'}
            className="iso-tag"
          >
            {cfg.rollerTarget || 'a?'}
          </text>
        </g>
      );
    } else if (cfg.mechanical === 'plunger') {
      const h = tight ? 4 : compact ? 6 : 8;
      elements.push(
        <g key={`${side}-mech`} transform={`translate(0, ${y})`}>
          <line x1={edgeX} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
          <line x1={stemEnd} y1={-h} x2={stemEnd} y2={h} className="iso-stroke" />
          {cfg.rollerTarget && (
            <text x={stemEnd + dir * 6} y="3" textAnchor={dir === 1 ? 'start' : 'end'} className="iso-tag">
              {cfg.rollerTarget}
            </text>
          )}
        </g>
      );
    }
  }

  // 3. Manual actuation (parallel row directly attached to valve edge)
  if (cfg.manual !== 'none') {
    const y = rowY('manual');
    const isDetent = isDetentSide(cfg);
    const boxX = dir === -1 ? edgeX - 20 : edgeX;
    const stemEnd = edgeX + dir * 12;
    const btnHalfH = tight ? 5.5 : compact ? 8 : 14;
    const arcHalfH = tight ? 4 : compact ? 6 : 9;
    const interactive = Boolean(
      opts.running && opts.comp && opts.onButtonDown && opts.onButtonUp
    );

    elements.push(
      <g
        key={`${side}-manual`}
        transform={`translate(0, ${y})`}
        className={`pushbutton-hit ${opts.pressed ? 'is-pressed' : ''}`}
        onPointerDown={(e) => {
          if (interactive && opts.comp && opts.onButtonDown) {
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore if synthetic event
            }
            opts.onButtonDown(opts.comp, side);
          }
        }}
        onPointerUp={(e) => {
          if (interactive && opts.comp && opts.onButtonUp) {
            e.stopPropagation();
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
            opts.onButtonUp(opts.comp, side);
          }
        }}
        onPointerCancel={(e) => {
          if (interactive && !isDetent && opts.pressed && opts.comp && opts.onButtonUp) {
            e.stopPropagation();
            opts.onButtonUp(opts.comp, side);
          }
        }}
      >
        <rect
          x={boxX}
          y={-btnHalfH}
          width="20"
          height={btnHalfH * 2}
          rx={tight ? 2.5 : 4}
          className={`iso-btn ${opts.pressed ? 'is-pressed' : ''}`}
        />

        {(cfg.manual === 'pushbutton' || cfg.manual === 'detent-button') && (
          <>
            <line x1={edgeX} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
            <path
              d={
                dir === -1
                  ? `M ${stemEnd},${-arcHalfH} A 4,${arcHalfH} 0 0 0 ${stemEnd},${arcHalfH}`
                  : `M ${stemEnd},${-arcHalfH} A 4,${arcHalfH} 0 0 1 ${stemEnd},${arcHalfH}`
              }
              className="iso-stroke"
              fill="none"
            />
            {cfg.manual === 'detent-button' && (
              <polyline
                points={`${edgeX + dir * 4},-2 ${edgeX + dir * 6.5},-4.5 ${edgeX + dir * 9},-2`}
                className="iso-stroke-thin"
                fill="none"
              />
            )}
          </>
        )}

        {cfg.manual === 'lever' && (
          <>
            <line x1={edgeX} y1="0" x2={edgeX + dir * 7} y2="0" className="iso-stroke" />
            <line
              x1={edgeX + dir * 7}
              y1={tight ? 3 : compact ? 4 : 6}
              x2={edgeX + dir * 15}
              y2={tight ? -4 : compact ? -6 : -9}
              className="iso-stroke"
            />
            <circle
              cx={edgeX + dir * 15}
              cy={tight ? -4 : compact ? -6 : -9}
              r={tight ? 1.8 : compact ? 2.2 : 2.6}
              className="iso-stroke iso-fill-bg"
            />
          </>
        )}

        {cfg.manual === 'pedal' && (
          <>
            <line x1={edgeX} y1="0" x2={edgeX + dir * 9} y2="0" className="iso-stroke" />
            <polyline
              points={`${edgeX + dir * 9},${tight ? -3.5 : compact ? -5 : -7} ${edgeX + dir * 15},${tight ? 2.5 : compact ? 3.5 : 5} ${edgeX + dir * 11},${tight ? 4 : compact ? 5.5 : 8}`}
              className="iso-stroke"
              fill="none"
            />
          </>
        )}
      </g>
    );
  }

  // 4. Spring return (parallel row directly attached to valve edge)
  if (cfg.springReturn) {
    const y = rowY('spring');
    const amp = tight ? 3.2 : compact ? 4.5 : 6;
    const pts = [
      `${edgeX},${y}`,
      `${edgeX + dir * 3},${y - amp}`,
      `${edgeX + dir * 6},${y + amp}`,
      `${edgeX + dir * 9},${y - amp}`,
      `${edgeX + dir * 12},${y + amp}`,
      `${edgeX + dir * 15},${y}`,
    ].join(' ');
    elements.push(
      <polyline
        key={`${side}-spring`}
        points={pts}
        className="iso-stroke-thin"
        fill="none"
      />
    );
  }

  return elements;
}

function renderPortStem(
  pid: string,
  x: number,
  side: 'top' | 'bottom',
  term: PortTerminator = 'none'
) {
  const yStart = side === 'top' ? -18 : 18;
  const yEnd = side === 'top' ? -26 : 26;
  const numY = side === 'top' ? -29 : 34;
  const numX = term !== 'none' ? x + 8 : x - 6;

  return (
    <g key={`port-stem-${pid}`}>
      <line x1={x} y1={yStart} x2={x} y2={yEnd} className="iso-stroke" />
      <text
        x={numX}
        y={numY}
        textAnchor={term !== 'none' ? 'start' : 'end'}
        className="iso-port-num"
      >
        {pid}
      </text>
      {term === 'exhaust' && side === 'bottom' && (
        <polygon
          points={`${x - 5},26 ${x + 5},26 ${x},34`}
          className="iso-stroke-thin iso-fill-bg"
        />
      )}
      {term === 'exhaust' && side === 'top' && (
        <polygon
          points={`${x - 5},-26 ${x + 5},-26 ${x},-34`}
          className="iso-stroke-thin iso-fill-bg"
        />
      )}
      {term === 'silencer' && side === 'bottom' && (
        <g>
          <polygon
            points={`${x - 5},26 ${x + 5},26 ${x},34`}
            className="iso-stroke-thin iso-fill-bg"
          />
          <line
            x1={x - 6}
            y1={36}
            x2={x + 6}
            y2={36}
            className="iso-stroke-thin"
            strokeDasharray="2 1.5"
          />
        </g>
      )}
      {term === 'silencer' && side === 'top' && (
        <g>
          <polygon
            points={`${x - 5},-26 ${x + 5},-26 ${x},-34`}
            className="iso-stroke-thin iso-fill-bg"
          />
          <line
            x1={x - 6}
            y1={-36}
            x2={x + 6}
            y2={-36}
            className="iso-stroke-thin"
            strokeDasharray="2 1.5"
          />
        </g>
      )}
      {term === 'plugged' && (
        <line
          x1={x - 5}
          y1={yEnd}
          x2={x + 5}
          y2={yEnd}
          className="iso-stroke"
        />
      )}
    </g>
  );
}

export const DirectionalValveSvg: React.FC<DirectionalValveSvgProps> = ({
  rv,
  label,
  runtime,
  running = false,
  comp,
  onButtonDown,
  onButtonUp,
}) => {
  const valvePos = runtime?.valvePos ?? 0;
  const conflict = runtime?.signalConflict ?? false;
  const is53 = rv.body === '5/3';
  const is42or52 = rv.body === '4/2' || rv.body === '5/2';
  const halfW = is53 ? 57 : is42or52 ? 40 : 32;
  const boxW = is53 ? 38 : is42or52 ? 40 : 32;

  // FluidSIM-style in-frame spool swap:
  // Outer boxes, side actuators, and ALL ports (working + pilot 12/14) stay anchored to pipes,
  // while the internal flow symbols swap so the active flow path aligns directly with the ports.
  const swapped2Pos = Boolean(runtime) && !is53 && valvePos === 1;
  const shiftLeftIn2Pos = swapped2Pos ? boxW : 0;
  const shiftRightIn2Pos = swapped2Pos ? -boxW : 0;

  const shiftLeft53 =
    Boolean(runtime) && is53 ? (valvePos === 1 ? boxW : 0) : 0;
  const shiftCenter53 =
    Boolean(runtime) && is53
      ? valvePos === 1
        ? -boxW
        : valvePos === 2
          ? boxW
          : 0
      : 0;
  const shiftRight53 =
    Boolean(runtime) && is53 ? (valvePos === 2 ? -boxW : 0) : 0;

  return (
    <g>
      {/* STATIONARY PORT STEMS & TERMINATORS (anchored to connected pipes) */}
      {rv.body === '2/2' && (
        <g>
          {renderPortStem('2', 16, 'top', rv.portTerminators['2'])}
          {renderPortStem('1', 16, 'bottom', rv.portTerminators['1'])}
        </g>
      )}
      {rv.body === '3/2' && (
        <g>
          {renderPortStem('2', 9, 'top', rv.portTerminators['2'])}
          {renderPortStem('1', 9, 'bottom', rv.portTerminators['1'])}
          {renderPortStem('3', 23, 'bottom', rv.portTerminators['3'])}
        </g>
      )}
      {rv.body === '4/2' && (
        <g>
          {renderPortStem('4', 12, 'top', rv.portTerminators['4'])}
          {renderPortStem('2', 28, 'top', rv.portTerminators['2'])}
          {renderPortStem('1', 12, 'bottom', rv.portTerminators['1'])}
          {renderPortStem('3', 28, 'bottom', rv.portTerminators['3'])}
        </g>
      )}
      {rv.body === '5/2' && (
        <g>
          {renderPortStem('4', 12, 'top', rv.portTerminators['4'])}
          {renderPortStem('2', 28, 'top', rv.portTerminators['2'])}
          {renderPortStem('5', 8, 'bottom', rv.portTerminators['5'])}
          {renderPortStem('1', 20, 'bottom', rv.portTerminators['1'])}
          {renderPortStem('3', 32, 'bottom', rv.portTerminators['3'])}
        </g>
      )}
      {rv.body === '5/3' && (
        <g>
          {renderPortStem('4', -8, 'top', rv.portTerminators['4'])}
          {renderPortStem('2', 8, 'top', rv.portTerminators['2'])}
          {renderPortStem('5', -12, 'bottom', rv.portTerminators['5'])}
          {renderPortStem('1', 0, 'bottom', rv.portTerminators['1'])}
          {renderPortStem('3', 12, 'bottom', rv.portTerminators['3'])}
        </g>
      )}

      {/* VALVE BODY BOXES & INTERNAL FLOW SYMBOLS */}
      {rv.body === '2/2' && (
        <g>
          <rect
            x="-32"
            y="-18"
            width="32"
            height="36"
            className="iso-box"
          />
          <rect
            x="0"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${runtime ? 'iso-box-active' : ''}`}
          />
          {/* Actuated symbols (left at rest, right when actuated) */}
          <g transform={`translate(${shiftLeftIn2Pos}, 0)`}>
            {!rv.normallyOpen ? (
              <>
                <line x1="-16" y1="13" x2="-16" y2="-11" className="iso-stroke-thin" />
                <polygon points="-16,-14 -19,-7 -13,-7" className="iso-arrow" />
              </>
            ) : (
              <>
                <line x1="-16" y1="14" x2="-16" y2="5" className="iso-stroke-thin" />
                <line x1="-21" y1="5" x2="-11" y2="5" className="iso-stroke-thin" />
                <line x1="-16" y1="-14" x2="-16" y2="-5" className="iso-stroke-thin" />
                <line x1="-21" y1="-5" x2="-11" y2="-5" className="iso-stroke-thin" />
              </>
            )}
          </g>
          {/* Resting symbols (right at rest, left when actuated) */}
          <g transform={`translate(${shiftRightIn2Pos}, 0)`}>
            {rv.normallyOpen ? (
              <>
                <line x1="16" y1="13" x2="16" y2="-11" className="iso-stroke-thin" />
                <polygon points="16,-14 13,-7 19,-7" className="iso-arrow" />
              </>
            ) : (
              <>
                <line x1="16" y1="14" x2="16" y2="5" className="iso-stroke-thin" />
                <line x1="11" y1="5" x2="21" y2="5" className="iso-stroke-thin" />
                <line x1="16" y1="-14" x2="16" y2="-5" className="iso-stroke-thin" />
                <line x1="11" y1="-5" x2="21" y2="-5" className="iso-stroke-thin" />
              </>
            )}
          </g>
        </g>
      )}

      {rv.body === '3/2' && (
        <g>
          <rect
            x="-32"
            y="-18"
            width="32"
            height="36"
            className="iso-box"
          />
          <rect
            x="0"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${runtime ? 'iso-box-active' : ''}`}
          />
          {/* Actuated symbols (left at rest, swaps into right port-box when active) */}
          <g transform={`translate(${shiftLeftIn2Pos}, 0)`}>
            {!rv.normallyOpen ? (
              <>
                <line x1="-23" y1="15" x2="-23" y2="-11" className="iso-stroke-thin" />
                <polygon points="-23,-15 -26,-8 -20,-8" className="iso-arrow" />
                <line x1="-9" y1="15" x2="-9" y2="7" className="iso-stroke-thin" />
                <line x1="-13" y1="7" x2="-5" y2="7" className="iso-stroke-thin" />
              </>
            ) : (
              <>
                <line x1="-23" y1="-15" x2="-10" y2="12" className="iso-stroke-thin" />
                <polygon points="-9,15 -9,7 -15,10" className="iso-arrow" />
                <line x1="-23" y1="15" x2="-23" y2="7" className="iso-stroke-thin" />
                <line x1="-27" y1="7" x2="-19" y2="7" className="iso-stroke-thin" />
              </>
            )}
          </g>
          {/* Resting symbols (right at rest, swaps into left box when active) */}
          <g transform={`translate(${shiftRightIn2Pos}, 0)`}>
            {!rv.normallyOpen ? (
              <>
                <line x1="9" y1="-15" x2="22" y2="12" className="iso-stroke-thin" />
                <polygon points="23,15 23,7 17,10" className="iso-arrow" />
                <line x1="9" y1="15" x2="9" y2="7" className="iso-stroke-thin" />
                <line x1="5" y1="7" x2="13" y2="7" className="iso-stroke-thin" />
              </>
            ) : (
              <>
                <line x1="9" y1="15" x2="9" y2="-11" className="iso-stroke-thin" />
                <polygon points="9,-15 6,-8 12,-8" className="iso-arrow" />
                <line x1="23" y1="15" x2="23" y2="7" className="iso-stroke-thin" />
                <line x1="19" y1="7" x2="27" y2="7" className="iso-stroke-thin" />
              </>
            )}
          </g>
        </g>
      )}

      {rv.body === '4/2' && (
        <g>
          <rect
            x="-40"
            y="-18"
            width="40"
            height="36"
            className="iso-box"
          />
          <rect
            x="0"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${runtime ? 'iso-box-active' : ''}`}
          />
          <g transform={`translate(${shiftLeftIn2Pos}, 0)`}>
            <line x1="-28" y1="15" x2="-28" y2="-11" className="iso-stroke-thin" />
            <polygon points="-28,-15 -31,-8 -25,-8" className="iso-arrow" />
            <line x1="-12" y1="-15" x2="-12" y2="11" className="iso-stroke-thin" />
            <polygon points="-12,15 -15,8 -9,8" className="iso-arrow" />
          </g>
          <g transform={`translate(${shiftRightIn2Pos}, 0)`}>
            <line x1="12" y1="15" x2="27" y2="-12" className="iso-stroke-thin" />
            <polygon points="28,-15 22,-10 28,-7" className="iso-arrow" />
            <line x1="12" y1="-15" x2="27" y2="12" className="iso-stroke-thin" />
            <polygon points="28,15 28,7 22,10" className="iso-arrow" />
          </g>
        </g>
      )}

      {rv.body === '5/2' && (
        <g>
          <rect
            x="-40"
            y="-18"
            width="40"
            height="36"
            className="iso-box"
          />
          <rect
            x="0"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${runtime ? 'iso-box-active' : ''}`}
          />
          <g transform={`translate(${shiftLeftIn2Pos}, 0)`}>
            <line x1="-20" y1="15" x2="-28" y2="-12" className="iso-stroke-thin" />
            <polygon points="-28,-15 -31,-8 -24,-9" className="iso-arrow" />
            <line x1="-12" y1="-15" x2="-8" y2="12" className="iso-stroke-thin" />
            <polygon points="-8,15 -6,8 -12,9" className="iso-arrow" />
            <line x1="-32" y1="15" x2="-32" y2="8" className="iso-stroke-thin" />
            <line x1="-36" y1="8" x2="-28" y2="8" className="iso-stroke-thin" />
          </g>
          <g transform={`translate(${shiftRightIn2Pos}, 0)`}>
            <line x1="20" y1="15" x2="28" y2="-12" className="iso-stroke-thin" />
            <polygon points="28,-15 24,-9 31,-8" className="iso-arrow" />
            <line x1="12" y1="-15" x2="8" y2="12" className="iso-stroke-thin" />
            <polygon points="8,15 12,9 6,8" className="iso-arrow" />
            <line x1="32" y1="15" x2="32" y2="8" className="iso-stroke-thin" />
            <line x1="28" y1="8" x2="36" y2="8" className="iso-stroke-thin" />
          </g>
        </g>
      )}

      {rv.body === '5/3' && (
        <g>
          <rect x="-57" y="-18" width="38" height="36" className="iso-box" />
          <rect
            x="-19"
            y="-18"
            width="38"
            height="36"
            className={`iso-box ${runtime ? 'iso-box-active' : ''}`}
          />
          <rect x="19" y="-18" width="38" height="36" className="iso-box" />

          {/* Left box arrows (1->4, 2->3) */}
          <g transform={`translate(${shiftLeft53}, 0)`}>
            <line x1="-38" y1="14" x2="-47" y2="-12" className="iso-stroke-thin" />
            <polygon points="-48,-14 -50,-7 -43,-9" className="iso-arrow" />
            <line x1="-29" y1="-12" x2="-44" y2="12" className="iso-stroke-thin" />
            <polygon points="-45,14 -39,10 -45,6" className="iso-arrow" />
          </g>

          {/* Center box arrows */}
          <g transform={`translate(${shiftCenter53}, 0)`}>
            {rv.centerType === 'closed' && (
              <>
                <line x1="-9" y1="-14" x2="-9" y2="-6" className="iso-stroke-thin" />
                <line x1="-13" y1="-6" x2="-5" y2="-6" className="iso-stroke-thin" />
                <line x1="9" y1="-14" x2="9" y2="-6" className="iso-stroke-thin" />
                <line x1="5" y1="-6" x2="13" y2="-6" className="iso-stroke-thin" />

                <line x1="-11" y1="14" x2="-11" y2="6" className="iso-stroke-thin" />
                <line x1="-15" y1="6" x2="-7" y2="6" className="iso-stroke-thin" />
                <line x1="0" y1="14" x2="0" y2="6" className="iso-stroke-thin" />
                <line x1="-4" y1="6" x2="4" y2="6" className="iso-stroke-thin" />
                <line x1="11" y1="14" x2="11" y2="6" className="iso-stroke-thin" />
                <line x1="7" y1="6" x2="15" y2="6" className="iso-stroke-thin" />
              </>
            )}
            {rv.centerType === 'exhaust' && (
              <>
                <line x1="0" y1="14" x2="0" y2="6" className="iso-stroke-thin" />
                <line x1="-4" y1="6" x2="4" y2="6" className="iso-stroke-thin" />
                <line x1="-10" y1="-13" x2="-10" y2="11" className="iso-stroke-thin" />
                <polygon points="-10,14 -13,7 -7,7" className="iso-arrow" />
                <line x1="10" y1="-13" x2="10" y2="11" className="iso-stroke-thin" />
                <polygon points="10,14 7,7 13,7" className="iso-arrow" />
              </>
            )}
            {rv.centerType === 'pressure' && (
              <>
                <line x1="0" y1="14" x2="0" y2="-2" className="iso-stroke-thin" />
                <line x1="-10" y1="-2" x2="10" y2="-2" className="iso-stroke-thin" />
                <line x1="-10" y1="-2" x2="-10" y2="-11" className="iso-stroke-thin" />
                <polygon points="-10,-14 -13,-8 -7,-8" className="iso-arrow" />
                <line x1="10" y1="-2" x2="10" y2="-11" className="iso-stroke-thin" />
                <polygon points="10,-14 7,-8 13,-8" className="iso-arrow" />
                <line x1="-12" y1="14" x2="-12" y2="7" className="iso-stroke-thin" />
                <line x1="-16" y1="7" x2="-8" y2="7" className="iso-stroke-thin" />
                <line x1="12" y1="14" x2="12" y2="7" className="iso-stroke-thin" />
                <line x1="8" y1="7" x2="16" y2="7" className="iso-stroke-thin" />
              </>
            )}
          </g>

          {/* Right box arrows (1->2, 4->5) */}
          <g transform={`translate(${shiftRight53}, 0)`}>
            <line x1="38" y1="14" x2="47" y2="-12" className="iso-stroke-thin" />
            <polygon points="48,-14 43,-9 50,-7" className="iso-arrow" />
            <line x1="29" y1="-12" x2="44" y2="12" className="iso-stroke-thin" />
            <polygon points="45,14 45,6 39,10" className="iso-arrow" />
          </g>
        </g>
      )}

      {/* LEFT & RIGHT ACTUATIONS (anchored to valve edges so pilot 12/14 pipes never detach) */}
      {renderSideActuation('left', rv.left, -halfW, rv.leftPilotPortId, {
        pressed: runtime?.manualPressed ?? false,
        rollerActive: runtime?.rollerActive ?? false,
        running,
        comp,
        onButtonDown,
        onButtonUp,
      })}
      {renderSideActuation('right', rv.right, halfW, rv.rightPilotPortId, {
        pressed: runtime?.manualRightPressed ?? false,
        rollerActive: runtime?.rollerRightActive ?? false,
        running,
        comp,
        onButtonDown,
        onButtonUp,
      })}

      {conflict && (
        <g transform="translate(0, -36)">
          <rect x="-34" y="-9" width="68" height="16" rx="2" className="conflict-badge" />
          <text x="0" y="2" textAnchor="middle" className="conflict-text">
            CONFLICT
          </text>
        </g>
      )}

      {label && (
        <text x="0" y="46" textAnchor="middle" className="iso-label">
          {label}
        </text>
      )}
    </g>
  );
};
