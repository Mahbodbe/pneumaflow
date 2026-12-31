import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import type { HmiHwSwitchInfo } from './StandaloneHmiTab';

interface HmiPanelModalProps {
  comp: CircuitComponent;
  runtime?: ComponentRuntimeState;
  running: boolean;
  manualSwitches?: HmiHwSwitchInfo[];
  standalone?: boolean;
  onStartSim: () => void;
  onHwButton?: (compId: string, pressed: boolean, toggle?: boolean) => void;
  onUpdateConfig: (id: string, patch: { config: Partial<ComponentConfig> }) => void;
  onOpenPlcIde: () => void;
  onClose: () => void;
}

export const HmiPanelModal: React.FC<HmiPanelModalProps> = ({
  comp,
  runtime,
  running,
  manualSwitches = [],
  standalone = false,
  onStartSim,
  onHwButton,
  onUpdateConfig,
  onOpenPlcIde,
  onClose,
}) => {
  // Always open in Stopped / Design-ready state (like WinCC Runtime) until user clicks Start Runtime
  const [hmiRuntime, setHmiRuntime] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.max(24, Math.round((window.innerWidth - 620) / 2)),
    y: Math.max(56, Math.round((window.innerHeight - 460) / 2)),
  }));
  const bezelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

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

  // Clear momentary HMI bits cleanly when modal unmounts
  useEffect(() => {
    return () => {
      if (program.hmiBits && Object.keys(program.hmiBits).length > 0) {
        onUpdateConfig(comp.id, {
          config: { plcProgram: { ...program, hmiBits: undefined } },
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolveAddr = (tagOrAddr: string): string => {
    const clean = tagOrAddr.trim();
    if (clean.startsWith('%')) return clean.toUpperCase();
    const found = program.tags.find(
      (t) => t.name.toLowerCase() === clean.toLowerCase()
    );
    return found ? found.address.toUpperCase() : clean;
  };

  const isPhysicalInput = (tagOrAddr: string): boolean => {
    const addr = resolveAddr(tagOrAddr);
    return addr.startsWith('%I') && !addr.startsWith('%IW');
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

  // HMI writes ONLY to %M memory bits (never forces physical %I inputs!)
  const setHmiMemoryBit = (tagOrAddr: string, val: boolean | undefined) => {
    const addr = resolveAddr(tagOrAddr);
    if (!addr.startsWith('%M')) return;
    updateProgram((p) => {
      const next = { ...(p.hmiBits ?? {}) };
      if (val === undefined) delete next[addr];
      else next[addr] = val;
      return { ...p, hmiBits: Object.keys(next).length > 0 ? next : undefined };
    });
  };

  const toggleHmiMemoryBit = (tagOrAddr: string) => {
    const addr = resolveAddr(tagOrAddr);
    if (!addr.startsWith('%M')) return;
    const cur = Boolean(program.hmiBits?.[addr] ?? readBit(addr));
    setHmiMemoryBit(addr, !cur);
  };

  const fixWidgetToMemoryBit = (idx: number) => {
    updateProgram((p) => {
      const list = p.hmiWidgets ? [...p.hmiWidgets] : createDefaultHmiWidgets();
      const targetAddr = `%M0.${Math.min(7, idx + 1)}`;
      list[idx] = { ...list[idx], tag: targetAddr };
      return { ...p, hmiWidgets: list };
    });
  };

  const handleToggleRuntime = () => {
    if (!hmiRuntime) {
      setEditMode(false);
      setHmiRuntime(true);
      if (!running) onStartSim();
    } else {
      setHmiRuntime(false);
      if (program.hmiBits && Object.keys(program.hmiBits).length > 0) {
        updateProgram((p) => ({ ...p, hmiBits: undefined }));
      }
    }
  };

  const handlePopOutTab = () => {
    const url = `${window.location.origin}${window.location.pathname}?hmi=${encodeURIComponent(comp.id)}`;
    window.open(url, `pneumaflow-hmi-${comp.id}`);
    onClose();
  };

  const addWidget = () => {
    updateProgram((p) => {
      const list = p.hmiWidgets ? [...p.hmiWidgets] : createDefaultHmiWidgets();
      list.push({
        id: `hmi-${Date.now().toString(36)}`,
        kind: 'button',
        label: 'Pushbutton',
        tag: '%M0.1',
        color: 'green',
      });
      return { ...p, hmiWidgets: list };
    });
  };

  const isLive = hmiRuntime && running;

  const panelContent = (
    <div
      ref={bezelRef}
      className={`hmi-bezel ${standalone ? 'hmi-standalone-bezel' : 'hmi-floating-bezel'}`}
      role="dialog"
      aria-label="SIMATIC KTP700 Basic HMI"
      style={standalone ? undefined : { left: pos.x, top: pos.y }}
    >
      <div
        className={`hmi-bezel-top ${standalone ? '' : 'is-draggable'}`}
        onPointerDown={(e) => {
          if (standalone) return;
          if ((e.target as HTMLElement).closest('button')) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          const bw = bezelRef.current?.offsetWidth ?? 620;
          const bh = bezelRef.current?.offsetHeight ?? 420;
          setPos({
            x: Math.max(8, Math.min(window.innerWidth - bw - 8, dragRef.current.origX + dx)),
            y: Math.max(8, Math.min(window.innerHeight - bh - 8, dragRef.current.origY + dy)),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
      >
        <span className="hmi-brand">SIMATIC HMI</span>
        <span className="hmi-model">
          KTP700 Basic PN • {spec.shortName}
          {!standalone && ' (Drag to move)'}
        </span>
        <div className="hmi-top-right">
          <span className={`hmi-conn-pill ${isLive ? 'is-online' : ''}`}>
            {isLive ? '● WINCC LIVE' : '○ STOPPED'}
          </span>
          {!standalone && (
            <button
              type="button"
              className="hmi-popout-btn"
              onClick={handlePopOutTab}
              title="Open KTP700 HMI in a separate browser tab synced live with this PLC"
            >
              ↗ Pop Out Tab
            </button>
          )}
        </div>
      </div>

      <div className="hmi-screen">
        <div className="hmi-screen-bar">
          <strong>{comp.label} — Operator Control Panel</strong>
          <div className="hmi-bar-actions">
            <button
              type="button"
              className={`hmi-runtime-btn ${isLive ? 'is-running' : ''}`}
              onClick={handleToggleRuntime}
            >
              {isLive ? '■ Stop Runtime' : '▶ Start Runtime'}
            </button>
          </div>
        </div>

        {!isLive && !editMode && (
          <div className="hmi-stopped-banner">
            WinCC Runtime is stopped. Click <strong>▶ Start Runtime</strong> to operate the touchscreen, or <strong>F3 • Edit Screen</strong> to bind buttons to <code>%M</code> memory bits.
          </div>
        )}

        <div className="hmi-grid">
          {widgets.map((w, idx) => {
            const bitOn = isLive ? readBit(w.tag) : false;
            const val = isLive ? readNumeric(w) : (w.min ?? 0);
            const min = w.min ?? 0;
            const max = w.max ?? 100;
            const frac = Math.max(0, Math.min(1, max > min ? (val - min) / (max - min) : 0));
            const badInputBind =
              (w.kind === 'button' || w.kind === 'toggle') && isPhysicalInput(w.tag);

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
                        <option value="button">Momentary Pushbutton</option>
                        <option value="toggle">Toggle Switch</option>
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
                        placeholder="%M0.1 / %Q0.0 / %IW64"
                      />
                    </div>
                    {badInputBind && (
                      <div className="hmi-warn-note">
                        Bind buttons to %M bits (not physical %I)!
                      </div>
                    )}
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

                    {badInputBind ? (
                      <button
                        type="button"
                        className="hmi-touch-btn is-amber is-on"
                        onClick={() => fixWidgetToMemoryBit(idx)}
                        title="HMI buttons write to %M memory bits, not physical %I inputs. Click to rebind automatically!"
                      >
                        Fix → %M0.{Math.min(7, idx + 1)}
                      </button>
                    ) : (
                      <>
                        {w.kind === 'button' && (
                          <button
                            type="button"
                            disabled={!isLive}
                            className={`hmi-touch-btn is-${w.color ?? 'green'} ${bitOn ? 'is-on' : ''}`}
                            onPointerDown={(e) => {
                              if (!isLive) return;
                              e.currentTarget.setPointerCapture?.(e.pointerId);
                              setHmiMemoryBit(w.tag, true);
                              const release = () => {
                                setHmiMemoryBit(w.tag, false);
                                window.removeEventListener('pointerup', release);
                                window.removeEventListener('pointercancel', release);
                              };
                              window.addEventListener('pointerup', release);
                              window.addEventListener('pointercancel', release);
                            }}
                            onPointerUp={() => setHmiMemoryBit(w.tag, false)}
                            onLostPointerCapture={() => setHmiMemoryBit(w.tag, false)}
                            onBlur={() => setHmiMemoryBit(w.tag, false)}
                          >
                            {bitOn ? 'PRESSED' : 'PUSH'}
                          </button>
                        )}

                        {w.kind === 'toggle' && (
                          <button
                            type="button"
                            disabled={!isLive}
                            className={`hmi-touch-btn is-${w.color ?? 'green'} ${bitOn ? 'is-on' : ''}`}
                            onClick={() => {
                              if (!isLive) return;
                              toggleHmiMemoryBit(w.tag);
                            }}
                          >
                            {bitOn ? 'ON' : 'OFF'}
                          </button>
                        )}
                      </>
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

                    <div className="hmi-tile-tag">
                      {w.tag} ({resolveAddr(w.tag)})
                    </div>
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

        {/* Cabinet Manual / Test Hardware Pushbuttons (actuates real schematic switches!) */}
        {manualSwitches.length > 0 && (
          <div className="hmi-hw-bar">
            <span className="hmi-hw-title">Cabinet Manual / Test (HW):</span>
            <div className="hmi-hw-list">
              {manualSwitches.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  disabled={!isLive}
                  className={`hmi-hw-btn ${sw.pressed ? 'is-on' : ''}`}
                  title={
                    sw.detent
                      ? `Toggle physical switch "${sw.label}" on schematic`
                      : `Press & hold physical pushbutton "${sw.label}" on schematic`
                  }
                  onClick={() => {
                    if (!isLive || !sw.detent) return;
                    onHwButton?.(sw.id, !sw.pressed, true);
                  }}
                  onPointerDown={(e) => {
                    if (!isLive || sw.detent) return;
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    onHwButton?.(sw.id, true, false);
                    const rel = () => {
                      onHwButton?.(sw.id, false, false);
                      window.removeEventListener('pointerup', rel);
                      window.removeEventListener('pointercancel', rel);
                    };
                    window.addEventListener('pointerup', rel);
                    window.addEventListener('pointercancel', rel);
                  }}
                  onPointerUp={() => {
                    if (!sw.detent) onHwButton?.(sw.id, false, false);
                  }}
                  onLostPointerCapture={() => {
                    if (!sw.detent) onHwButton?.(sw.id, false, false);
                  }}
                >
                  <span className={`plc-led ${sw.pressed ? 'is-on' : ''}`} />
                  {sw.label} {sw.detent ? (sw.pressed ? '(ON)' : '(OFF)') : '(PUSH)'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="hmi-fkeys">
        <button type="button" className="hmi-fkey" onClick={onOpenPlcIde}>
          F1 • {standalone ? 'Main Tab' : 'TIA IDE'}
        </button>
        <button
          type="button"
          className={`hmi-fkey ${isLive ? 'is-active' : ''}`}
          onClick={handleToggleRuntime}
        >
          F2 • {isLive ? 'Stop Runtime' : 'Start Runtime'}
        </button>
        <button
          type="button"
          className={`hmi-fkey ${editMode ? 'is-active' : ''}`}
          onClick={() => {
            if (!editMode) setHmiRuntime(false);
            setEditMode((m) => !m);
          }}
        >
          F3 • {editMode ? 'Done Edit' : 'Edit Screen'}
        </button>
        <button type="button" className="hmi-fkey" onClick={onClose}>
          F4 • Close HMI
        </button>
      </div>
    </div>
  );

  return panelContent;
};
