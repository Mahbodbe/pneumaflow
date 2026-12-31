import React, { useMemo, useState } from 'react';
import { COMPONENT_SPECS, isElectricComponent } from '../engine/components';
import { runCircuitErc } from '../engine/erc';
import { resolveCylinderLimits } from '../engine/solver';
import type { Circuit, CircuitComponent, SimState } from '../engine/types';
import { isDirectionalValve, resolveValveConfig } from '../engine/valveConfig';

interface DiagnosticsBomModalProps {
  circuit: Circuit;
  simState: SimState;
  onSelectComponent: (id: string) => void;
  onClose: () => void;
}

interface BomRow {
  key: string;
  name: string;
  spec: string;
  qty: number;
  labels: string[];
}

function describeCompSpec(comp: CircuitComponent): string {
  if (isDirectionalValve(comp.type)) {
    const rv = resolveValveConfig(comp);
    return rv.body === '5/3' ? `${rv.body} (${rv.centerType})` : `${rv.body}-Way`;
  }
  if (comp.type === 'cylinder-da') {
    const kind = comp.config.cylinderKind === 'single-acting' ? 'Single-Acting' : 'Double-Acting';
    const limits = resolveCylinderLimits(comp).map((l) => l.label).join('/');
    return limits ? `${kind} (${limits})` : kind;
  }
  if (comp.type === 'air-source') return `${comp.config.supplyBar ?? 6} bar`;
  if (comp.type === 'flow-control') {
    return `${Math.round((comp.config.opening ?? 0.25) * 100)}% (${comp.config.throttleDir ?? 'B-to-A'})`;
  }
  if (comp.type === 'time-delay') return `${(comp.config.delaySeconds ?? 2).toFixed(1)}s`;
  if (comp.type === 'sequence-valve') return `≥ ${(comp.config.thresholdBar ?? 4.5).toFixed(1)} bar`;
  if (comp.type === 'elec-timer') {
    return `${comp.config.timerMode ?? 'TON'} ${(comp.config.delaySeconds ?? 2).toFixed(1)}s`;
  }
  if (comp.type === 'elec-counter') return `Preset ${comp.config.counterPreset ?? 3}`;
  if (comp.type === 'elec-switch') {
    return `${comp.config.contactType ?? 'NO'}${comp.config.detent ? ' Detent' : ' Momentary'}`;
  }
  if (comp.type === 'elec-contact') return `${comp.config.contactType ?? 'NO'} (${comp.config.linkTag || '—'})`;
  if (comp.type === 'elec-lamp') return `${comp.config.lampColor ?? 'green'} 24V`;
  return 'Standard';
}

