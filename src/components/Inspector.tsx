import React from 'react';
import { COMPONENT_SPECS, isElectricPort, portKey } from '../engine/components';
import { resolveCylinderLimits } from '../engine/solver';
import type {
  Circuit,
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
  Connection,
  ContactType,
  FaultKind,
  LampColor,
  LogicGateKind,
  RotationDeg,
  SensorKind,
  ThrottleDirection,
  TimerMode,
  ValveSideConfig,
} from '../engine/types';
import {
  hasManualSide,
  isDirectionalValve,
  resolveValveConfig,
} from '../engine/valveConfig';

interface InspectorProps {
  selected: CircuitComponent | null;
  selectedCount: number;
  selectedConn: Connection | null;
  circuit: Circuit;
  runtime?: ComponentRuntimeState;
  portPressures: Record<string, number>;
  energizedPorts?: Record<string, boolean>;
  running: boolean;
  onUpdate: (
    id: string,
    patch: {
      label?: string;
      rotation?: RotationDeg;
      flipX?: boolean;
      flipY?: boolean;
      fault?: FaultKind;
      config?: Partial<ComponentConfig>;
    }
  ) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onDeleteSelected: () => void;
  onCopySelected: () => void;
  onAlignSelected: (axis: 'x' | 'y') => void;
  onToggleManual: (comp: CircuitComponent, side: 'left' | 'right') => void;
  onResetCounter: (id: string) => void;
  onOpenConfigurator: (compId: string) => void;
  onResetConnRoute: (connId: string) => void;
  onToggleConnLeak: (connId: string) => void;
  onDeleteConn: (connId: string) => void;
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
  selectedCount,
  selectedConn,
  circuit,
  runtime,
  portPressures,
  energizedPorts,
  running,
  onUpdate,
  onDuplicate,
  onDelete,
  onDeleteSelected,
  onCopySelected,
  onAlignSelected,
  onToggleManual,
  onResetCounter,
  onOpenConfigurator,
  onResetConnRoute,
  onToggleConnLeak,
  onDeleteConn,
}) => {
  if (selectedCount > 1) {
    return (
      <aside className="inspector">
        <div className="panel-title">{selectedCount} Selected</div>
        {running && (
          <div className="running-lock-banner">Running — Pause to edit</div>
        )}
        <div className="telemetry-box">
          Drag any selected component to move the group together.
        </div>
        <div className="field-row">
          <button
            type="button"
            className="btn"
            disabled={running}
            onClick={() => onAlignSelected('x')}
          >
            Align X
          </button>
          <button
            type="button"
            className="btn"
            disabled={running}
            onClick={() => onAlignSelected('y')}
          >
            Align Y
          </button>
        </div>
        <div className="field-row">
          <button
            type="button"
            className="btn"
            disabled={running}
            onClick={onCopySelected}
          >
            Copy (Ctrl+C)
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={running}
            onClick={onDeleteSelected}
          >
            Delete All
          </button>
        </div>
      </aside>
    );
  }

  if (!selected && selectedConn) {
    const cFrom = circuit.components.find((c) => c.id === selectedConn.fromComp);
    const cTo = circuit.components.find((c) => c.id === selectedConn.toComp);
    const isElec =
      Boolean(cFrom && isElectricPort(cFrom, selectedConn.fromPort)) &&
      Boolean(cTo && isElectricPort(cTo, selectedConn.toPort));
    const kA = portKey(selectedConn.fromComp, selectedConn.fromPort);
    const kB = portKey(selectedConn.toComp, selectedConn.toPort);
    const maxP = Math.max(portPressures[kA] ?? 0, portPressures[kB] ?? 0);
    const energized = Boolean(energizedPorts?.[kA] || energizedPorts?.[kB]);
    const wpCount = selectedConn.waypoints?.length ?? 0;
    const hasCustomRoute = wpCount > 0 || Boolean(selectedConn.midOffset);

    return (
      <aside className="inspector">
        <div className="panel-title">{isElec ? 'Electrical Wire' : 'Pneumatic Pipe'}</div>
        {running && (
          <div className="running-lock-banner">Running — Pause to route/delete</div>
        )}
        <div className="telemetry-box">
          <div>
            From: <strong>{cFrom?.label ?? selectedConn.fromComp}:{selectedConn.fromPort}</strong>
          </div>
          <div>
            To: <strong>{cTo?.label ?? selectedConn.toComp}:{selectedConn.toPort}</strong>
          </div>
          <div>
            State:{' '}
            <strong>
              {isElec ? (energized ? '24.0 V DC' : '0 V / Open') : `${maxP.toFixed(2)} bar`}
            </strong>
          </div>
          <div>
            Routing: <strong>{hasCustomRoute ? `Manual (${wpCount} wp)` : 'Auto Orthogonal'}</strong>
          </div>
        </div>
        <div className="inspector-hint">
          Drag square handles on segments, or double-click the line to add a waypoint. Double-click a circle waypoint to remove it.
        </div>
        {!isElec && (
          <button
            type="button"
            className={`btn full-width ${selectedConn.faultLeak ? 'btn-danger' : ''}`}
            onClick={() => onToggleConnLeak(selectedConn.id)}
          >
            {selectedConn.faultLeak ? 'Clear Pipe Leak Fault' : 'Inject Pipe Leak Fault'}
          </button>
        )}
        <button
          type="button"
          className="btn full-width"
          disabled={running || !hasCustomRoute}
          onClick={() => onResetConnRoute(selectedConn.id)}
        >
          Reset Route (Auto)
        </button>
        <button
          type="button"
          className="btn btn-danger full-width"
          disabled={running}
          onClick={() => onDeleteConn(selectedConn.id)}
        >
          Delete Connection
        </button>
      </aside>
    );
  }

  if (!selected) {
    return (
      <aside className="inspector inspector-empty">
        <div className="panel-title">Inspector</div>
        {running && (
          <div className="running-lock-banner">Running — Pause to edit</div>
        )}
        <div className="telemetry-box">
          <div className="inspector-hint">
            Select a component to inspect or edit. Hold <code>Shift</code> + drag for box select.
          </div>
          <div className="inspector-hint">
            Click a pipe/wire while wiring to insert a T-Junction automatically.
          </div>
        </div>
        <div className="telemetry-box">
          <div><strong>Shortcuts (Paused)</strong></div>
          <div><code>R</code> / <code>H</code> / <code>V</code> — Rotate / Flip</div>
          <div><code>Ctrl+C/V</code> — Copy / Paste</div>
          <div><code>Ctrl+D</code> — Duplicate</div>
          <div><code>.</code> — Single-Step</div>
          <div><code>F</code> — Fit to view</div>
          <div><code>Ctrl+Z/Y</code> — Undo / Redo</div>
        </div>
      </aside>
    );
  }

  const spec = COMPONENT_SPECS[selected.type];

  return (
    <aside className="inspector">
      <div className="panel-title">{spec.name}</div>
      {running && (
        <div className="running-lock-banner">Running — Pause to edit</div>
      )}

      <label className="field">
        <span>Label</span>
        <input
          type="text"
          disabled={running}
          value={selected.label}
          onChange={(e) => onUpdate(selected.id, { label: e.target.value })}
        />
      </label>

      <div className="field-row">
        <button
          type="button"
          className="btn"
          disabled={running}
          title="Rotate 90° clockwise (Shortcut: R)"
          onClick={() => {
            const nextRot = (((selected.rotation ?? 0) + 90) % 360) as RotationDeg;
            onUpdate(selected.id, { rotation: nextRot });
          }}
        >
          Rot {selected.rotation ?? 0}°
        </button>
        <button
          type="button"
          className={`btn ${selected.flipX ? 'btn-active' : ''}`}
          disabled={running}
          title="Flip Horizontal (Shortcut: H)"
          onClick={() => onUpdate(selected.id, { flipX: !selected.flipX })}
        >
          Flip H
        </button>
        <button
          type="button"
          className={`btn ${selected.flipY ? 'btn-active' : ''}`}
          disabled={running}
          title="Flip Vertical (Shortcut: V)"
          onClick={() => onUpdate(selected.id, { flipY: !selected.flipY })}
        >
          Flip V
        </button>
      </div>
      <div className="field-row">
        <button
          type="button"
          className="btn"
          disabled={running}
          title="Duplicate component (Ctrl+D)"
          onClick={() => onDuplicate(selected.id)}
        >
          Duplicate
        </button>
      </div>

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
              disabled={running}
              title={running ? 'Pause simulation to configure valve' : 'Configure Valve'}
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

      {selected.type === 'sequence-valve' && (
        <>
          <label className="field">
            <span>
              Switching Threshold: {(selected.config.thresholdBar ?? 4.5).toFixed(1)} bar
            </span>
            <input
              type="range"
              min={1.0}
              max={9.0}
              step={0.5}
              value={selected.config.thresholdBar ?? 4.5}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { thresholdBar: Number(e.target.value) },
                })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>
              Pilot 12: <strong>{(portPressures[portKey(selected.id, '12')] ?? 0).toFixed(2)} bar</strong>
            </div>
            <div>
              Output 2: <strong>{runtime?.valvePos === 1 ? 'Open (1→2)' : 'Exhaust (2→3)'}</strong>
            </div>
          </div>
        </>
      )}

      {selected.type === 'cylinder-da' && (() => {
        const isSingle = selected.config.cylinderKind === 'single-acting';
        const limits = resolveCylinderLimits(selected);
        return (
          <>
            <button
              type="button"
              className="btn btn-active full-width"
              disabled={running}
              title={running ? 'Pause simulation to configure cylinder' : 'Configure Cylinder'}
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

      {selected.type === 'elec-timer' && (
        <>
          <label className="field">
            <span>Timer Tag (e.g. T1)</span>
            <input
              type="text"
              value={selected.config.coilTag ?? ''}
              placeholder="T1"
              onChange={(e) =>
                onUpdate(selected.id, {
                  label: e.target.value || selected.label,
                  config: { coilTag: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>Timer Mode</span>
            <select
              value={selected.config.timerMode ?? 'TON'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { timerMode: e.target.value as TimerMode },
                })
              }
            >
              <option value="TON">TON — On-Delay</option>
              <option value="TOF">TOF — Off-Delay</option>
            </select>
          </label>
          <label className="field">
            <span>Delay Time: {(selected.config.delaySeconds ?? 2).toFixed(1)} s</span>
            <input
              type="range"
              min={0.2}
              max={15}
              step={0.2}
              value={selected.config.delaySeconds ?? 2}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { delaySeconds: Number(e.target.value) },
                })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>
              Coil: <strong>{runtime?.coilPowered ? 'Powered (24V)' : 'Off (0V)'}</strong>
            </div>
            <div>
              Timer:{' '}
              <strong>
                {(runtime?.timerElapsed ?? 0).toFixed(2)}s / {(selected.config.delaySeconds ?? 2).toFixed(1)}s
              </strong>
            </div>
            <div>
              Contacts: <strong>{runtime?.energized ? 'Active' : 'Idle'}</strong>
            </div>
          </div>
        </>
      )}

      {selected.type === 'elec-counter' && (
        <>
          <label className="field">
            <span>Counter Tag (e.g. C1)</span>
            <input
              type="text"
              value={selected.config.coilTag ?? ''}
              placeholder="C1"
              onChange={(e) =>
                onUpdate(selected.id, {
                  label: e.target.value || selected.label,
                  config: { coilTag: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>Preset Count (1–99)</span>
            <input
              type="number"
              min={1}
              max={99}
              step={1}
              value={selected.config.counterPreset ?? 3}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: {
                    counterPreset: Math.max(1, Math.min(99, Math.round(Number(e.target.value) || 1))),
                  },
                })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>
              Count:{' '}
              <strong>
                {runtime?.counterValue ?? 0} / {Math.max(1, Math.round(selected.config.counterPreset ?? 3))}
              </strong>
            </div>
            <div>
              Contacts: <strong>{runtime?.energized ? 'Triggered' : 'Counting'}</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn full-width"
            onClick={() => onResetCounter(selected.id)}
          >
            Reset Count to 0
          </button>
        </>
      )}

      {selected.type === 'elec-estop' && (
        <>
          <div className="telemetry-box">
            <div>
              Status:{' '}
              <strong>
                {runtime?.manualPressed ? 'TRIPPED (Open)' : 'Armed (NC Closed)'}
              </strong>
            </div>
          </div>
          {running && (
            <button
              type="button"
              className={`btn full-width ${runtime?.manualPressed ? 'btn-danger' : ''}`}
              onClick={() => onToggleManual(selected, 'left')}
            >
              {runtime?.manualPressed ? 'Release E-Stop' : 'Trip E-Stop'}
            </button>
          )}
        </>
      )}

      {selected.type === 'elec-lamp' && (
        <>
          <label className="field">
            <span>Lamp Color</span>
            <select
              value={selected.config.lampColor ?? 'green'}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { lampColor: e.target.value as LampColor },
                })
              }
            >
              <option value="green">Green (Run / OK)</option>
              <option value="red">Red (Fault / Stop)</option>
              <option value="amber">Amber (Warning)</option>
              <option value="blue">Blue (Info / Reset)</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>
              State: <strong>{runtime?.energized ? 'ON (24V)' : 'OFF'}</strong>
            </div>
          </div>
        </>
      )}

      {selected.type === 'text-note' && (
        <>
          <label className="field">
            <span>Note Text</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.noteText ?? ''}
              onChange={(e) =>
                onUpdate(selected.id, {
                  label: e.target.value || 'Note',
                  config: { noteText: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>Font Size: {selected.config.fontSize ?? 13}px</span>
            <input
              type="range"
              disabled={running}
              min={10}
              max={24}
              step={1}
              value={selected.config.fontSize ?? 13}
              onChange={(e) =>
                onUpdate(selected.id, {
                  config: { fontSize: Number(e.target.value) },
                })
              }
            />
          </label>
        </>
      )}

      {(selected.type === 'air-frl' || selected.type === 'pressure-regulator') && (
        <label className="field">
          <span>
            Regulated Pressure: {(selected.config.regulatedBar ?? (selected.type === 'air-frl' ? 6 : 4)).toFixed(1)} bar
          </span>
          <input
            type="range"
            disabled={running}
            min={0.5}
            max={10}
            step={0.5}
            value={selected.config.regulatedBar ?? (selected.type === 'air-frl' ? 6 : 4)}
            onChange={(e) =>
              onUpdate(selected.id, { config: { regulatedBar: Number(e.target.value) } })
            }
          />
        </label>
      )}

      {selected.type === 'air-reservoir' && (
        <>
          <label className="field">
            <span>Tank Volume: {(selected.config.tankVolume ?? 1.5).toFixed(1)} L</span>
            <input
              type="range"
              disabled={running}
              min={0.5}
              max={5.0}
              step={0.5}
              value={selected.config.tankVolume ?? 1.5}
              onChange={(e) =>
                onUpdate(selected.id, { config: { tankVolume: Number(e.target.value) } })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>Stored Pressure: <strong>{(runtime?.tankPressure ?? 0).toFixed(2)} bar</strong></div>
          </div>
        </>
      )}

      {selected.type === 'throttle-valve' && (
        <label className="field">
          <span>Opening: {Math.round((selected.config.opening ?? 0.3) * 100)}%</span>
          <input
            type="range"
            disabled={running}
            min={5}
            max={100}
            step={1}
            value={Math.round((selected.config.opening ?? 0.3) * 100)}
            onChange={(e) =>
              onUpdate(selected.id, { config: { opening: Number(e.target.value) / 100 } })
            }
          />
        </label>
      )}

      {selected.type === 'flow-meter' && (
        <div className="telemetry-box">
          <div>Flow Rate: <strong>{(runtime?.flowLpm ?? 0).toFixed(1)} L/min</strong></div>
        </div>
      )}

      {selected.type === 'air-motor' && (
        <div className="telemetry-box">
          <div>Speed: <strong>{Math.round(runtime?.motorRpm ?? 0)} rpm</strong></div>
        </div>
      )}

      {selected.type === 'vacuum-gen' && (
        <div className="telemetry-box">
          <div>Vacuum Cup: <strong>{runtime?.energized ? 'Gripping (-0.8 bar)' : 'Released'}</strong></div>
        </div>
      )}

      {selected.type === 'elec-changeover' && (
        <>
          <label className="field">
            <span>Linked Tag (e.g. K1, a1, T1)</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.linkTag ?? ''}
              onChange={(e) => onUpdate(selected.id, { config: { linkTag: e.target.value } })}
            />
          </label>
          <div className="telemetry-box">
            <div>Active Path: <strong>{runtime?.energized ? 'COM → NO (14)' : 'COM → NC (12)'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'elec-proximity' && (
        <>
          <label className="field">
            <span>Target Limit / Tag (e.g. a1)</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.linkTag ?? ''}
              onChange={(e) => onUpdate(selected.id, { config: { linkTag: e.target.value } })}
            />
          </label>
          <label className="field">
            <span>Sensor Type</span>
            <select
              disabled={running}
              value={selected.config.sensorKind ?? 'magnetic'}
              onChange={(e) =>
                onUpdate(selected.id, { config: { sensorKind: e.target.value as SensorKind } })
              }
            >
              <option value="magnetic">Magnetic Reed</option>
              <option value="inductive">Inductive</option>
              <option value="capacitive">Capacitive</option>
              <option value="optical">Optical</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>Output (BK): <strong>{runtime?.energized ? 'HIGH (24V)' : 'LOW (0V)'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'elec-buzzer' && (
        <div className="telemetry-box">
          <div>Buzzer: <strong>{runtime?.energized ? 'ACTIVE (24V)' : 'Silent'}</strong></div>
        </div>
      )}

      {selected.type === 'logic-gate' && (
        <>
          <label className="field">
            <span>Gate Function</span>
            <select
              disabled={running}
              value={selected.config.gateKind ?? 'AND'}
              onChange={(e) => {
                const gk = e.target.value as LogicGateKind;
                onUpdate(selected.id, { label: gk, config: { gateKind: gk } });
              }}
            >
              <option value="AND">AND (&amp;)</option>
              <option value="OR">OR (≥1)</option>
              <option value="NOT">NOT (1○)</option>
              <option value="NAND">NAND (&amp;○)</option>
              <option value="NOR">NOR (≥1○)</option>
              <option value="XOR">XOR (=1)</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>Output Q: <strong>{runtime?.logicOut ? 'HIGH (1 / 24V)' : 'LOW (0)'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'logic-rs' && (
        <div className="telemetry-box">
          <div>Latch Q: <strong>{runtime?.logicOut ? 'SET (1 / 24V)' : 'RESET (0)'}</strong></div>
        </div>
      )}

      {selected.type === 'logic-clock' && (
        <>
          <label className="field">
            <span>Period: {(selected.config.periodSeconds ?? 2).toFixed(1)} s</span>
            <input
              type="range"
              disabled={running}
              min={0.4}
              max={10}
              step={0.2}
              value={selected.config.periodSeconds ?? 2}
              onChange={(e) =>
                onUpdate(selected.id, { config: { periodSeconds: Number(e.target.value) } })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>Clock Q: <strong>{runtime?.logicOut ? 'HIGH (1 / 24V)' : 'LOW (0)'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'elec-pressure-switch' && (
        <>
          <label className="field">
            <span>Threshold: {(selected.config.thresholdBar ?? 4).toFixed(1)} bar</span>
            <input
              type="range"
              disabled={running}
              min={1}
              max={9}
              step={0.5}
              value={selected.config.thresholdBar ?? 4}
              onChange={(e) =>
                onUpdate(selected.id, { config: { thresholdBar: Number(e.target.value) } })
              }
            />
          </label>
          <label className="field">
            <span>Contact Type</span>
            <select
              disabled={running}
              value={selected.config.contactType ?? 'NO'}
              onChange={(e) =>
                onUpdate(selected.id, { config: { contactType: e.target.value as ContactType } })
              }
            >
              <option value="NO">Normally Open (NO)</option>
              <option value="NC">Normally Closed (NC)</option>
            </select>
          </label>
          <div className="telemetry-box">
            <div>Port 1: <strong>{(portPressures[portKey(selected.id, '1')] ?? 0).toFixed(2)} bar</strong></div>
            <div>Contact: <strong>{runtime?.energized ? 'CLOSED' : 'OPEN'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'elec-voltmeter' && (
        <div className="telemetry-box">
          <div>Reading: <strong>{(runtime?.voltage ?? 0).toFixed(1)} V DC</strong></div>
        </div>
      )}

      {selected.type === 'elec-ammeter' && (
        <div className="telemetry-box">
          <div>Current: <strong>{runtime?.currentMa ?? 0} mA</strong></div>
        </div>
      )}

      {selected.type === 'elec-analog-pressure' && (
        <div className="telemetry-box">
          <div>Pressure: <strong>{(runtime?.analogEng ?? 0).toFixed(2)} bar</strong></div>
          <div>Output: <strong>{(runtime?.analogEng ?? 0).toFixed(2)} V (0–10V)</strong></div>
          <div>S7 Raw: <strong>{runtime?.analogRaw ?? 0} / 27648</strong></div>
        </div>
      )}

      {selected.type === 'elec-analog-position' && (
        <>
          <label className="field">
            <span>Target Cylinder Label (e.g. A, B)</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.linkTag ?? 'A'}
              onChange={(e) =>
                onUpdate(selected.id, { config: { linkTag: e.target.value } })
              }
            />
          </label>
          <div className="telemetry-box">
            <div>Stroke: <strong>{(runtime?.analogEng ?? 0).toFixed(1)}%</strong></div>
            <div>Output: <strong>{((runtime?.analogEng ?? 0) / 10).toFixed(2)} V</strong></div>
            <div>S7 Raw: <strong>{runtime?.analogRaw ?? 0} / 27648</strong></div>
          </div>
        </>
      )}

      {selected.type === 'plc-s7-1200' && (() => {
        const prog = selected.config.plcProgram;
        const plcRt = runtime?.plcRuntime;
        const activeIn = plcRt
          ? Object.entries(plcRt.inputs)
              .filter(([, v]) => v)
              .map(([k]) => k)
          : [];
        const activeOut = plcRt
          ? Object.entries(plcRt.outputs)
              .filter(([, v]) => v)
              .map(([k]) => k)
          : [];
        return (
          <>
            <button
              type="button"
              className="btn btn-active full-width"
              onClick={() => onOpenConfigurator(selected.id)}
            >
              {running ? 'Monitor TIA Portal IDE (Live)…' : 'Open TIA Portal IDE (OB1)…'}
            </button>
            <div className="telemetry-box">
              <div>CPU: <strong>SIMATIC S7-1200 (1214C)</strong></div>
              <div>Language: <strong>{prog?.language ?? 'LAD'}</strong> ({prog?.networks.length ?? 0} NW)</div>
              <div>Active I: <strong>{activeIn.length > 0 ? activeIn.join(', ') : 'None'}</strong></div>
              <div>Active Q: <strong>{activeOut.length > 0 ? activeOut.join(', ') : 'None'}</strong></div>
              {plcRt?.sclError && (
                <div className="conflict-inline">SCL Error: {plcRt.sclError}</div>
              )}
            </div>
            <div className="inspector-hint">
              Double-click the PLC anytime (even while running) to edit LAD/SCL or watch live green Online Monitoring.
            </div>
          </>
        );
      })()}

      {selected.type === 'grafcet-step' && (
        <>
          <label className="field checkbox-field">
            <input
              type="checkbox"
              disabled={running}
              checked={Boolean(selected.config.initialStep)}
              onChange={(e) =>
                onUpdate(selected.id, { config: { initialStep: e.target.checked } })
              }
            />
            <span>Initial Step (Active at Reset)</span>
          </label>
          <div className="telemetry-box">
            <div>State: <strong>{runtime?.energized ? 'ACTIVE ●' : 'Inactive'}</strong></div>
            <div>Dwell Time: <strong>{(runtime?.timerElapsed ?? 0).toFixed(2)} s</strong></div>
          </div>
        </>
      )}

      {selected.type === 'grafcet-transition' && (
        <>
          <label className="field">
            <span>Condition (e.g. a1, Start &amp; a0, t&gt;1.5)</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.condition ?? ''}
              onChange={(e) =>
                onUpdate(selected.id, { config: { condition: e.target.value } })
              }
              placeholder="a1"
            />
          </label>
          <div className="telemetry-box">
            <div>Status: <strong>{runtime?.energized ? 'FIRING' : 'Waiting'}</strong></div>
          </div>
        </>
      )}

      {selected.type === 'grafcet-action' && (
        <>
          <label className="field">
            <span>Action Tag (Solenoid / Relay e.g. Y1, K1)</span>
            <input
              type="text"
              disabled={running}
              value={selected.config.actionTag ?? ''}
              onChange={(e) =>
                onUpdate(selected.id, { config: { actionTag: e.target.value } })
              }
              placeholder="Y1"
            />
          </label>
          <div className="telemetry-box">
            <div>Output: <strong>{runtime?.energized ? 'ACTIVE' : 'OFF'}</strong></div>
          </div>
        </>
      )}

      {selected.type !== 'text-note' && (
        <label className="field fault-field">
          <span>Fault Injection (Live)</span>
          <select
            value={selected.fault ?? 'none'}
            onChange={(e) =>
              onUpdate(selected.id, { fault: e.target.value as FaultKind })
            }
          >
            <option value="none">Normal (No Fault)</option>
            <option value="leak">Pneumatic Air Leak</option>
            <option value="stuck">Valve Spool Stuck</option>
            <option value="blocked-exhaust">Exhaust Blocked / Silencer Clogged</option>
            <option value="open-coil">Electrical Open Coil / Burnout</option>
          </select>
        </label>
      )}

      <button
        type="button"
        className="btn btn-danger full-width"
        disabled={running}
        onClick={() => onDelete(selected.id)}
      >
        Delete Component
      </button>
    </aside>
  );
};
