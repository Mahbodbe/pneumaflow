import React from 'react';
import { COMPONENT_SPECS, portKey } from '../engine/components';
import { resolveCylinderLimits } from '../engine/solver';
import type {
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
  ContactType,
  ThrottleDirection,
  ValveSideConfig,
} from '../engine/types';
import {
  hasManualSide,
  isDirectionalValve,
  resolveValveConfig,
} from '../engine/valveConfig';

interface InspectorProps {
  selected: CircuitComponent | null;
  runtime?: ComponentRuntimeState;
  portPressures: Record<string, number>;
  running: boolean;
  onUpdate: (id: string, patch: { label?: string; config?: Partial<ComponentConfig> }) => void;
  onDelete: (id: string) => void;
  onToggleManual: (comp: CircuitComponent, side: 'left' | 'right') => void;
  onOpenConfigurator: (compId: string) => void;
}

function summarizeSide(side: ValveSideConfig): string {
  const parts: string[] = [];
  if (side.manual !== 'none') parts.push(side.manual);
  if (side.mechanical !== 'none') {
    parts.push(side.rollerTarget ? `${side.mechanical}(${side.rollerTarget})` : side.mechanical);
  }
  if (side.pneumaticElectric !== 'none') {
    parts.push(
      side.pneumaticElectric === 'solenoid' && side.solenoidLabel
        ? `solenoid(${side.solenoidLabel})`
        : side.pneumaticElectric
    );
  }
  if (side.springReturn) parts.push('spring');
  return parts.length > 0 ? parts.join(' + ') : 'none';
}

