import React, { useMemo, useState } from 'react';
import {
  createDefaultHmiWidgets,
  createDefaultPlcProgram,
  getPlcModelSpec,
} from '../engine/plcEngine';
import type {
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
  HmiWidget,
  HmiWidgetKind,
  PlcProgram,
} from '../engine/types';

interface HmiPanelModalProps {
  comp: CircuitComponent;
  runtime?: ComponentRuntimeState;
  running: boolean;
  onUpdateConfig: (id: string, patch: { config: Partial<ComponentConfig> }) => void;
  onOpenPlcIde: () => void;
  onClose: () => void;
}

export const HmiPanelModal: React.FC<HmiPanelModalProps> = ({
  comp,
  runtime,
  running,
  onUpdateConfig,
  onOpenPlcIde,
  onClose,
}) => {
  const [editMode, setEditMode] = useState(false);

  const program: PlcProgram = useMemo(
    () => comp.config.plcProgram ?? createDefaultPlcProgram(),
    [comp.config.plcProgram]
  );
  const widgets = program.hmiWidgets ?? createDefaultHmiWidgets();
  const plcRt = runtime?.plcRuntime;
  const spec = getPlcModelSpec(program.model);

  const updateProgram = (updater: (p: PlcProgram) => PlcProgram) => {
    const next = updater(structuredClone(program));
    onUpdateConfig(comp.id, { config: { plcProgram: next } });
  };

  const resolveAddr = (tagOrAddr: string): string => {
    const clean = tagOrAddr.trim();
    if (clean.startsWith('%')) return clean.toUpperCase();
    const found = program.tags.find(
      (t) => t.name.toLowerCase() === clean.toLowerCase()
    );
    return found ? found.address.toUpperCase() : clean;
  };

  const readBit = (tagOrAddr: string): boolean => {
    if (!plcRt) return false;
    const addr = resolveAddr(tagOrAddr);
    if (addr.startsWith('%I') && !addr.startsWith('%IW')) return Boolean(plcRt.inputs[addr]);
    if (addr.startsWith('%Q')) return Boolean(plcRt.outputs[addr]);
    if (addr.startsWith('%M')) return Boolean(plcRt.memory[addr]);
    const base = tagOrAddr.trim().replace(/\.Q$/i, '');
    if (plcRt.timers[base]) return plcRt.timers[base].q;
    if (plcRt.counters[base]) return plcRt.counters[base].q;
    return Boolean(plcRt.memory[addr]);
  };

  const readNumeric = (w: HmiWidget): number => {
    const min = w.min ?? 0;
    const max = w.max ?? 100;
    if (!plcRt) return min;
    const addr = resolveAddr(w.tag);
    if (addr.startsWith('%IW')) {
      const raw = plcRt.analogInputs?.[addr] ?? 0;
      return min + (raw / 27648) * (max - min);
    }
    if (plcRt.reals?.[w.tag] !== undefined) return plcRt.reals[w.tag];
    if (plcRt.reals?.[addr] !== undefined) return plcRt.reals[addr];
    return min;
  };

  const setHmiBit = (tagOrAddr: string, val: boolean | undefined) => {
    const addr = resolveAddr(tagOrAddr);
    updateProgram((p) => {
      const next = { ...(p.forcedBits ?? {}) };
      if (val === undefined) delete next[addr];
      else next[addr] = val;
      return { ...p, forcedBits: Object.keys(next).length > 0 ? next : undefined };
    });
  };

  const toggleHmiBit = (tagOrAddr: string) => {
    const addr = resolveAddr(tagOrAddr);
    const cur = program.forcedBits?.[addr] ?? readBit(tagOrAddr);
    setHmiBit(addr, !cur);
  };

  const addWidget = () => {
    updateProgram((p) => {
      const list = p.hmiWidgets ? [...p.hmiWidgets] : createDefaultHmiWidgets();
      list.push({
        id: `hmi-${Date.now().toString(36)}`,
        kind: 'lamp',
        label: 'Status',
        tag: '%Q0.0',
        color: 'green',
      });
      return { ...p, hmiWidgets: list };
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="hmi-bezel"
        role="dialog"
        aria-modal="true"
        aria-label="SIMATIC KTP700 Basic HMI"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hmi-bezel-top">
          <span className="hmi-brand">SIMATIC HMI</span>
          <span className="hmi-model">KTP700 Basic PN • {spec.shortName}</span>
          <span className={`hmi-conn-pill ${running ? 'is-online' : ''}`}>
            {running ? '● PROFINET LIVE' : '○ PAUSED'}
          </span>
        </div>

        <div className="hmi-screen">
          <div className="hmi-screen-bar">
            <strong>{comp.label} — Operator Control Panel</strong>
            <span>{editMode ? 'Edit Mode (Configure Widgets)' : 'Runtime Screen'}</span>
          </div>

          <div className="hmi-grid">
            {widgets.map((w, idx) => {
              const bitOn = readBit(w.tag);
              const val = readNumeric(w);
              const min = w.min ?? 0;
              const max = w.max ?? 100;
              const frac = Math.max(0, Math.min(1, max > min ? (val - min) / (max - min) : 0));

              return (
                <div key={w.id} className="hmi-tile">
                  {editMode ? (
                    <div className="hmi-edit-form">
                      <div className="hmi-edit-row">
                        <input
                          value={w.label}
                          onChange={(e) =>
                            updateProgram((p) => {
                              const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                              list[idx].label = e.target.value;
                              p.hmiWidgets = list;
                              return p;
                            })
                          }
                          placeholder="Label"
                        />
                        <button
                          type="button"
                          className="plc-x-btn"
                          onClick={() =>
                            updateProgram((p) => {
                              const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                              p.hmiWidgets = list.filter((_, i) => i !== idx);
                              return p;
                            })
                          }
                        >
                          ×
                        </button>
                      </div>
                      <div className="hmi-edit-row">
                        <select
                          value={w.kind}
                          onChange={(e) =>
                            updateProgram((p) => {
                              const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                              list[idx].kind = e.target.value as HmiWidgetKind;
                              p.hmiWidgets = list;
                              return p;
                            })
                          }
                        >
                          <option value="toggle">Toggle Button</option>
                          <option value="button">Momentary Button</option>
                          <option value="lamp">Pilot Lamp</option>
                          <option value="gauge">Analog Gauge</option>
                          <option value="bar">Bargraph</option>
                          <option value="counter">Timer / Counter</option>
                        </select>
                        <input
                          value={w.tag}
                          onChange={(e) =>
                            updateProgram((p) => {
                              const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                              list[idx].tag = e.target.value;
                              p.hmiWidgets = list;
                              return p;
                            })
                          }
                          placeholder="Tag / %Q0.0 / %IW64"
                        />
                      </div>
                      {(w.kind === 'gauge' || w.kind === 'bar') && (
                        <div className="hmi-edit-row">
                          <input
                            type="number"
                            value={w.min ?? 0}
                            onChange={(e) =>
                              updateProgram((p) => {
                                const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                                list[idx].min = Number(e.target.value);
                                p.hmiWidgets = list;
                                return p;
                              })
                            }
                            placeholder="Min"
                          />
                          <input
                            type="number"
                            value={w.max ?? 10}
                            onChange={(e) =>
                              updateProgram((p) => {
                                const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                                list[idx].max = Number(e.target.value);
                                p.hmiWidgets = list;
                                return p;
                              })
                            }
                            placeholder="Max"
                          />
                          <input
                            value={w.unit ?? ''}
                            onChange={(e) =>
                              updateProgram((p) => {
                                const list = p.hmiWidgets ?? createDefaultHmiWidgets();
                                list[idx].unit = e.target.value;
                                p.hmiWidgets = list;
                                return p;
                              })
                            }
                            placeholder="Unit"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="hmi-tile-label">{w.label}</div>

                      {w.kind === 'toggle' && (
                        <button
                          type="button"
                          className={`hmi-touch-btn is-${w.color ?? 'green'} ${bitOn ? 'is-on' : ''}`}
                          onClick={() => toggleHmiBit(w.tag)}
                        >
                          {bitOn ? 'ON' : 'OFF'}
                        </button>
                      )}

                      {w.kind === 'button' && (
                        <button
                          type="button"
                          className={`hmi-touch-btn is-${w.color ?? 'blue'} ${bitOn ? 'is-on' : ''}`}
                          onPointerDown={() => setHmiBit(w.tag, true)}
                          onPointerUp={() => setHmiBit(w.tag, undefined)}
                          onPointerLeave={() => setHmiBit(w.tag, undefined)}
                        >
                          HOLD
                        </button>
                      )}

                      {w.kind === 'lamp' && (
                        <div className="hmi-lamp-wrap">
                          <div
                            className={`hmi-lamp is-${w.color ?? 'green'} ${bitOn ? 'is-on' : ''}`}
                          />
                          <span className="hmi-lamp-state">{bitOn ? 'ACTIVE' : 'OFF'}</span>
                        </div>
                      )}

                      {w.kind === 'gauge' && (() => {
                        const angle = -135 + frac * 270;
                        return (
                          <div className="hmi-gauge-wrap">
                            <svg viewBox="0 0 100 66" className="hmi-gauge-svg">
                              <path
                                d="M 16 54 A 36 36 0 1 1 84 54"
                                fill="none"
                                stroke="#334155"
                                strokeWidth="7"
                                strokeLinecap="round"
                              />
                              <path
                                d="M 16 54 A 36 36 0 1 1 84 54"
                                fill="none"
                                stroke="#0d9488"
                                strokeWidth="7"
                                strokeLinecap="round"
                                strokeDasharray={`${frac * 170} 200`}
                              />
                              <g transform={`translate(50, 50) rotate(${angle})`}>
                                <line x1="0" y1="4" x2="0" y2="-28" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
                                <circle cx="0" cy="0" r="3.5" fill="#f8fafc" />
                              </g>
                            </svg>
                            <div className="hmi-gauge-val">
                              {val.toFixed(1)} {w.unit ?? ''}
                            </div>
                          </div>
                        );
                      })()}

                      {w.kind === 'bar' && (
                        <div className="hmi-bar-wrap">
                          <div className="hmi-bar-track">
                            <div
                              className="hmi-bar-fill"
                              style={{ width: `${Math.round(frac * 100)}%` }}
                            />
                          </div>
                          <div className="hmi-gauge-val">
                            {val.toFixed(1)} {w.unit ?? ''}
                          </div>
                        </div>
                      )}

                      {w.kind === 'counter' && (() => {
                        const t = plcRt?.timers?.[w.tag];
                        const c = plcRt?.counters?.[w.tag];
                        return (
                          <div className="hmi-counter-readout">
                            {t
                              ? `${t.et.toFixed(1)} / ${t.pt.toFixed(1)}s`
                              : c
                                ? `${c.cv} / ${c.pv}`
                                : '0'}
                          </div>
                        );
                      })()}

                      <div className="hmi-tile-tag">{w.tag}</div>
                    </>
                  )}
                </div>
              );
            })}

            {editMode && (
              <button type="button" className="hmi-add-tile" onClick={addWidget}>
                + Add Widget
              </button>
            )}
          </div>
        </div>

        {/* Physical KTP700 Function Keys along bottom bezel */}
        <div className="hmi-fkeys">
          <button type="button" className="hmi-fkey" onClick={onOpenPlcIde}>
            F1 • TIA IDE
          </button>
          <button
            type="button"
            className="hmi-fkey"
            onClick={() => updateProgram((p) => ({ ...p, forcedBits: undefined }))}
          >
            F2 • Clear Forces
          </button>
          <button
            type="button"
            className={`hmi-fkey ${editMode ? 'is-active' : ''}`}
            onClick={() => setEditMode((m) => !m)}
          >
            F3 • {editMode ? 'Done Edit' : 'Edit Screen'}
          </button>
          <button type="button" className="hmi-fkey" onClick={onClose}>
            F4 • Close HMI
          </button>
        </div>
      </div>
    </div>
  );
};
