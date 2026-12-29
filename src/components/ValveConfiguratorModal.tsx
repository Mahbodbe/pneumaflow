import React, { useEffect, useState } from 'react';
import type {
  CircuitComponent,
  ComponentConfig,
  ManualActuationKind,
  MechanicalActuationKind,
  PneumaticElectricKind,
  PortTerminator,
  Valve53Center,
  ValveBodyKind,
  ValveSideConfig,
} from '../engine/types';
import {
  applyValveConfigPatch,
  getDefaultPortTerminators,
  resolveValveConfig,
  type ResolvedValveConfig,
} from '../engine/valveConfig';
import { DirectionalValveSvg } from './DirectionalValveSvg';

interface ValveConfiguratorModalProps {
  comp: CircuitComponent;
  onApply: (
    id: string,
    patch: { label: string; config: Partial<ComponentConfig> }
  ) => void;
  onClose: () => void;
}

const BODY_TYPES: ValveBodyKind[] = ['2/2', '3/2', '4/2', '5/2', '5/3'];

const EMPTY_SIDE: ValveSideConfig = {
  manual: 'none',
  mechanical: 'none',
  pneumaticElectric: 'none',
  springReturn: false,
  rollerTarget: '',
  solenoidLabel: '',
};

interface QuickPreset {
  name: string;
  body: ValveBodyKind;
  centerType?: Valve53Center;
  normallyOpen?: boolean;
  left: Partial<ValveSideConfig>;
  right: Partial<ValveSideConfig>;
}

const QUICK_PRESETS: QuickPreset[] = [
  {
    name: '3/2 Pushbutton',
    body: '3/2',
    left: { manual: 'pushbutton' },
    right: { springReturn: true },
  },
  {
    name: '3/2 Roller',
    body: '3/2',
    left: { mechanical: 'roller', rollerTarget: 'a1' },
    right: { springReturn: true },
  },
  {
    name: '5/2 Double Pilot',
    body: '5/2',
    left: { pneumaticElectric: 'pilot' },
    right: { pneumaticElectric: 'pilot' },
  },
  {
    name: '5/2 Solenoid + Spring',
    body: '5/2',
    left: { pneumaticElectric: 'solenoid', solenoidLabel: 'Y1', manual: 'pushbutton' },
    right: { springReturn: true },
  },
  {
    name: '5/3 Closed Center',
    body: '5/3',
    centerType: 'closed',
    left: { pneumaticElectric: 'pilot', springReturn: true },
    right: { pneumaticElectric: 'pilot', springReturn: true },
  },
  {
    name: '5/3 Exhaust Center',
    body: '5/3',
    centerType: 'exhaust',
    left: { manual: 'lever', springReturn: true },
    right: { manual: 'lever', springReturn: true },
  },
];

