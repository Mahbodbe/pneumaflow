import React, { useEffect, useState } from 'react';
import { resolveCylinderLimits } from '../engine/solver';
import type {
  CircuitComponent,
  ComponentConfig,
  CylinderKind,
  CylinderLimitSwitch,
} from '../engine/types';
import { CylinderSvg } from './CylinderSvg';

interface CylinderConfiguratorModalProps {
  comp: CircuitComponent;
  onApply: (
    id: string,
    patch: { label: string; config: Partial<ComponentConfig> }
  ) => void;
  onClose: () => void;
}

export const CylinderConfiguratorModal: React.FC<CylinderConfiguratorModalProps> = ({
  comp,
  onApply,
  onClose,
}) => {
  const [label, setLabel] = useState(comp.label);
  const [strokeLabel, setStrokeLabel] = useState(comp.config.strokeLabel ?? 'A');
  const [cylinderKind, setCylinderKind] = useState<CylinderKind>(
    comp.config.cylinderKind ?? 'double-acting'
  );
  const [springReturn, setSpringReturn] = useState<boolean>(
    comp.config.springReturn !== false
  );
  const [throughRod, setThroughRod] = useState<boolean>(
    Boolean(comp.config.throughRod)
  );
  const [cushioning, setCushioning] = useState(Boolean(comp.config.cushioning));
  const [loadBar, setLoadBar] = useState(comp.config.loadBar ?? 0);
  const [initialPosition, setInitialPosition] = useState(
    Math.round((comp.config.initialPosition ?? 0) * 100)
  );
  const [switches, setSwitches] = useState<CylinderLimitSwitch[]>(() =>
    resolveCylinderLimits(comp)
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const previewConfig: ComponentConfig = {
    ...comp.config,
    cylinderKind,
    springReturn,
    throughRod,
    cushioning,
    loadBar,
    initialPosition: initialPosition / 100,
    strokeLabel,
    limitSwitches: switches,
  };

  const handleAddSwitch = () => {
    const prefix = (strokeLabel || 'a').toLowerCase();
    setSwitches((prev) => [
      ...prev,
      { label: `${prefix}${prev.length}`, pos: 50 },
    ]);
  };

  const handleRemoveSwitch = (idx: number) => {
    setSwitches((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateSwitch = (
    idx: number,
    patch: Partial<CylinderLimitSwitch>
  ) => {
    setSwitches((prev) =>
      prev.map((sw, i) => (i === idx ? { ...sw, ...patch } : sw))
    );
  };

  const handleSave = () => {
    const cleaned = switches
      .map((s) => ({
        label: s.label.trim(),
        pos: Math.max(0, Math.min(100, Number(s.pos) || 0)),
      }))
      .filter((s) => s.label.length > 0);

    const startSw = cleaned.find((s) => s.pos <= 5);
    const endSw = cleaned.find((s) => s.pos >= 95);

    onApply(comp.id, {
      label: label.trim() || comp.label,
      config: {
        cylinderKind,
        springReturn,
        throughRod,
        cushioning,
        loadBar,
        initialPosition: initialPosition / 100,
        strokeLabel: strokeLabel.trim() || 'A',
        limitSwitches: cleaned,
        limitStart: startSw?.label ?? '',
        limitEnd: endSw?.label ?? '',
      },
    });
    onClose();
  };

  return (
    <div
      className="vc-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="vc-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Configure Cylinder"
      >
        <div className="vc-header">
          <div className="vc-title">Configure Cylinder</div>
          <button
            type="button"
            className="vc-close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Live ISO 1219-1 Preview */}
        <div className="vc-preview-wrap">
          <svg viewBox="-85 -48 215 92" className="vc-preview-svg">
            <CylinderSvg config={previewConfig} label={label} />
          </svg>
        </div>

        {/* Quick Presets */}
        <div className="vc-presets">
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              setCylinderKind('double-acting');
              setCushioning(false);
              setLoadBar(0);
              setSwitches([
                { label: `${strokeLabel.toLowerCase()}0`, pos: 0 },
                { label: `${strokeLabel.toLowerCase()}1`, pos: 100 },
              ]);
            }}
          >
            Double-Acting Standard
          </button>
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              setCylinderKind('double-acting');
              setCushioning(true);
            }}
          >
            Double-Acting + Cushioning
          </button>
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              setCylinderKind('single-acting');
              setSpringReturn(true);
              setCushioning(false);
            }}
          >
            Single-Acting (Spring)
          </button>
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              setCylinderKind('single-acting');
              setSpringReturn(false);
              setLoadBar(1.5);
              setCushioning(false);
            }}
          >
            Single-Acting (Load Return)
          </button>
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              setCylinderKind('single-acting-ret');
              setSpringReturn(true);
              setInitialPosition(100);
            }}
          >
            Single-Acting (Retraction)
          </button>
          <button
            type="button"
            className="vc-chip"
            onClick={() => {
              const p = (strokeLabel || 'a').toLowerCase();
              setSwitches([
                { label: `${p}0`, pos: 0 },
                { label: `${p}1`, pos: 50 },
                { label: `${p}2`, pos: 100 },
              ]);
            }}
          >
            3-Point Distance Rule
          </button>
        </div>

        {/* Cylinder Type & Labels */}
        <div className="vc-body-row">
          <div className="vc-body-group">
            <span className="vc-field-label">Cylinder Type</span>
            <div className="vc-segmented">
              <button
                type="button"
                className={`vc-seg-btn ${cylinderKind === 'double-acting' ? 'is-active' : ''}`}
                onClick={() => setCylinderKind('double-acting')}
              >
                Double-Acting
              </button>
              <button
                type="button"
                className={`vc-seg-btn ${cylinderKind === 'single-acting' ? 'is-active' : ''}`}
                onClick={() => setCylinderKind('single-acting')}
              >
                Single (Ext)
              </button>
              <button
                type="button"
                className={`vc-seg-btn ${cylinderKind === 'single-acting-ret' ? 'is-active' : ''}`}
                onClick={() => setCylinderKind('single-acting-ret')}
              >
                Single (Ret)
              </button>
            </div>
          </div>

          <label className="field vc-label-field">
            <span>Label</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>

          <label className="field" style={{ width: 82 }}>
            <span>Stroke ID</span>
            <input
              type="text"
              value={strokeLabel}
              onChange={(e) => setStrokeLabel(e.target.value)}
            />
          </label>
        </div>

        <div className="vc-body-row">
          {cylinderKind !== 'double-acting' && (
            <label className="field-check">
              <input
                type="checkbox"
                checked={springReturn}
                onChange={(e) => setSpringReturn(e.target.checked)}
              />
              <span>Spring Return (uncheck for external load return)</span>
            </label>
          )}
          {cylinderKind === 'double-acting' && (
            <label className="field-check">
              <input
                type="checkbox"
                checked={throughRod}
                onChange={(e) => setThroughRod(e.target.checked)}
              />
              <span>Through-Rod (Double-Ended)</span>
            </label>
          )}
          <label className="field-check">
            <input
              type="checkbox"
              checked={cushioning}
              onChange={(e) => setCushioning(e.target.checked)}
            />
            <span>End-Position Cushioning</span>
          </label>
        </div>

        {/* Mechanical Parameters */}
        <div className="vc-sides-grid">
          <div className="vc-side-panel">
            <div className="vc-section-title">Parameters</div>

            <label className="field">
              <span>Initial Position: {initialPosition}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={initialPosition}
                onChange={(e) => setInitialPosition(Number(e.target.value))}
              />
            </label>

            <label className="field">
              <span>
                External Load: {loadBar > 0 ? `+${loadBar.toFixed(1)}` : loadBar.toFixed(1)} bar-eq
              </span>
              <input
                type="range"
                min={-3}
                max={3}
                step={0.5}
                value={loadBar}
                onChange={(e) => setLoadBar(Number(e.target.value))}
              />
            </label>
          </div>

          {/* FluidSIM-style Distance Rule (Actuating Labels) */}
          <div className="vc-side-panel">
            <div className="vc-section-row">
              <span className="vc-section-title">Distance Rule (Limits)</span>
              <button
                type="button"
                className="vc-chip"
                onClick={handleAddSwitch}
              >
                + Add
              </button>
            </div>

            <div className="vc-limit-list">
              {switches.map((sw, idx) => (
                <div key={idx} className="vc-limit-row">
                  <input
                    type="text"
                    value={sw.label}
                    placeholder="a0"
                    onChange={(e) =>
                      handleUpdateSwitch(idx, { label: e.target.value })
                    }
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={sw.pos}
                    onChange={(e) =>
                      handleUpdateSwitch(idx, { pos: Number(e.target.value) })
                    }
                  />
                  <span className="vc-pct">%</span>
                  <button
                    type="button"
                    className="vc-close"
                    onClick={() => handleRemoveSwitch(idx)}
                    aria-label="Remove limit switch"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {switches.length === 0 && (
                <div className="inspector-hint">No limit switches configured.</div>
              )}
            </div>
          </div>
        </div>

        <div className="vc-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-active" onClick={handleSave}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
