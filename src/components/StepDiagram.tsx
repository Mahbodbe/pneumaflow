import React from 'react';
import type { HistorySample } from '../engine/types';

interface StepDiagramProps {
  history: HistorySample[];
  cylinderLabels: string[];
}

export const StepDiagram: React.FC<StepDiagramProps> = ({
  history,
  cylinderLabels,
}) => {
  const width = 640;
  const height = 104;
  const padL = 36;
  const padR = 16;
  const padT = 14;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const tMax = history.length > 0 ? history[history.length - 1].t : 5;
  const tMin = Math.max(0, tMax - 10);
  const tSpan = Math.max(2, tMax - tMin);

  const strokes = ['#2563eb', '#16a34a', '#d97706', '#9333ea'];

  return (
    <div className="step-diagram">
      <div className="step-diagram-header">
        <span>Displacement–Step Diagram — x(t)</span>
        <div className="step-legend">
          {cylinderLabels.map((lbl, idx) => {
            const last =
              history.length > 0
                ? history[history.length - 1].positions[lbl] ?? 0
                : 0;
            return (
              <span key={lbl} className="legend-chip">
                <span
                  className="legend-dot"
                  style={{ background: strokes[idx % strokes.length] }}
                />
                {lbl}: {Math.round(last * 100)}%
              </span>
            );
          })}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="step-svg"
        role="img"
        aria-label="Live cylinder displacement step diagram"
      >
        {/* Horizontal grid lines: 0%, 50%, 100% */}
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
                {Math.round(frac * 100)}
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

        {/* Traces */}
        {cylinderLabels.map((lbl, idx) => {
          const pts = history
            .filter((s) => s.t >= tMin)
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
              key={lbl}
              points={pts}
              fill="none"
              stroke={strokes[idx % strokes.length]}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          );
        })}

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