export const ValveConfiguratorModal: React.FC<ValveConfiguratorModalProps> = ({
  comp,
  onApply,
  onClose,
}) => {
  const initial = resolveValveConfig(comp);

  const [label, setLabel] = useState(comp.label);
  const [body, setBody] = useState<ValveBodyKind>(initial.body);
  const [centerType, setCenterType] = useState<Valve53Center>(initial.centerType);
  const [normallyOpen, setNormallyOpen] = useState<boolean>(initial.normallyOpen);
  const [left, setLeft] = useState<ValveSideConfig>({ ...initial.left });
  const [right, setRight] = useState<ValveSideConfig>({ ...initial.right });
  const [portTerminators, setPortTerminators] = useState<Record<string, PortTerminator>>({
    ...initial.portTerminators,
  });

  const handleBodyChange = (nextBody: ValveBodyKind) => {
    setBody(nextBody);
    setPortTerminators(getDefaultPortTerminators(nextBody));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const leftPilotPortId: '12' | '14' =
    comp.type === 'valve-32' && (body === '2/2' || body === '3/2') ? '12' : '14';
  const rightPilotPortId: '10' | '12' = leftPilotPortId === '12' ? '10' : '12';

  const previewRv: ResolvedValveConfig = {
    body,
    centerType,
    normallyOpen,
    left,
    right,
    leftPilotPortId,
    rightPilotPortId,
    portTerminators,
  };

  const applyPreset = (p: QuickPreset) => {
    setBody(p.body);
    setCenterType(p.centerType ?? 'closed');
    setNormallyOpen(Boolean(p.normallyOpen));
    setLeft({ ...EMPTY_SIDE, ...p.left });
    setRight({ ...EMPTY_SIDE, ...p.right });
    setPortTerminators(getDefaultPortTerminators(p.body));
  };

  const handleSave = () => {
    const configPatch = applyValveConfigPatch(comp, {
      body,
      centerType,
      normallyOpen,
      left,
      right,
      portTerminators,
    });
    onApply(comp.id, { label: label.trim() || comp.label, config: configPatch });
    onClose();
  };

  const bodyPortIds =
    body === '2/2'
      ? ['1', '2']
      : body === '3/2'
        ? ['1', '2', '3']
        : body === '4/2'
          ? ['1', '2', '3', '4']
          : ['1', '2', '3', '4', '5'];

  const renderSidePanel = (
    title: string,
    side: ValveSideConfig,
    setSide: React.Dispatch<React.SetStateAction<ValveSideConfig>>
  ) => (
    <div className="vc-side-panel">
      <div className="vc-section-title">{title}</div>

      <label className="field">
        <span>Manual</span>
        <select
          value={side.manual}
          onChange={(e) =>
            setSide((s) => ({
              ...s,
              manual: e.target.value as ManualActuationKind,
            }))
          }
        >
          <option value="none">None</option>
          <option value="pushbutton">Pushbutton (Momentary)</option>
          <option value="detent-button">Pushbutton (Detent / Latch)</option>
          <option value="lever">Lever (Detent)</option>
          <option value="pedal">Foot Pedal</option>
        </select>
      </label>

      <label className="field">
        <span>Mechanical</span>
        <select
          value={side.mechanical}
          onChange={(e) =>
            setSide((s) => ({
              ...s,
              mechanical: e.target.value as MechanicalActuationKind,
            }))
          }
        >
          <option value="none">None</option>
          <option value="roller">Roller Limit Switch</option>
          <option value="idle-roller">Idle-Return Roller</option>
          <option value="plunger">Plunger</option>
        </select>
      </label>

      {side.mechanical !== 'none' && (
        <label className="field">
          <span>Limit Switch Tag (e.g. a0, a1)</span>
          <input
            type="text"
            value={side.rollerTarget ?? ''}
            placeholder="a1"
            onChange={(e) =>
              setSide((s) => ({ ...s, rollerTarget: e.target.value }))
            }
          />
        </label>
      )}

      <label className="field">
        <span>Pneumatic / Electric</span>
        <select
          value={side.pneumaticElectric}
          onChange={(e) =>
            setSide((s) => ({
              ...s,
              pneumaticElectric: e.target.value as PneumaticElectricKind,
            }))
          }
        >
          <option value="none">None</option>
          <option value="pilot">Pneumatic Pilot</option>
          <option value="solenoid">Solenoid Coil</option>
        </select>
      </label>

      {side.pneumaticElectric === 'solenoid' && (
        <label className="field">
          <span>Solenoid Tag (e.g. Y1, Y2)</span>
          <input
            type="text"
            value={side.solenoidLabel ?? ''}
            placeholder="Y1"
            onChange={(e) =>
              setSide((s) => ({ ...s, solenoidLabel: e.target.value }))
            }
          />
        </label>
      )}

      <label className="field-check">
        <input
          type="checkbox"
          checked={side.springReturn}
          onChange={(e) =>
            setSide((s) => ({ ...s, springReturn: e.target.checked }))
          }
        />
        <span>Spring Return</span>
      </label>
    </div>
  );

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
        aria-label="Configure Directional Valve"
      >
        <div className="vc-header">
          <div className="vc-title">Configure Directional Valve</div>
          <button
            type="button"
            className="vc-close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Live ISO 1219-1 SVG Preview */}
        <div className="vc-preview-wrap">
          <svg viewBox="-135 -46 270 96" className="vc-preview-svg">
            <DirectionalValveSvg rv={previewRv} label={label} />
          </svg>
        </div>

        {/* Quick Presets */}
        <div className="vc-presets">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              className="vc-chip"
              onClick={() => applyPreset(p)}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Valve Body & Identification */}
        <div className="vc-body-row">
          <div className="vc-body-group">
            <span className="vc-field-label">Valve Body</span>
            <div className="vc-segmented">
              {BODY_TYPES.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`vc-seg-btn ${body === b ? 'is-active' : ''}`}
                  onClick={() => handleBodyChange(b)}
                >
                  {b}
                </button>
              ))}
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
        </div>

        {body === '5/3' && (
          <div className="vc-body-row">
            <div className="vc-body-group">
              <span className="vc-field-label">Center Position</span>
              <div className="vc-segmented">
                {(
                  [
                    ['closed', 'Closed Center'],
                    ['exhaust', 'Exhaust Center'],
                    ['pressure', 'Pressure Center'],
                  ] as const
                ).map(([val, text]) => (
                  <button
                    key={val}
                    type="button"
                    className={`vc-seg-btn ${centerType === val ? 'is-active' : ''}`}
                    onClick={() => setCenterType(val)}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {(body === '2/2' || body === '3/2') && (
          <label className="field-check">
            <input
              type="checkbox"
              checked={normallyOpen}
              onChange={(e) => setNormallyOpen(e.target.checked)}
            />
            <span>Normally Open (NO)</span>
          </label>
        )}

        {/* Left & Right Actuation Columns */}
        <div className="vc-sides-grid">
          {renderSidePanel(`Left Actuation (${leftPilotPortId})`, left, setLeft)}
          {renderSidePanel(`Right Actuation (${rightPilotPortId})`, right, setRight)}
        </div>

        {/* Port Terminators (FluidSIM-style Exhaust / Silencer / Plug per port) */}
        <div className="vc-side-panel">
          <div className="vc-section-title">Port Terminators (Exhaust / Silencer / Plug)</div>
          <div className="vc-term-grid">
            {bodyPortIds.map((pid) => (
              <label key={pid} className="field">
                <span>Port {pid}</span>
                <select
                  value={portTerminators[pid] ?? 'none'}
                  onChange={(e) =>
                    setPortTerminators((prev) => ({
                      ...prev,
                      [pid]: e.target.value as PortTerminator,
                    }))
                  }
                >
                  <option value="none">Open (Pipe)</option>
                  <option value="exhaust">Exhaust (▽)</option>
                  <option value="silencer">Silencer</option>
                  <option value="plugged">Plugged (T)</option>
                </select>
              </label>
            ))}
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
