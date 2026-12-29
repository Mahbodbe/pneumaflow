import React from 'react';
import type {
  CircuitComponent,
  ComponentRuntimeState,
  ValveSideConfig,
} from '../engine/types';
import {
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
  let cursor = edgeX;

  // 1. Pneumatic Pilot or Solenoid (directly adjacent to valve body)
  if (cfg.pneumaticElectric === 'pilot') {
    const tipX = cursor + dir * 13;
    elements.push(
      <g key={`${side}-pilot`}>
        <polygon
          points={`${cursor},-7 ${tipX},0 ${cursor},7`}
          className="iso-stroke iso-fill-bg"
        />
        <text
          x={cursor + dir * 6.5}
          y="-11"
          textAnchor="middle"
          className="iso-port-num"
        >
          {pilotPortId}
        </text>
      </g>
    );
    cursor += dir * 14;
  } else if (cfg.pneumaticElectric === 'solenoid') {
    const x0 = dir === -1 ? cursor - 16 : cursor;
    elements.push(
      <g key={`${side}-solenoid`}>
        <rect
          x={x0}
          y="-8"
          width="16"
          height="16"
          className="iso-stroke iso-fill-bg"
        />
        <line
          x1={x0 + 3}
          y1="8"
          x2={x0 + 13}
          y2="-8"
          className="iso-stroke-thin"
        />
        {cfg.solenoidLabel && (
          <text
            x={x0 + 8}
            y="-12"
            textAnchor="middle"
            className="iso-tag"
          >
            {cfg.solenoidLabel}
          </text>
        )}
      </g>
    );
    cursor += dir * 16;
  }

  // 2. Spring return
  if (cfg.springReturn) {
    const pts = [
      `${cursor},0`,
      `${cursor + dir * 3},-6`,
      `${cursor + dir * 6},6`,
      `${cursor + dir * 9},-6`,
      `${cursor + dir * 12},6`,
      `${cursor + dir * 15},0`,
    ].join(' ');
    elements.push(
      <polyline
        key={`${side}-spring`}
        points={pts}
        className="iso-stroke-thin"
        fill="none"
      />
    );
    cursor += dir * 15;
  }

  // 3. Mechanical (roller, idle-roller, plunger)
  if (cfg.mechanical !== 'none') {
    const stemEnd = cursor + dir * 10;
    if (cfg.mechanical === 'roller') {
      const cx = stemEnd + dir * 4;
      elements.push(
        <g key={`${side}-mech`}>
          <line x1={cursor} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
          <circle
            cx={cx}
            cy="0"
            r="5"
            className={`iso-stroke ${opts.rollerActive ? 'iso-fill-accent' : 'iso-fill-bg'}`}
          />
          <text x={cx} y="-10" textAnchor="middle" className="iso-tag">
            {cfg.rollerTarget || 'a?'}
          </text>
        </g>
      );
      cursor += dir * 19;
    } else if (cfg.mechanical === 'idle-roller') {
      const kneeX = cursor + dir * 7;
      const cx = kneeX + dir * 5;
      elements.push(
        <g key={`${side}-mech`}>
          <polyline
            points={`${cursor},0 ${kneeX},0 ${cx},-6`}
            className="iso-stroke"
            fill="none"
          />
          <circle
            cx={cx}
            cy="-6"
            r="4.5"
            className={`iso-stroke ${opts.rollerActive ? 'iso-fill-accent' : 'iso-fill-bg'}`}
          />
          <text x={cx} y="-15" textAnchor="middle" className="iso-tag">
            {cfg.rollerTarget || 'a?'}
          </text>
        </g>
      );
      cursor += dir * 18;
    } else if (cfg.mechanical === 'plunger') {
      elements.push(
        <g key={`${side}-mech`}>
          <line x1={cursor} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
          <line
            x1={stemEnd}
            y1="-8"
            x2={stemEnd}
            y2="8"
            className="iso-stroke"
          />
          {cfg.rollerTarget && (
            <text x={stemEnd} y="-12" textAnchor="middle" className="iso-tag">
              {cfg.rollerTarget}
            </text>
          )}
        </g>
      );
      cursor += dir * 12;
    }
  }

  // 4. Manual actuation (interactive hit target when running)
  if (cfg.manual !== 'none') {
    const isDetent = isDetentSide(cfg);
    const boxX = dir === -1 ? cursor - 20 : cursor;
    const stemEnd = cursor + dir * 12;
    const interactive = Boolean(
      opts.running && opts.comp && opts.onButtonDown && opts.onButtonUp
    );

    elements.push(
      <g
        key={`${side}-manual`}
        className={`pushbutton-hit ${opts.pressed ? 'is-pressed' : ''}`}
        onPointerDown={(e) => {
          if (interactive && opts.comp && opts.onButtonDown) {
            e.stopPropagation();
            opts.onButtonDown(opts.comp, side);
          }
        }}
        onPointerUp={(e) => {
          if (interactive && opts.comp && opts.onButtonUp) {
            e.stopPropagation();
            opts.onButtonUp(opts.comp, side);
          }
        }}
        onPointerLeave={() => {
          if (interactive && !isDetent && opts.pressed && opts.comp && opts.onButtonUp) {
            opts.onButtonUp(opts.comp, side);
          }
        }}
      >
        <rect
          x={boxX}
          y="-14"
          width="20"
          height="28"
          rx="4"
          className={`iso-btn ${opts.pressed ? 'is-pressed' : ''}`}
        />

        {(cfg.manual === 'pushbutton' || cfg.manual === 'detent-button') && (
          <>
            <line x1={cursor} y1="0" x2={stemEnd} y2="0" className="iso-stroke" />
            <path
              d={
                dir === -1
                  ? `M ${stemEnd},-9 A 5,9 0 0 0 ${stemEnd},9`
                  : `M ${stemEnd},-9 A 5,9 0 0 1 ${stemEnd},9`
              }
              className="iso-stroke"
              fill="none"
            />
            {cfg.manual === 'detent-button' && (
              <polyline
                points={`${cursor + dir * 4},-3 ${cursor + dir * 6.5},-6 ${cursor + dir * 9},-3`}
                className="iso-stroke-thin"
                fill="none"
              />
            )}
          </>
        )}

        {cfg.manual === 'lever' && (
          <>
            <line x1={cursor} y1="0" x2={cursor + dir * 7} y2="0" className="iso-stroke" />
            <line
              x1={cursor + dir * 7}
              y1="6"
              x2={cursor + dir * 15}
              y2="-9"
              className="iso-stroke"
            />
            <circle
              cx={cursor + dir * 15}
              cy="-9"
              r="2.6"
              className="iso-stroke iso-fill-bg"
            />
          </>
        )}

        {cfg.manual === 'pedal' && (
          <>
            <line x1={cursor} y1="0" x2={cursor + dir * 9} y2="0" className="iso-stroke" />
            <polyline
              points={`${cursor + dir * 9},-7 ${cursor + dir * 15},5 ${cursor + dir * 11},8`}
              className="iso-stroke"
              fill="none"
            />
          </>
        )}
      </g>
    );
  }

  return elements;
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

  return (
    <g>
      {/* VALVE BODY BOXES & INTERNAL FLOW SYMBOLS */}
      {rv.body === '2/2' && (
        <g>
          <rect
            x="-32"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          <rect
            x="0"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box (pos=1): open if NC, blocked if NO */}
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
          {/* Right box (pos=0): blocked if NC, open if NO */}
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
          {/* Port stems */}
          <line x1="0" y1="-18" x2="0" y2="-26" className="iso-stroke" />
          <line x1="0" y1="18" x2="0" y2="26" className="iso-stroke" />
        </g>
      )}

      {rv.body === '3/2' && (
        <g>
          <rect
            x="-32"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          <rect
            x="0"
            y="-18"
            width="32"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box */}
          {!rv.normallyOpen ? (
            <>
              <line x1="-10" y1="14" x2="-16" y2="-12" className="iso-stroke-thin" />
              <polygon points="-16,-14 -19,-7 -12,-9" className="iso-arrow" />
              <line x1="-24" y1="14" x2="-24" y2="6" className="iso-stroke-thin" />
              <line x1="-28" y1="6" x2="-20" y2="6" className="iso-stroke-thin" />
            </>
          ) : (
            <>
              <line x1="-16" y1="-12" x2="-24" y2="12" className="iso-stroke-thin" />
              <polygon points="-24,14 -19,8 -26,6" className="iso-arrow" />
              <line x1="-10" y1="14" x2="-10" y2="6" className="iso-stroke-thin" />
              <line x1="-14" y1="6" x2="-6" y2="6" className="iso-stroke-thin" />
            </>
          )}
          {/* Right box */}
          {!rv.normallyOpen ? (
            <>
              <line x1="16" y1="-12" x2="8" y2="12" className="iso-stroke-thin" />
              <polygon points="8,14 13,8 6,6" className="iso-arrow" />
              <line x1="22" y1="14" x2="22" y2="6" className="iso-stroke-thin" />
              <line x1="18" y1="6" x2="26" y2="6" className="iso-stroke-thin" />
            </>
          ) : (
            <>
              <line x1="22" y1="14" x2="16" y2="-12" className="iso-stroke-thin" />
              <polygon points="16,-14 13,-7 20,-9" className="iso-arrow" />
              <line x1="8" y1="14" x2="8" y2="6" className="iso-stroke-thin" />
              <line x1="4" y1="6" x2="12" y2="6" className="iso-stroke-thin" />
            </>
          )}
          {/* Port stems */}
          <line x1="0" y1="-18" x2="0" y2="-26" className="iso-stroke" />
          <line x1="12" y1="18" x2="12" y2="26" className="iso-stroke" />
          <line x1="-12" y1="18" x2="-12" y2="26" className="iso-stroke" />
          <polygon points="-12,26 -16,32 -8,32" className="iso-exhaust" />
        </g>
      )}

      {rv.body === '4/2' && (
        <g>
          <rect
            x="-40"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          <rect
            x="0"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box: parallel (1->4, 2->3) */}
          <line x1="-28" y1="13" x2="-28" y2="-11" className="iso-stroke-thin" />
          <polygon points="-28,-14 -31,-7 -25,-7" className="iso-arrow" />
          <line x1="-12" y1="-13" x2="-12" y2="11" className="iso-stroke-thin" />
          <polygon points="-12,14 -15,7 -9,7" className="iso-arrow" />
          {/* Right box: crossed (1->2, 4->3) */}
          <line x1="12" y1="13" x2="28" y2="-11" className="iso-stroke-thin" />
          <polygon points="29,-14 23,-9 29,-6" className="iso-arrow" />
          <line x1="12" y1="-13" x2="28" y2="11" className="iso-stroke-thin" />
          <polygon points="29,14 29,6 23,9" className="iso-arrow" />
          {/* Port stems */}
          <line x1="-16" y1="-18" x2="-16" y2="-26" className="iso-stroke" />
          <line x1="16" y1="-18" x2="16" y2="-26" className="iso-stroke" />
          <line x1="-12" y1="18" x2="-12" y2="26" className="iso-stroke" />
          <line x1="12" y1="18" x2="12" y2="26" className="iso-stroke" />
          <polygon points="12,26 8,32 16,32" className="iso-exhaust" />
        </g>
      )}

      {rv.body === '5/2' && (
        <g>
          <rect
            x="-40"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          <rect
            x="0"
            y="-18"
            width="40"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Left box (pos=1: 1->4, 2->3) */}
          <line x1="-20" y1="14" x2="-30" y2="-12" className="iso-stroke-thin" />
          <polygon points="-31,-14 -33,-7 -26,-9" className="iso-arrow" />
          <line x1="-10" y1="-12" x2="-26" y2="12" className="iso-stroke-thin" />
          <polygon points="-27,14 -21,10 -27,6" className="iso-arrow" />
          {/* Right box (pos=0: 1->2, 4->5) */}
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
        </g>
      )}

      {rv.body === '5/3' && (
        <g>
          {/* Left box (pos=1) */}
          <rect
            x="-57"
            y="-18"
            width="38"
            height="36"
            className={`iso-box ${valvePos === 1 ? 'iso-box-active' : ''}`}
          />
          {/* Center box (pos=0) */}
          <rect
            x="-19"
            y="-18"
            width="38"
            height="36"
            className={`iso-box ${valvePos === 0 ? 'iso-box-active' : ''}`}
          />
          {/* Right box (pos=2) */}
          <rect
            x="19"
            y="-18"
            width="38"
            height="36"
            className={`iso-box ${valvePos === 2 ? 'iso-box-active' : ''}`}
          />
          {/* Left box arrows (1->4, 2->3) */}
          <line x1="-38" y1="14" x2="-47" y2="-12" className="iso-stroke-thin" />
          <polygon points="-48,-14 -50,-7 -43,-9" className="iso-arrow" />
          <line x1="-29" y1="-12" x2="-44" y2="12" className="iso-stroke-thin" />
          <polygon points="-45,14 -39,10 -45,6" className="iso-arrow" />

          {/* Center box arrows */}
          {rv.centerType === 'closed' && (
            <>
              {/* 5 blocked T-stops */}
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
              {/* 1 blocked, 4->5 & 2->3 vented */}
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
              {/* 1 -> 2 & 4, exhausts 3 & 5 blocked */}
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

          {/* Right box arrows (1->2, 4->5) */}
          <line x1="38" y1="14" x2="47" y2="-12" className="iso-stroke-thin" />
          <polygon points="48,-14 43,-9 50,-7" className="iso-arrow" />
          <line x1="29" y1="-12" x2="44" y2="12" className="iso-stroke-thin" />
          <polygon points="45,14 45,6 39,10" className="iso-arrow" />

          {/* Port stems */}
          <line x1="-16" y1="-18" x2="-16" y2="-26" className="iso-stroke" />
          <line x1="16" y1="-18" x2="16" y2="-26" className="iso-stroke" />
          <line x1="0" y1="18" x2="0" y2="26" className="iso-stroke" />
          <line x1="-20" y1="18" x2="-20" y2="26" className="iso-stroke" />
          <line x1="20" y1="18" x2="20" y2="26" className="iso-stroke" />
          <polygon points="-20,26 -24,32 -16,32" className="iso-exhaust" />
          <polygon points="20,26 16,32 24,32" className="iso-exhaust" />
        </g>
      )}

      {/* LEFT & RIGHT ACTUATIONS */}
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
        <text x="0" y="42" textAnchor="middle" className="iso-label">
          {label}
        </text>
      )}
    </g>
  );
};
