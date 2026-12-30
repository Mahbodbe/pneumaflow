import React, { useMemo, useState } from 'react';
import type { HistorySample } from '../engine/types';

interface StepDiagramProps {
  history: HistorySample[];
  cylinderLabels: string[];
}

export const StepDiagram: React.FC<StepDiagramProps> = ({
  history,
  cylinderLabels,
}) => {
  const [showPos, setShowPos] = useState(true);
  const [showPress, setShowPress] = useState(false);
  const [showSignals, setShowSignals] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  const width = 680;
  const height = 132;
  const padL = 42;
  const padR = 16;
  const padT = 14;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const tMax = history.length > 0 ? history[history.length - 1].t : 5;
  const tMin = Math.max(0, tMax - 10);
  const tSpan = Math.max(2, tMax - tMin);

  const visibleHistory = useMemo(
    () => history.filter((s) => s.t >= tMin),
    [history, tMin]
  );

  const signalKeys = useMemo(() => {
    const set = new Set<string>();
    for (const s of visibleHistory) {
      if (s.signals) {
        for (const k of Object.keys(s.signals)) set.add(k);
      }
    }
    return Array.from(set).slice(0, 6);
  }, [visibleHistory]);

  const hoverSample = useMemo(() => {
    if (hoverTime === null || visibleHistory.length === 0) return null;
    let best = visibleHistory[0];
    let bestDist = Math.abs(best.t - hoverTime);
    for (const s of visibleHistory) {
      const d = Math.abs(s.t - hoverTime);
      if (d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    return best;
  }, [hoverTime, visibleHistory]);

  const strokes = ['#2563eb', '#16a34a', '#d97706', '#9333ea'];
  const pressStrokes = ['#dc2626', '#0891b2', '#ea580c', '#4f46e5'];
  const sigStrokes = ['#db2777', '#059669', '#ca8a04', '#7c3aed', '#0284c7', '#e11d48'];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    if (svgX < padL || svgX > width - padR) {
      setHoverTime(null);
      return;
    }
    const frac = (svgX - padL) / plotW;
    setHoverTime(tMin + frac * tSpan);
  };

  const activeSample =
    hoverSample ?? (history.length > 0 ? history[history.length - 1] : null);

  return (
    <div className="step-diagram">
      <div className="step-diagram-header">
        <div className="scope-toggles">
          <button
            type="button"
            className={`scope-pill ${showPos ? 'is-on' : ''}`}
            onClick={() => setShowPos((v) => !v)}
          >
            x(t) %
          </button>
          <button
            type="button"
            className={`scope-pill ${showPress ? 'is-on' : ''}`}
            onClick={() => setShowPress((v) => !v)}
          >
            P_A / P_B (bar)
          </button>
          <button
            type="button"
            className={`scope-pill ${showSignals ? 'is-on' : ''}`}
            onClick={() => setShowSignals((v) => !v)}
          >
            Signals ({signalKeys.length})
          </button>
        </div>

        <div className="step-legend">
          {activeSample && (
            <span className="scope-time-badge">
              t={activeSample.t.toFixed(2)}s
            </span>
          )}
          {showPos &&
            cylinderLabels.map((lbl, idx) => {
              const val = activeSample?.positions[lbl] ?? 0;
              return (
                <span key={`pos-${lbl}`} style={{ color: strokes[idx % strokes.length] }}>
                  {lbl}:{Math.round(val * 100)}%
                </span>
              );
            })}
          {showPress &&
            cylinderLabels.map((lbl, idx) => {
              const pa = activeSample?.pressures?.[`${lbl}:P_A`] ?? 0;
              const pb = activeSample?.pressures?.[`${lbl}:P_B`] ?? 0;
              return (
                <span
                  key={`pr-${lbl}`}
                  style={{ color: pressStrokes[(idx * 2) % pressStrokes.length] }}
                >
                  {lbl}({pa.toFixed(1)}/{pb.toFixed(1)}b)
                </span>
              );
            })}
          {showSignals &&
            signalKeys.map((k, idx) => {
              const on = Boolean(activeSample?.signals?.[k]);
              return (
                <span
                  key={`sg-${k}`}
                  style={{
                    color: sigStrokes[idx % sigStrokes.length],
                    opacity: on ? 1 : 0.45,
                  }}
                >
                  {k}:{on ? '1' : '0'}
                </span>
              );
            })}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="step-svg"
        role="img"
        aria-label="Multi-channel live state diagram and oscilloscope"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverTime(null)}
      >
        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((frac) => {
          const y = padT + (1 - frac) * plotH;
          return (
            <g key={frac}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                className="diagram-grid"
              />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="diagram-axis">
                {showPos
                  ? `${Math.round(frac * 100)}%`
                  : showPress
                    ? `${(frac * 8).toFixed(0)}b`
                    : frac === 1
                      ? 'HI'
                      : frac === 0
                        ? 'LO'
                        : ''}
              </text>
            </g>
          );
        })}

        {/* Axis border */}
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={height - padB}
          className="diagram-axis-line"
        />
        <line
          x1={padL}
          y1={height - padB}
          x2={width - padR}
          y2={height - padB}
          className="diagram-axis-line"
        />

        {/* Displacement traces */}
        {showPos &&
          cylinderLabels.map((lbl, idx) => {
            const pts = visibleHistory
              .map((s) => {
                const x = padL + ((s.t - tMin) / tSpan) * plotW;
                const val = s.positions[lbl] ?? 0;
                const y = padT + (1 - val) * plotH;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            if (!pts) return null;
            return (
              <polyline
                key={`p-${lbl}`}
                points={pts}
                fill="none"
                stroke={strokes[idx % strokes.length]}
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
            );
          })}

        {/* Chamber pressure traces (0..8 bar mapped to 0..1) */}
        {showPress &&
          cylinderLabels.flatMap((lbl, idx) =>
            (['P_A', 'P_B'] as const).map((ch, cIdx) => {
              const key = `${lbl}:${ch}`;
              const pts = visibleHistory
                .map((s) => {
                  const x = padL + ((s.t - tMin) / tSpan) * plotW;
                  const val = Math.min(1, (s.pressures?.[key] ?? 0) / 8);
                  const y = padT + (1 - val) * plotH;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');
              if (!pts) return null;
              return (
                <polyline
                  key={key}
                  points={pts}
                  fill="none"
                  stroke={pressStrokes[(idx * 2 + cIdx) % pressStrokes.length]}
                  strokeWidth="1.5"
                  strokeDasharray={cIdx === 1 ? '4 2' : undefined}
                  strokeLinejoin="round"
                />
              );
            })
          )}

        {/* Digital / Solenoid / Limit traces (stacked ribbons) */}
        {showSignals &&
          signalKeys.map((sig, idx) => {
            const bandH = plotH / Math.max(1, signalKeys.length);
            const yLow = padT + (idx + 0.85) * bandH;
            const yHigh = padT + (idx + 0.2) * bandH;
            const pts = visibleHistory
              .map((s) => {
                const x = padL + ((s.t - tMin) / tSpan) * plotW;
                const on = Boolean(s.signals?.[sig]);
                const y = on ? yHigh : yLow;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            if (!pts) return null;
            return (
              <polyline
                key={`sig-${sig}`}
                points={pts}
                fill="none"
                stroke={sigStrokes[idx % sigStrokes.length]}
                strokeWidth="1.4"
              />
            );
          })}

        {/* Hover cursor crosshair */}
        {hoverSample && (() => {
          const cx = padL + ((hoverSample.t - tMin) / tSpan) * plotW;
          return (
            <line
              x1={cx}
              y1={padT}
              x2={cx}
              y2={height - padB}
              stroke="#64748b"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
          );
        })()}

        <text
          x={width - padR}
          y={height - 5}
          textAnchor="end"
          className="diagram-axis"
        >
          t = {tMax.toFixed(1)} s
        </text>
      </svg>
    </div>
  );
};
