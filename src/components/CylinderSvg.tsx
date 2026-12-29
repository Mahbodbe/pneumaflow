import React from 'react';
import { resolveCylinderLimits } from '../engine/solver';
import type {
  ComponentConfig,
  ComponentRuntimeState,
} from '../engine/types';

interface CylinderSvgProps {
  config: ComponentConfig;
  label?: string;
  runtime?: ComponentRuntimeState;
}

export const CylinderSvg: React.FC<CylinderSvgProps> = ({
  config,
  label,
  runtime,
}) => {
  const kind = config.cylinderKind ?? 'double-acting';
  const isSingleExt = kind === 'single-acting';
  const isSingleRet = kind === 'single-acting-ret';
  const isSingle = isSingleExt || isSingleRet;
  const hasSpring = isSingle && config.springReturn !== false;
  const throughRod = !isSingle && Boolean(config.throughRod);
  const cushioning = Boolean(config.cushioning);
  const pos = runtime?.position ?? config.initialPosition ?? (isSingleRet && hasSpring ? 1 : 0);
  const pA = isSingleRet ? 0 : (runtime?.chamberA ?? 0);
  const pB = isSingleExt ? 0 : (runtime?.chamberB ?? 0);
  const pistonX = -48 + pos * 62; // travels from -48 to +14 inside barrel (-62..+32)
  const strokeBarX = 32;
  const limits = resolveCylinderLimits({ config });
  const posPct = pos * 100;

  // Build spring coils inside rod-side (ext) or cap-side (ret) chamber when springReturn is enabled
  const springPath = (() => {
    if (!hasSpring) return '';
    const startX = isSingleExt ? pistonX + 8 : -61;
    const endX = isSingleExt ? strokeBarX - 1 : pistonX;
    const span = Math.max(8, endX - startX);
    const coils = 5;
    const step = span / (coils * 2);
    const pts: string[] = [`${startX},0`];
    for (let i = 1; i < coils * 2; i++) {
      const x = startX + i * step;
      const y = i % 2 === 1 ? -10 : 10;
      pts.push(`${x.toFixed(1)},${y}`);
    }
    pts.push(`${endX},0`);
    return pts.join(' ');
  })();

  return (
    <g>
      {/* Distance Rule (Limit Switches) above rod */}
      {limits.length > 0 && (
        <g>
          <line x1="36" y1="-24" x2="98" y2="-24" className="iso-ruler" />
          {limits.map((sw, idx) => {
            const sx = 36 + (Math.max(0, Math.min(100, sw.pos)) / 100) * 62;
            const active = Math.abs(posPct - sw.pos) <= 3.5;
            return (
              <g key={`${sw.label}-${idx}`} transform={`translate(${sx}, -24)`}>
                <line x1="0" y1="-5" x2="0" y2="5" className="iso-stroke-thin" />
                <text
                  x="0"
                  y="-9"
                  textAnchor="middle"
                  className={`iso-limit ${active ? 'is-active' : ''}`}
                >
                  {sw.label}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Chamber pressure shading */}
      {!isSingleRet && (
        <rect
          x="-62"
          y="-15"
          width={Math.max(2, pistonX - -62)}
          height="30"
          className="iso-chamber-fill"
          style={{ opacity: Math.min(0.45, (pA / 6) * 0.45) }}
        />
      )}
      {!isSingleExt && (
        <rect
          x={pistonX + 8}
          y="-15"
          width={Math.max(2, strokeBarX - (pistonX + 8))}
          height="30"
          className="iso-chamber-fill"
          style={{ opacity: Math.min(0.45, (pB / 6) * 0.45) }}
        />
      )}

      {/* Barrel */}
      <rect x="-62" y="-16" width="94" height="32" className="iso-box-clear" />

      {/* Internal return spring for Single-Acting when enabled */}
      {hasSpring && (
        <polyline
          points={springPath}
          className="iso-stroke-thin"
          fill="none"
        />
      )}

      {/* Cushioning sleeves (ISO 1219-1) */}
      {cushioning && (
        <>
          <rect
            x={pistonX - 5}
            y="-7"
            width="5"
            height="14"
            className="iso-stroke-thin iso-fill-bg"
          />
          <rect
            x={pistonX + 8}
            y="-7"
            width="5"
            height="14"
            className="iso-stroke-thin iso-fill-bg"
          />
        </>
      )}

      {/* Through-rod left extension */}
      {throughRod && (
        <rect x={pistonX - 38} y="-4" width={38} height="8" className="iso-rod" />
      )}

      {/* Piston + Rod */}
      <rect x={pistonX} y="-15" width="8" height="30" className="iso-piston" />
      <rect x={pistonX + 8} y="-4" width={76} height="8" className="iso-rod" />
      <rect
        x={pistonX + 84}
        y="-7"
        width="5"
        height="14"
        rx="1"
        className="iso-piston"
      />

      {/* Port stems */}
      {!isSingleRet ? (
        <line x1="-52" y1="16" x2="-52" y2="26" className="iso-stroke" />
      ) : (
        <polygon points="-52,16 -56,23 -48,23" className="iso-exhaust" />
      )}
      {!isSingleExt ? (
        <line x1="24" y1="16" x2="24" y2="26" className="iso-stroke" />
      ) : (
        <polygon points="24,16 20,23 28,23" className="iso-exhaust" />
      )}

      {label && (
        <text x="-15" y="-22" textAnchor="middle" className="iso-label">
          {label} ({Math.round(posPct)}%)
        </text>
      )}
    </g>
  );
};