export const Inspector: React.FC<InspectorProps> = ({
  selected,
  runtime,
  portPressures,
  running,
  onUpdate,
  onDelete,
  onToggleManual,
  onOpenConfigurator,
}) => {
  if (!selected) {
    return null;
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

      {isDirectionalValve(selected.type) && (() => {
        const rv = resolveValveConfig(selected);
        const stateText =
          rv.body === '5/3'
            ? runtime?.valvePos === 1
              ? 'Left (1→4, 2→3)'
              : runtime?.valvePos === 2
                ? 'Right (1→2, 4→5)'
                : `Center (${rv.centerType})`
            : rv.body === '2/2' || rv.body === '3/2'
              ? (rv.normallyOpen ? runtime?.valvePos === 0 : runtime?.valvePos === 1)
                ? 'Open (1→2)'
                : rv.body === '3/2'
                  ? 'Exhaust (2→3)'
                  : 'Blocked'
              : runtime?.valvePos === 1
                ? '1→4 (Extend)'
                : '1→2 (Retract)';

        return (
          <>
            <button
              type="button"
              className="btn btn-active full-width"
              onClick={() => onOpenConfigurator(selected.id)}
            >
              Configure Valve…
            </button>

            <div className="telemetry-box">
              <div>
                Body: <strong>{rv.body}-Way{rv.body === '5/3' ? ` (${rv.centerType})` : ''}</strong>
              </div>
              <div>
                Left: <strong>{summarizeSide(rv.left)}</strong>
              </div>
              <div>
                Right: <strong>{summarizeSide(rv.right)}</strong>
              </div>
              <div>
                State: <strong>{stateText}</strong>
              </div>
              {runtime?.signalConflict && (
                <div className="conflict-inline">Signal Conflict (Left &amp; Right)</div>
              )}
            </div>

            {running && hasManualSide(rv.left) && (
              <button
                type="button"
                className={`btn full-width ${runtime?.manualPressed ? 'btn-active' : ''}`}
                onClick={() => onToggleManual(selected, 'left')}
              >
                {runtime?.manualPressed ? 'Release Left' : 'Actuate Left'}
              </button>
            )}

            {running && hasManualSide(rv.right) && (
              <button
                type="button"
                className={`btn full-width ${runtime?.manualRightPressed ? 'btn-active' : ''}`}
                onClick={() => onToggleManual(selected, 'right')}
              >
                {runtime?.manualRightPressed ? 'Release Right' : 'Actuate Right'}
              </button>
            )}

            <div className="inspector-hint">Tip: Double-click any valve to configure.</div>
          </>
        );
      })()}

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

      {selected.type === 'time-delay' && (
        <>
          <label className="field">
            <span>Delay Time: {(selected.config.delaySeconds ?? 2).toFixed(1)} s</span>
            <input
              type="range"
              min={0.2}
              max={10}
              step={0.2}
              value={selected.config.delaySeconds ?? 2}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { delaySeconds: Number(e.target.value) },
                })
              }
            />
          </label>
          <label className="field-check">
            <input
              type="checkbox"
              checked={Boolean(selected.config.normallyOpen)}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { normallyOpen: e.target.checked },
                })
              }
            />
            <span>Normally Open (NO)</span>
          </label>
          {runtime && (
            <div className="telemetry-box">
              <div>
                Charge: <strong>{Math.round((runtime.timerProgress ?? 0) * 100)}%</strong>
              </div>
              <div>
                Output: <strong>{runtime.valvePos === 1 ? 'Triggered' : 'Waiting'}</strong>
              </div>
            </div>
          )}
        </>
      )}

      {selected.type === 'pressure-gauge' && (
        <div className="telemetry-box">
          <div>
            Reading:{' '}
            <strong>
              {(portPressures[portKey(selected.id, '1')] ?? 0).toFixed(2)} bar
            </strong>
          </div>
        </div>
      )}

      {selected.type === 'quick-exhaust' && (
        <div className="telemetry-box">
          <div>Port 1 (Supply): <strong>{(portPressures[portKey(selected.id, '1')] ?? 0).toFixed(1)} bar</strong></div>
          <div>Port 2 (Cylinder): <strong>{(portPressures[portKey(selected.id, '2')] ?? 0).toFixed(1)} bar</strong></div>
        </div>
      )}

      {selected.type === 'cylinder-da' && (() => {
        const isSingle = selected.config.cylinderKind === 'single-acting';
        const limits = resolveCylinderLimits(selected);
        return (
          <>
            <button
              type="button"
              className="btn btn-active full-width"
              onClick={() => onOpenConfigurator(selected.id)}
            >
              Configure Cylinder…
            </button>

            <div className="telemetry-box">
              <div>
                Type: <strong>{isSingle ? 'Single-Acting (Spring)' : 'Double-Acting'}</strong>
              </div>
              <div>
                Limits:{' '}
                <strong>
                  {limits.length > 0
                    ? limits.map((s) => `${s.label}@${s.pos}%`).join(', ')
                    : 'none'}
                </strong>
              </div>
              {selected.config.cushioning && (
                <div>Cushioning: <strong>Enabled</strong></div>
              )}
              {Boolean(selected.config.loadBar) && (
                <div>Load: <strong>{selected.config.loadBar} bar-eq</strong></div>
              )}
              {runtime && (
                <>
                  <div>Position: <strong>{Math.round(runtime.position * 100)}%</strong></div>
                  <div>Chamber A: <strong>{runtime.chamberA.toFixed(1)} bar</strong></div>
                  {!isSingle && (
                    <div>Chamber B: <strong>{runtime.chamberB.toFixed(1)} bar</strong></div>
                  )}
                </>
              )}
            </div>

            <div className="inspector-hint">Tip: Double-click any cylinder to configure.</div>
          </>
        );
      })()}

      {selected.type === 'elec-switch' && (
        <>
          <label className="field">
            <span>Contact Type</span>
            <select
              value={selected.config.contactType ?? 'NO'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { contactType: e.target.value as ContactType },
                })
              }
            >
              <option value="NO">Normally Open (NO)</option>
              <option value="NC">Normally Closed (NC)</option>
            </select>
          </label>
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
              className={`btn full-width ${runtime?.manualPressed ? 'btn-active' : ''}`}
              onClick={() => onToggleManual(selected, 'left')}
            >
              {runtime?.manualPressed ? 'Release Switch' : 'Press Switch'}
            </button>
          )}
        </>
      )}

      {selected.type === 'elec-contact' && (
        <>
          <label className="field">
            <span>Linked Relay / Limit Tag</span>
            <input
              type="text"
              value={selected.config.linkTag ?? ''}
              placeholder="K1 or a1"
              onChange={(e) =>
                onUpdate(selected.id, { config: { linkTag: e.target.value } })
              }
            />
          </label>
          <label className="field">
            <span>Contact Type</span>
            <select
              value={selected.config.contactType ?? 'NO'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { contactType: e.target.value as ContactType },
                })
              }
            >
              <option value="NO">Normally Open (NO)</option>
              <option value="NC">Normally Closed (NC)</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>
              State: <strong>{runtime?.energized ? 'Closed' : 'Open'}</strong>
            </div>
          </div>
        </>
      )}

      {(selected.type === 'elec-relay' || selected.type === 'elec-solenoid') && (
        <>
          <label className="field">
            <span>
              {selected.type === 'elec-relay' ? 'Relay Tag (e.g. K1)' : 'Solenoid Tag (e.g. Y1)'}
            </span>
            <input
              type="text"
              value={selected.config.coilTag ?? ''}
              placeholder={selected.type === 'elec-relay' ? 'K1' : 'Y1'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  label: e.target.value || selected.label,
                  config: { coilTag: e.target.value },
                })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>
              Coil: <strong>{runtime?.energized ? 'Energized (24V)' : 'Off (0V)'}</strong>
            </div>
          </div>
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
