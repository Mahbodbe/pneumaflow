import React from 'react';
import { COMPONENT_SPECS } from '../engine/components';
import type {
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
  ThrottleDirection,
  Valve32Actuation,
  Valve52Actuation,
} from '../engine/types';

interface InspectorProps {
  selected: CircuitComponent | null;
  runtime?: ComponentRuntimeState;
  running: boolean;
  conflictCount: number;
  onUpdate: (id: string, patch: { label?: string; config?: Partial<ComponentConfig> }) => void;
  onDelete: (id: string) => void;
  onToggleManual: (comp: CircuitComponent) => void;
}

export const Inspector: React.FC<InspectorProps> = ({
  selected,
  runtime,
  running,
  conflictCount,
  onUpdate,
  onDelete,
  onToggleManual,
}) => {
  if (!selected) {
    return (
      <aside className="inspector">
        <div className="panel-title">Inspector</div>
        <p className="inspector-empty">
          Click any component to configure its parameters, or click two ports to wire a pneumatic pipe.
        </p>
        <div className="tips-card">
          <div className="tips-title">Quick Controls</div>
          <ul>
            <li><strong>Drag</strong> components on the 10px grid.</li>
            <li><strong>Click Port → Port</strong> to route a pipe.</li>
            <li><strong>Run</strong> simulation, then click 3/2 buttons directly on the canvas.</li>
            <li><strong>Delete / Backspace</strong> removes the selected part or pipe.</li>
          </ul>
        </div>
        {conflictCount > 0 && (
          <div className="conflict-alert">
            ⚠ {conflictCount} active signal conflict detected (pilots 12 &amp; 14 pressurized simultaneously).
          </div>
        )}
      </aside>
    );
  }

  const spec = COMPONENT_SPECS[selected.type];

  return (
    <aside className="inspector">
      <div className="panel-title">{spec.name}</div>

      <label className="field">
        <span>Label</span>
        <input
          type="text"
          value={selected.label}
          onChange={(e) => onUpdate(selected.id, { label: e.target.value })}
        />
      </label>

      {selected.type === 'air-source' && (
        <label className="field">
          <span>Supply Pressure: {selected.config.supplyBar ?? 6} bar</span>
          <input
            type="range"
            min={2}
            max={10}
            step={0.5}
            value={selected.config.supplyBar ?? 6}
            onChange={(e) =>
              onUpdate(selected.id, { config: { supplyBar: Number(e.target.value) } })
            }
          />
        </label>
      )}

      {selected.type === 'valve-32' && (
        <>
          <label className="field">
            <span>Actuation</span>
            <select
              value={selected.config.actuation32 ?? 'pushbutton'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { actuation32: e.target.value as Valve32Actuation },
                })
              }
            >
              <option value="pushbutton">Manual Pushbutton</option>
              <option value="roller">Roller Limit Switch</option>
              <option value="pilot">Pneumatic Pilot (12)</option>
            </select>
          </label>

          {(selected.config.actuation32 ?? 'pushbutton') === 'pushbutton' && (
            <>
              <label className="field-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.config.detent)}
                  onChange={(e) =>
                    onUpdate(selected.id, { config: { detent: e.target.checked } })
                  }
                />
                <span>Detent (Latching Switch)</span>
              </label>
              {running && (
                <button
                  type="button"
                  className={`btn full-width ${runtime?.manualPressed ? 'btn-primary' : ''}`}
                  onClick={() => onToggleManual(selected)}
                >
                  {runtime?.manualPressed ? 'Release Button' : 'Actuate Button'}
                </button>
              )}
            </>
          )}

          {selected.config.actuation32 === 'roller' && (
            <label className="field">
              <span>Limit Switch Target (e.g. a0, a1)</span>
              <input
                type="text"
                value={selected.config.rollerTarget ?? ''}
                onChange={(e) =>
                  onUpdate(selected.id, { config: { rollerTarget: e.target.value } })
                }
              />
            </label>
          )}

          <label className="field-check">
            <input
              type="checkbox"
              checked={Boolean(selected.config.normallyOpen)}
              onChange={(e) =>
                onUpdate(selected.id, { config: { normallyOpen: e.target.checked } })
              }
            />
            <span>Normally Open (NO)</span>
          </label>
        </>
      )}

      {selected.type === 'valve-52' && (
        <>
          <label className="field">
            <span>Actuation</span>
            <select
              value={selected.config.actuation52 ?? 'double-pilot'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { actuation52: e.target.value as Valve52Actuation },
                })
              }
            >
              <option value="double-pilot">Double Pilot (14 / 12)</option>
              <option value="single-pilot">Single Pilot + Spring Return</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>State: <strong>{runtime?.valvePos === 1 ? '1→4 (Extend)' : '1→2 (Retract)'}</strong></div>
            {runtime?.signalConflict && (
              <div className="conflict-inline">⚠ Signal Conflict (12 &amp; 14 active)</div>
            )}
          </div>
        </>
      )}

      {selected.type === 'flow-control' && (
        <>
          <label className="field">
            <span>
              Throttle Opening: {Math.round((selected.config.opening ?? 0.25) * 100)}%
            </span>
            <input
              type="range"
              min={5}
              max={100}
              step={1}
              value={Math.round((selected.config.opening ?? 0.25) * 100)}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { opening: Number(e.target.value) / 100 },
                })
              }
            />
          </label>
          <label className="field">
            <span>Throttled Direction</span>
            <select
              value={selected.config.throttleDir ?? 'B-to-A'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { throttleDir: e.target.value as ThrottleDirection },
                })
              }
            >
              <option value="B-to-A">B → A (Meter-Out Exhaust)</option>
              <option value="A-to-B">A → B (Meter-In Supply)</option>
            </select>
          </label>
        </>
      )}

      {selected.type === 'cylinder-da' && (
        <>
          <label className="field">
            <span>Stroke ID (Diagram)</span>
            <input
              type="text"
              value={selected.config.strokeLabel ?? 'A'}
              onChange={(e) =>
                onUpdate(selected.id, { config: { strokeLabel: e.target.value } })
              }
            />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Retracted Limit</span>
              <input
                type="text"
                value={selected.config.limitStart ?? ''}
                onChange={(e) =>
                  onUpdate(selected.id, { config: { limitStart: e.target.value } })
                }
              />
            </label>
            <label className="field">
              <span>Extended Limit</span>
              <input
                type="text"
                value={selected.config.limitEnd ?? ''}
                onChange={(e) =>
                  onUpdate(selected.id, { config: { limitEnd: e.target.value } })
                }
              />
            </label>
          </div>
          {runtime && (
            <div className="telemetry-box">
              <div>Position: <strong>{Math.round(runtime.position * 100)}%</strong></div>
              <div>Chamber A: <strong>{runtime.chamberA.toFixed(1)} bar</strong></div>
              <div>Chamber B: <strong>{runtime.chamberB.toFixed(1)} bar</strong></div>
            </div>
          )}
        </>
      )}

      <button
        type="button"
        className="btn btn-danger full-width"
        onClick={() => onDelete(selected.id)}
      >
        Delete Component
      </button>
    </aside>
  );
};