export const DiagnosticsBomModal: React.FC<DiagnosticsBomModalProps> = ({
  circuit,
  simState,
  onSelectComponent,
  onClose,
}) => {
  const [tab, setTab] = useState<'diag' | 'bom'>('diag');
  const [copiedMd, setCopiedMd] = useState(false);

  const ercIssues = useMemo(
    () => runCircuitErc(circuit, simState),
    [circuit, simState]
  );
  const errorCount = ercIssues.filter((i) => i.severity === 'error').length;
  const warnCount = ercIssues.filter((i) => i.severity === 'warning').length;

  const bomRows = useMemo<BomRow[]>(() => {
    const map = new Map<string, BomRow>();
    for (const comp of circuit.components) {
      if (comp.type === 'text-note') continue;
      const baseName = COMPONENT_SPECS[comp.type].name;
      const spec = describeCompSpec(comp);
      const key = `${comp.type}::${spec}`;
      const existing = map.get(key);
      if (existing) {
        existing.qty += 1;
        existing.labels.push(comp.label);
      } else {
        map.set(key, { key, name: baseName, spec, qty: 1, labels: [comp.label] });
      }
    }
    return Array.from(map.values());
  }, [circuit.components]);

  const stats = useMemo(() => {
    let pneu = 0;
    let elec = 0;
    for (const c of circuit.components) {
      if (c.type === 'text-note') continue;
      if (isElectricComponent(c.type)) elec++;
      else pneu++;
    }
    return { pneu, elec, conns: circuit.connections.length };
  }, [circuit]);

  const allLimitTags = useMemo(() => {
    const set = new Set<string>(Object.keys(simState.activeLimits));
    for (const c of circuit.components) {
      if (c.type === 'cylinder-da') {
        for (const sw of resolveCylinderLimits(c)) set.add(sw.label);
      }
    }
    return Array.from(set).sort();
  }, [circuit.components, simState.activeLimits]);

  const allRelayTags = useMemo(() => {
    const set = new Set<string>(Object.keys(simState.activeRelays ?? {}));
    for (const c of circuit.components) {
      if (c.type === 'elec-relay' || c.type === 'elec-timer' || c.type === 'elec-counter') {
        const tag = c.config.coilTag?.trim();
        if (tag) set.add(tag);
      }
    }
    return Array.from(set).sort();
  }, [circuit.components, simState.activeRelays]);

  const allSolenoidTags = useMemo(() => {
    const set = new Set<string>(Object.keys(simState.activeSolenoids ?? {}));
    for (const c of circuit.components) {
      if (c.type === 'elec-solenoid') {
        const tag = c.config.coilTag?.trim();
        if (tag) set.add(tag);
      }
    }
    return Array.from(set).sort();
  }, [circuit.components, simState.activeSolenoids]);

  const handleCopyMarkdown = async () => {
    const header = `| # | Component | Specification | Qty | Labels |\n|---|---|---|---|---|`;
    const body = bomRows
      .map(
        (r, i) =>
          `| ${i + 1} | ${r.name} | ${r.spec} | ${r.qty} | ${r.labels.join(', ')} |`
      )
      .join('\n');
    const md = `### Bill of Materials — ${circuit.name}\n\n${header}\n${body}\n`;
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      window.prompt('Copy BOM Markdown:', md);
    }
  };

  const handleDownloadCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      ['#', 'Component', 'Specification', 'Qty', 'Labels'].map(esc).join(','),
      ...bomRows.map((r, i) =>
        [i + 1, r.name, r.spec, r.qty, r.labels.join('; ')].map(esc).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.id || 'pneumaflow'}-bom.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="vc-backdrop" onClick={onClose}>
      <div
        className="vc-modal diag-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Diagnostics and Bill of Materials"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vc-header">
          <div className="vc-title">Diagnostics &amp; Bill of Materials</div>
          <button type="button" className="vc-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="vc-segmented">
          <button
            type="button"
            className={`vc-seg-btn ${tab === 'diag' ? 'is-active' : ''}`}
            onClick={() => setTab('diag')}
          >
            ERC &amp; Diagnostics {ercIssues.length > 0 ? `(${ercIssues.length})` : '✓'}
          </button>
          <button
            type="button"
            className={`vc-seg-btn ${tab === 'bom' ? 'is-active' : ''}`}
            onClick={() => setTab('bom')}
          >
            BOM Table ({bomRows.reduce((s, r) => s + r.qty, 0)} parts)
          </button>
        </div>

        {tab === 'diag' && (
          <div className="diag-content">
            <div className="diag-stats">
              <span>Pneumatic: <strong>{stats.pneu}</strong></span>
              <span>Electrical: <strong>{stats.elec}</strong></span>
              <span>Connections: <strong>{stats.conns}</strong></span>
              <span>Errors: <strong style={{ color: errorCount > 0 ? 'var(--danger)' : undefined }}>{errorCount}</strong></span>
              <span>Warnings: <strong>{warnCount}</strong></span>
            </div>

            <div className="vc-side-panel">
              <div className="vc-section-title">
                Circuit Rule Check (ERC)
              </div>
              {ercIssues.length === 0 ? (
                <div className="diag-ok">
                  ✓ All electrical &amp; pneumatic rule checks passed — no conflicts, shorts, or unlinked tags.
                </div>
              ) : (
                <div className="erc-issue-list">
                  {ercIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`erc-issue-card is-${issue.severity}`}
                    >
                      <div className="erc-issue-head">
                        <span className={`erc-badge is-${issue.severity}`}>
                          {issue.severity === 'error' ? 'ERROR' : 'WARN'}
                        </span>
                        <strong>{issue.title}</strong>
                        {issue.compId && (
                          <button
                            type="button"
                            className="btn erc-locate-btn"
                            onClick={() => {
                              onSelectComponent(issue.compId!);
                              onClose();
                            }}
                          >
                            Locate
                          </button>
                        )}
                      </div>
                      <div className="erc-issue-detail">{issue.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="vc-side-panel">
              <div className="vc-section-title">Limit Switches</div>
              <div className="tag-badge-list">
                {allLimitTags.length === 0 ? (
                  <span className="inspector-hint">None defined</span>
                ) : (
                  allLimitTags.map((tag) => (
                    <span
                      key={tag}
                      className={`tag-badge ${simState.activeLimits[tag] ? 'is-on-pneu' : ''}`}
                    >
                      {tag}
                    </span>
                  ))
                )}
              </div>

              <div className="vc-section-title">Relays / Timers / Counters</div>
              <div className="tag-badge-list">
                {allRelayTags.length === 0 ? (
                  <span className="inspector-hint">None defined</span>
                ) : (
                  allRelayTags.map((tag) => (
                    <span
                      key={tag}
                      className={`tag-badge ${simState.activeRelays?.[tag] ? 'is-on-elec' : ''}`}
                    >
                      {tag}
                    </span>
                  ))
                )}
              </div>

              <div className="vc-section-title">Valve Solenoids</div>
              <div className="tag-badge-list">
                {allSolenoidTags.length === 0 ? (
                  <span className="inspector-hint">None defined</span>
                ) : (
                  allSolenoidTags.map((tag) => (
                    <span
                      key={tag}
                      className={`tag-badge ${simState.activeSolenoids?.[tag] ? 'is-on-elec' : ''}`}
                    >
                      {tag}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'bom' && (
          <div className="diag-content">
            <div className="bom-table-wrap">
              <table className="bom-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Component</th>
                    <th>Spec</th>
                    <th>Qty</th>
                    <th>Labels</th>
                  </tr>
                </thead>
                <tbody>
                  {bomRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="inspector-hint">
                        No components on canvas.
                      </td>
                    </tr>
                  ) : (
                    bomRows.map((row, idx) => (
                      <tr key={row.key}>
                        <td>{idx + 1}</td>
                        <td>{row.name}</td>
                        <td>{row.spec}</td>
                        <td><strong>{row.qty}</strong></td>
                        <td>{row.labels.join(', ')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="vc-footer">
              <button type="button" className="btn" onClick={() => void handleCopyMarkdown()}>
                {copiedMd ? 'Copied Markdown!' : 'Copy Markdown'}
              </button>
              <button type="button" className="btn btn-active" onClick={handleDownloadCsv}>
                Export CSV
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
