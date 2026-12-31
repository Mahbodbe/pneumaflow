import React, { useMemo, useState } from 'react';
import {
  createDefaultPlcProgram,
  exportPlcTagsCsv,
  getPlcModelSpec,
  ladderToScl,
  PLC_ANALOG_ADDRS,
  PLC_INPUT_ADDRS,
  PLC_MEMORY_ADDRS,
  PLC_MODELS,
  PLC_OUTPUT_ADDRS,
} from '../engine/plcEngine';
import type {
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
  PlcCoilKind,
  PlcContactKind,
  PlcLadderNetwork,
  PlcLanguage,
  PlcModelId,
  PlcProgram,
} from '../engine/types';

interface PlcIdeModalProps {
  comp: CircuitComponent;
  runtime?: ComponentRuntimeState;
  running: boolean;
  onUpdateConfig: (id: string, patch: { config: Partial<ComponentConfig> }) => void;
  onOpenHmi?: () => void;
  onClose: () => void;
}

const ALL_ADDRS = [
  ...PLC_INPUT_ADDRS,
  ...PLC_OUTPUT_ADDRS,
  ...PLC_MEMORY_ADDRS,
  ...PLC_ANALOG_ADDRS,
];

export const PlcIdeModal: React.FC<PlcIdeModalProps> = ({
  comp,
  runtime,
  running,
  onUpdateConfig,
  onOpenHmi,
  onClose,
}) => {
  const program: PlcProgram = useMemo(
    () => comp.config.plcProgram ?? createDefaultPlcProgram(),
    [comp.config.plcProgram]
  );

  const [tab, setTab] = useState<'lad' | 'scl' | 'tags' | 'force'>(
    program.language === 'SCL' ? 'scl' : 'lad'
  );
  const [copiedScl, setCopiedScl] = useState(false);

  const plcRt = runtime?.plcRuntime;
  const modelSpec = getPlcModelSpec(program.model);
  const forcedBits = program.forcedBits ?? {};
  const forceCount = Object.keys(forcedBits).length;

  const setForceBit = (addr: string, val: boolean | undefined) => {
    updateProgram((p) => {
      const next = { ...(p.forcedBits ?? {}) };
      if (val === undefined) delete next[addr];
      else next[addr] = val;
      return { ...p, forcedBits: Object.keys(next).length > 0 ? next : undefined };
    });
  };

  const updateProgram = (updater: (p: PlcProgram) => PlcProgram) => {
    const next = updater(structuredClone(program));
    onUpdateConfig(comp.id, { config: { plcProgram: next } });
  };

  const setLanguage = (lang: PlcLanguage) => {
    updateProgram((p) => ({ ...p, language: lang }));
    setTab(lang === 'SCL' ? 'scl' : 'lad');
  };

  const handleExportScl = async () => {
    const text =
      program.language === 'SCL' ? program.sclCode : ladderToScl(program);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScl(true);
      setTimeout(() => setCopiedScl(false), 1800);
    } catch {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${comp.label.replace(/\s+/g, '_')}_OB1.scl`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadTagsCsv = () => {
    const csv = exportPlcTagsCsv(program);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${comp.label.replace(/\s+/g, '_')}_PLCTags.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tagSuggestions = useMemo(() => {
    const names = program.tags.map((t) => t.name).filter(Boolean);
    return [...names, ...PLC_INPUT_ADDRS, ...PLC_OUTPUT_ADDRS, ...PLC_MEMORY_ADDRS];
  }, [program.tags]);

  const evalContactLive = (operand: string): boolean => {
    if (!plcRt) return false;
    const clean = operand.trim();
    const mapped =
      program.tags.find((t) => t.name.toLowerCase() === clean.toLowerCase())
        ?.address ?? clean;
    if (mapped.startsWith('%I')) return Boolean(plcRt.inputs[mapped]);
    if (mapped.startsWith('%Q')) return Boolean(plcRt.outputs[mapped]);
    if (mapped.startsWith('%M')) return Boolean(plcRt.memory[mapped]);
    const base = clean.replace(/\.Q$/i, '');
    if (plcRt.timers[base]) return plcRt.timers[base].q;
    if (plcRt.counters[base]) return plcRt.counters[base].q;
    return Boolean(plcRt.memory[clean]);
  };

  const addNetwork = () => {
    updateProgram((p) => {
      const n = p.networks.length + 1;
      const newNet: PlcLadderNetwork = {
        id: `nw-${Date.now().toString(36)}`,
        title: `Network ${n}`,
        branches: [
          [{ id: `el-${Date.now().toString(36)}`, kind: 'NO', operand: 'Start' }],
        ],
        coilKind: 'OUT',
        coilOperand: '%Q0.0',
      };
      return { ...p, networks: [...p.networks, newNet] };
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card plc-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="TIA Portal PLC IDE"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header plc-header">
          <div className="plc-title-row">
            <span className="plc-brand-badge">TIA</span>
            <div>
              <h3>{comp.label} — Main [OB1]</h3>
              <p className="modal-sub">
                <select
                  aria-label="PLC CPU Model"
                  className="plc-model-select"
                  disabled={running}
                  value={modelSpec.id}
                  onChange={(e) =>
                    updateProgram((p) => ({ ...p, model: e.target.value as PlcModelId }))
                  }
                >
                  {Object.values(PLC_MODELS).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>{' '}
                •{' '}
                <span className={`plc-online-pill ${running ? 'is-online' : ''}`}>
                  {running ? '● ONLINE • RUN' : '○ OFFLINE'}
                </span>
              </p>
            </div>
          </div>
          <div className="plc-header-actions">
            {onOpenHmi && (
              <button type="button" className="btn btn-plc" onClick={onOpenHmi}>
                KTP700 HMI
              </button>
            )}
            <div className="plc-lang-switch" title="Active PLC execution language">
              <button
                type="button"
                className={`btn ${program.language === 'LAD' ? 'btn-active' : ''}`}
                onClick={() => setLanguage('LAD')}
              >
                Run LAD
              </button>
              <button
                type="button"
                className={`btn ${program.language === 'SCL' ? 'btn-active' : ''}`}
                onClick={() => setLanguage('SCL')}
              >
                Run SCL
              </button>
            </div>
            <button type="button" className="btn" onClick={handleExportScl}>
              {copiedScl ? 'SCL Copied!' : 'Copy SCL'}
            </button>
            <button type="button" className="btn" onClick={handleDownloadTagsCsv}>
              Tags CSV
            </button>
            <button type="button" className="btn" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="plc-tabs">
          <button
            type="button"
            className={`plc-tab ${tab === 'lad' ? 'is-active' : ''}`}
            onClick={() => setTab('lad')}
          >
            Main [OB1] — LAD ({program.networks.length} NW)
            {program.language === 'LAD' && <span className="plc-active-dot" />}
          </button>
          <button
            type="button"
            className={`plc-tab ${tab === 'scl' ? 'is-active' : ''}`}
            onClick={() => setTab('scl')}
          >
            Main [OB1] — SCL
            {program.language === 'SCL' && <span className="plc-active-dot" />}
          </button>
          <button
            type="button"
            className={`plc-tab ${tab === 'tags' ? 'is-active' : ''}`}
            onClick={() => setTab('tags')}
          >
            PLC Tags ({program.tags.length})
          </button>
          <button
            type="button"
            className={`plc-tab ${tab === 'force' ? 'is-active' : ''}`}
            onClick={() => setTab('force')}
          >
            Watch &amp; Force Table {forceCount > 0 ? `(${forceCount}F)` : ''}
          </button>
        </div>

        <div className="modal-body plc-body">
          <datalist id="plc-tag-options">
            {tagSuggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>

          {tab === 'lad' && (
            <div className="plc-lad-workspace">
              {program.language !== 'LAD' && (
                <div className="plc-info-banner">
                  CPU is currently executing <strong>SCL</strong>. Click <strong>Run LAD</strong> above to execute these Ladder networks.
                </div>
              )}

              {program.networks.map((net, netIdx) => {
                const netPwr =
                  running && program.language === 'LAD'
                    ? plcRt?.networkPower[net.id]
                    : undefined;
                const coilLit = Boolean(netPwr?.out);
                const tState =
                  (net.coilKind === 'TON' || net.coilKind === 'TOF') && plcRt
                    ? plcRt.timers[net.coilOperand]
                    : undefined;
                const cState =
                  net.coilKind === 'CTU' && plcRt
                    ? plcRt.counters[net.coilOperand]
                    : undefined;

                return (
                  <div key={net.id} className="plc-network">
                    <div className="plc-network-head">
                      <span className="plc-nw-num">Network {netIdx + 1}:</span>
                      <input
                        type="text"
                        className="plc-nw-title-input"
                        value={net.title}
                        onChange={(e) =>
                          updateProgram((p) => {
                            p.networks[netIdx].title = e.target.value;
                            return p;
                          })
                        }
                      />
                      <button
                        type="button"
                        className="btn plc-mini-btn"
                        onClick={() =>
                          updateProgram((p) => {
                            p.networks[netIdx].branches.push([
                              {
                                id: `el-${Date.now().toString(36)}`,
                                kind: 'NO',
                                operand: 'Start',
                              },
                            ]);
                            return p;
                          })
                        }
                        title="Add parallel OR branch"
                      >
                        + OR Branch
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger plc-mini-btn"
                        onClick={() =>
                          updateProgram((p) => ({
                            ...p,
                            networks: p.networks.filter((_, i) => i !== netIdx),
                          }))
                        }
                        title="Delete network"
                      >
                        Delete NW
                      </button>
                    </div>

                    {/* Visual Ladder Rung with TIA Green Online Power Flow */}
                    <div className={`plc-rung ${running ? 'is-monitoring' : ''}`}>
                      <div className={`plc-rail ${running ? 'is-hot' : ''}`} />
                      <div className="plc-branches">
                        {net.branches.map((branch, bIdx) => {
                          const bHot = Boolean(netPwr?.branchPower[bIdx]);
                          return (
                            <div
                              key={bIdx}
                              className={`plc-branch ${bHot ? 'is-hot' : ''}`}
                            >
                              {branch.map((el, eIdx) => {
                                const rawVal = evalContactLive(el.operand);
                                const closed =
                                  el.kind === 'NC' ? !rawVal : rawVal;
                                return (
                                  <div
                                    key={el.id}
                                    className={`plc-contact ${
                                      running && closed ? 'is-hot' : ''
                                    }`}
                                  >
                                    <div className="plc-contact-op">
                                      <input
                                        list="plc-tag-options"
                                        value={el.operand}
                                        onChange={(e) =>
                                          updateProgram((p) => {
                                            p.networks[netIdx].branches[bIdx][
                                              eIdx
                                            ].operand = e.target.value;
                                            return p;
                                          })
                                        }
                                      />
                                    </div>
                                    <div className="plc-contact-sym">
                                      <select
                                        value={el.kind}
                                        onChange={(e) =>
                                          updateProgram((p) => {
                                            p.networks[netIdx].branches[bIdx][
                                              eIdx
                                            ].kind = e.target.value as PlcContactKind;
                                            return p;
                                          })
                                        }
                                      >
                                        <option value="NO">─┤ ├─</option>
                                        <option value="NC">─┤/├─</option>
                                        <option value="P_TRIG">─┤P├─</option>
                                        <option value="CMP_GT">[ &gt; ]</option>
                                        <option value="CMP_GE">[ &gt;= ]</option>
                                        <option value="CMP_LT">[ &lt; ]</option>
                                        <option value="CMP_LE">[ &lt;= ]</option>
                                      </select>
                                      {el.kind.startsWith('CMP_') && (
                                        <input
                                          type="number"
                                          className="plc-cmp-val"
                                          value={el.compareValue ?? 13824}
                                          onChange={(e) =>
                                            updateProgram((p) => {
                                              p.networks[netIdx].branches[bIdx][
                                                eIdx
                                              ].compareValue = Number(e.target.value);
                                              return p;
                                            })
                                          }
                                          title="Comparison threshold (0–27648 for %IW)"
                                        />
                                      )}
                                      <button
                                        type="button"
                                        className="plc-x-btn"
                                        title="Remove contact"
                                        onClick={() =>
                                          updateProgram((p) => {
                                            const br =
                                              p.networks[netIdx].branches[bIdx];
                                            br.splice(eIdx, 1);
                                            if (
                                              br.length === 0 &&
                                              p.networks[netIdx].branches.length > 1
                                            ) {
                                              p.networks[netIdx].branches.splice(
                                                bIdx,
                                                1
                                              );
                                            }
                                            return p;
                                          })
                                        }
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                              <button
                                type="button"
                                className="plc-add-contact-btn"
                                title="Add series AND contact"
                                onClick={() =>
                                  updateProgram((p) => {
                                    p.networks[netIdx].branches[bIdx].push({
                                      id: `el-${Date.now().toString(36)}`,
                                      kind: 'NO',
                                      operand: 'a0',
                                    });
                                    return p;
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <div className={`plc-rung-wire ${coilLit ? 'is-hot' : ''}`} />

                      {/* Coil / Timer / Counter Box */}
                      <div className={`plc-coil ${coilLit ? 'is-hot' : ''}`}>
                        <input
                          list="plc-tag-options"
                          className="plc-coil-op"
                          value={net.coilOperand}
                          onChange={(e) =>
                            updateProgram((p) => {
                              p.networks[netIdx].coilOperand = e.target.value;
                              return p;
                            })
                          }
                        />
                        <select
                          className="plc-coil-kind"
                          value={net.coilKind}
                          onChange={(e) =>
                            updateProgram((p) => {
                              p.networks[netIdx].coilKind = e.target
                                .value as PlcCoilKind;
                              if (
                                (e.target.value === 'TON' ||
                                  e.target.value === 'TOF') &&
                                !p.networks[netIdx].preset
                              ) {
                                p.networks[netIdx].preset = 1.0;
                              }
                              if (
                                e.target.value === 'CTU' &&
                                !p.networks[netIdx].preset
                              ) {
                                p.networks[netIdx].preset = 3;
                              }
                              return p;
                            })
                          }
                        >
                          <option value="OUT">─( )─ OUT</option>
                          <option value="SET">─(S)─ SET</option>
                          <option value="RESET">─(R)─ RST</option>
                          <option value="TON">[TON] Timer</option>
                          <option value="TOF">[TOF] Timer</option>
                          <option value="CTU">[CTU] Counter</option>
                        </select>
                        {(net.coilKind === 'TON' || net.coilKind === 'TOF') && (
                          <div className="plc-fb-meta">
                            <label>
                              PT(s):
                              <input
                                type="number"
                                min={0.1}
                                max={30}
                                step={0.1}
                                value={net.preset ?? 1.0}
                                onChange={(e) =>
                                  updateProgram((p) => {
                                    p.networks[netIdx].preset = Number(
                                      e.target.value
                                    );
                                    return p;
                                  })
                                }
                              />
                            </label>
                            {tState && (
                              <span className="plc-live-val">
                                ET: {tState.et.toFixed(1)}s {tState.q ? '• Q=1' : ''}
                              </span>
                            )}
                          </div>
                        )}
                        {net.coilKind === 'CTU' && (
                          <div className="plc-fb-meta">
                            <label>
                              PV:
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={net.preset ?? 3}
                                onChange={(e) =>
                                  updateProgram((p) => {
                                    p.networks[netIdx].preset = Number(
                                      e.target.value
                                    );
                                    return p;
                                  })
                                }
                              />
                            </label>
                            <input
                              list="plc-tag-options"
                              placeholder="Reset tag"
                              value={net.resetOperand ?? ''}
                              onChange={(e) =>
                                updateProgram((p) => {
                                  p.networks[netIdx].resetOperand =
                                    e.target.value;
                                  return p;
                                })
                              }
                            />
                            {cState && (
                              <span className="plc-live-val">
                                CV: {cState.cv}/{cState.pv} {cState.q ? '• Q=1' : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              <button type="button" className="btn btn-active" onClick={addNetwork}>
                + Add Network
              </button>
            </div>
          )}

          {tab === 'scl' && (
            <div className="plc-scl-layout">
              <div className="plc-scl-editor-col">
                <div className="plc-scl-toolbar">
                  <span>Structured Control Language (IEC 61131-3 / TIA Portal)</span>
                  <button
                    type="button"
                    className="btn plc-mini-btn"
                    onClick={() =>
                      updateProgram((p) => ({
                        ...p,
                        sclCode: ladderToScl(p),
                      }))
                    }
                  >
                    Generate from LAD
                  </button>
                </div>
                {plcRt?.sclError && program.language === 'SCL' && (
                  <div className="plc-scl-error">
                    SCL Error: {plcRt.sclError}
                  </div>
                )}
                <textarea
                  className="plc-scl-textarea"
                  spellCheck={false}
                  value={program.sclCode}
                  onChange={(e) =>
                    updateProgram((p) => ({ ...p, sclCode: e.target.value }))
                  }
                />
                <div className="inspector-hint">
                  Supports: <code>"Tag" := expr;</code>, <code>IF ... THEN ... ELSIF ... ELSE ... END_IF;</code>,{' '}
                  <code>NORM_X(0.0, %IW64, 27648.0)</code>, <code>SCALE_X(0.0, norm, 10.0)</code>,{' '}
                  <code>&gt;, &gt;=, &lt;, &lt;=</code>, <code>TON(...)</code>, <code>CTU(...)</code>.
                </div>
              </div>

              <div className="plc-watch-col">
                <div className="vc-section-title">Live I/O &amp; Memory Watch</div>
                <div className="plc-watch-grid">
                  {PLC_INPUT_ADDRS.map((addr) => {
                    const on = Boolean(plcRt?.inputs[addr]);
                    const tag = program.tags.find((t) => t.address === addr);
                    return (
                      <div key={addr} className="plc-watch-row">
                        <span className={`plc-led ${on ? 'is-on' : ''}`} />
                        <code>{addr}</code>
                        <span className="plc-watch-name">{tag?.name ?? '—'}</span>
                      </div>
                    );
                  })}
                  {PLC_OUTPUT_ADDRS.map((addr) => {
                    const on = Boolean(plcRt?.outputs[addr]);
                    const tag = program.tags.find((t) => t.address === addr);
                    return (
                      <div key={addr} className="plc-watch-row">
                        <span className={`plc-led ${on ? 'is-on' : ''}`} />
                        <code>{addr}</code>
                        <span className="plc-watch-name">{tag?.name ?? '—'}</span>
                      </div>
                    );
                  })}
                  {PLC_MEMORY_ADDRS.slice(0, 8).map((addr) => {
                    const on = Boolean(plcRt?.memory[addr]);
                    const tag = program.tags.find((t) => t.address === addr);
                    return (
                      <div key={addr} className="plc-watch-row">
                        <span className={`plc-led ${on ? 'is-on' : ''}`} />
                        <code>{addr}</code>
                        <span className="plc-watch-name">{tag?.name ?? '—'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'tags' && (
            <div className="plc-tags-wrap">
              <table className="bom-table">
                <thead>
                  <tr>
                    <th>Live</th>
                    <th>Tag Name</th>
                    <th>Address</th>
                    <th>Comment</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {program.tags.map((tag, idx) => {
                    const on = evalContactLive(tag.address);
                    return (
                      <tr key={idx}>
                        <td>
                          <span className={`plc-led ${on ? 'is-on' : ''}`} />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="plc-table-input"
                            value={tag.name}
                            onChange={(e) =>
                              updateProgram((p) => {
                                p.tags[idx].name = e.target.value;
                                return p;
                              })
                            }
                          />
                        </td>
                        <td>
                          <select
                            className="plc-table-input"
                            value={tag.address}
                            onChange={(e) =>
                              updateProgram((p) => {
                                p.tags[idx].address = e.target.value;
                                return p;
                              })
                            }
                          >
                            {ALL_ADDRS.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="plc-table-input"
                            value={tag.comment ?? ''}
                            onChange={(e) =>
                              updateProgram((p) => {
                                p.tags[idx].comment = e.target.value;
                                return p;
                              })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger plc-mini-btn"
                            onClick={() =>
                              updateProgram((p) => ({
                                ...p,
                                tags: p.tags.filter((_, i) => i !== idx),
                              }))
                            }
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  updateProgram((p) => ({
                    ...p,
                    tags: [
                      ...p.tags,
                      {
                        name: `Tag_${p.tags.length + 1}`,
                        address: '%M0.0',
                        comment: '',
                      },
                    ],
                  }))
                }
              >
                + Add PLC Tag
              </button>
            </div>
          )}

          {tab === 'force' && (
            <div className="plc-tags-wrap">
              <div className="plc-scl-toolbar">
                <span>PLCSIM Watch &amp; Force Table — Override %I / %Q / %M live during simulation</span>
                {forceCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger plc-mini-btn"
                    onClick={() => updateProgram((p) => ({ ...p, forcedBits: undefined }))}
                  >
                    Unforce All ({forceCount})
                  </button>
                )}
              </div>

              {modelSpec.analogs.length > 0 && (
                <div className="plc-analog-bar">
                  {modelSpec.analogs.map((iw) => {
                    const raw = plcRt?.analogInputs?.[iw] ?? 0;
                    const volts = (raw / 27648) * 10;
                    const pct = (raw / 27648) * 100;
                    return (
                      <div key={iw} className="plc-analog-card">
                        <strong>{iw}</strong>
                        <span>Raw: <code>{raw}</code> / 27648</span>
                        <span><code>{volts.toFixed(2)} V</code> ({pct.toFixed(0)}%)</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <table className="bom-table">
                <thead>
                  <tr>
                    <th>Address</th>
                    <th>Tag</th>
                    <th>Live</th>
                    <th>Force Status</th>
                    <th>Force Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {[...modelSpec.inputs, ...modelSpec.outputs, ...PLC_MEMORY_ADDRS.slice(0, 8)].map(
                    (addr) => {
                      const tag = program.tags.find((t) => t.address === addr);
                      const live = evalContactLive(addr);
                      const fVal = forcedBits[addr];
                      return (
                        <tr key={addr}>
                          <td><code>{addr}</code></td>
                          <td>{tag?.name ?? '—'}</td>
                          <td>
                            <span className={`plc-led ${live ? 'is-on' : ''}`} />{' '}
                            {live ? '1 (TRUE)' : '0 (FALSE)'}
                          </td>
                          <td>
                            {fVal === undefined ? (
                              <span className="inspector-hint">Normal</span>
                            ) : (
                              <strong style={{ color: '#d97706' }}>
                                FORCED {fVal ? '1' : '0'}
                              </strong>
                            )}
                          </td>
                          <td className="plc-force-btns">
                            <button
                              type="button"
                              className={`btn plc-mini-btn ${fVal === true ? 'btn-active' : ''}`}
                              onClick={() => setForceBit(addr, true)}
                            >
                              F:1
                            </button>
                            <button
                              type="button"
                              className={`btn plc-mini-btn ${fVal === false ? 'btn-active' : ''}`}
                              onClick={() => setForceBit(addr, false)}
                            >
                              F:0
                            </button>
                            {fVal !== undefined && (
                              <button
                                type="button"
                                className="btn plc-mini-btn"
                                onClick={() => setForceBit(addr, undefined)}
                              >
                                ×
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
