import React, { useMemo, useState } from 'react';
import { COMPONENT_SPECS } from '../engine/components';
import { createDefaultPlcProgram } from '../engine/plcEngine';
import type { ComponentConfig, ComponentType } from '../engine/types';
import { PaletteIcon } from './PaletteIcon';

export interface PaletteEntry {
  key: string;
  type: ComponentType;
  title: string;
  labelOverride?: string;
  configOverride?: Partial<ComponentConfig>;
}

interface PaletteGroup {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: PaletteEntry[];
}

const PALETTE_GROUPS: PaletteGroup[] = [
  {
    id: 'supply',
    title: 'Supply & Conditioning',
    defaultOpen: true,
    items: [
      { key: 'air-source', type: 'air-source', title: 'Air Supply (6 bar)' },
      { key: 'air-frl', type: 'air-frl', title: 'Air Service Unit (FRL)' },
      { key: 'pressure-regulator', type: 'pressure-regulator', title: 'Pressure Regulator' },
      { key: 'air-reservoir', type: 'air-reservoir', title: 'Air Reservoir (Tank)' },
      { key: 'pneumatic-tee', type: 'pneumatic-tee', title: 'T-Junction (Manifold)' },
    ],
  },
  {
    id: 'actuators',
    title: 'Pneumatic Actuators',
    defaultOpen: true,
    items: [
      { key: 'cyl-da', type: 'cylinder-da', title: 'Double-Acting Cylinder' },
      {
        key: 'cyl-sa-spring',
        type: 'cylinder-da',
        title: 'Single-Acting (Spring)',
        labelOverride: 'Cyl SA',
        configOverride: { cylinderKind: 'single-acting', springReturn: true },
      },
      {
        key: 'cyl-sa-load',
        type: 'cylinder-da',
        title: 'Single-Acting (No Spring)',
        labelOverride: 'Cyl Load',
        configOverride: { cylinderKind: 'single-acting', springReturn: false, loadBar: 1.5 },
      },
      {
        key: 'cyl-sa-ret',
        type: 'cylinder-da',
        title: 'Single-Acting (Retract)',
        labelOverride: 'Cyl Ret',
        configOverride: { cylinderKind: 'single-acting-ret', springReturn: true, initialPosition: 1 },
      },
      { key: 'air-motor', type: 'air-motor', title: 'Air Motor (Rotary)' },
      { key: 'vacuum-gen', type: 'vacuum-gen', title: 'Vacuum Generator & Cup' },
    ],
  },
  {
    id: 'valves',
    title: 'Valves & Flow Control',
    defaultOpen: true,
    items: [
      { key: 'valve-32', type: 'valve-32', title: '3/2-Way Valve' },
      { key: 'valve-52', type: 'valve-52', title: '5/2-Way Valve' },
      { key: 'flow-control', type: 'flow-control', title: 'One-Way Flow Control' },
      { key: 'throttle-valve', type: 'throttle-valve', title: 'Throttle Valve (2-Way)' },
      { key: 'check-valve', type: 'check-valve', title: 'Check Valve (One-Way)' },
      { key: 'quick-exhaust', type: 'quick-exhaust', title: 'Quick Exhaust Valve' },
      { key: 'time-delay', type: 'time-delay', title: 'Time Delay Valve' },
      { key: 'sequence-valve', type: 'sequence-valve', title: 'Pressure Sequence Valve' },
      { key: 'shuttle-or', type: 'shuttle-or', title: 'Shuttle Valve (OR)' },
      { key: 'twin-and', type: 'twin-and', title: 'Two-Pressure Valve (AND)' },
    ],
  },
  {
    id: 'measuring',
    title: 'Measuring & Sensors',
    defaultOpen: false,
    items: [
      { key: 'pressure-gauge', type: 'pressure-gauge', title: 'Pressure Gauge' },
      { key: 'flow-meter', type: 'flow-meter', title: 'Flow Meter (L/min)' },
      { key: 'elec-pressure-switch', type: 'elec-pressure-switch', title: 'Pressure Switch (P/E)' },
      { key: 'elec-analog-pressure', type: 'elec-analog-pressure', title: 'Analog Pressure (0–10V)' },
      { key: 'elec-analog-position', type: 'elec-analog-position', title: 'Linear Position (0–10V)' },
      { key: 'elec-voltmeter', type: 'elec-voltmeter', title: 'DC Voltmeter (0–24V)' },
      { key: 'elec-ammeter', type: 'elec-ammeter', title: 'DC Ammeter (mA)' },
    ],
  },
  {
    id: 'electrical',
    title: 'Electrical Controls (24V)',
    defaultOpen: true,
    items: [
      { key: 'elec-24v', type: 'elec-24v', title: '+24V DC Supply' },
      { key: 'elec-0v', type: 'elec-0v', title: '0V Ground' },
      { key: 'elec-junction', type: 'elec-junction', title: 'Wire Junction Dot' },
      { key: 'elec-switch', type: 'elec-switch', title: 'Pushbutton (NO/NC)' },
      { key: 'elec-estop', type: 'elec-estop', title: 'Emergency Stop (NC)' },
      { key: 'elec-contact', type: 'elec-contact', title: 'Relay / Limit Contact' },
      { key: 'elec-changeover', type: 'elec-changeover', title: 'Changeover (SPDT)' },
      { key: 'elec-proximity', type: 'elec-proximity', title: 'Proximity Sensor (3-Wire)' },
      { key: 'elec-relay', type: 'elec-relay', title: 'Relay Coil (K)' },
      { key: 'elec-solenoid', type: 'elec-solenoid', title: 'Valve Solenoid (Y)' },
      { key: 'elec-timer', type: 'elec-timer', title: 'Timer Relay (TON/TOF)' },
      { key: 'elec-counter', type: 'elec-counter', title: 'Counter Relay (C)' },
      { key: 'elec-lamp', type: 'elec-lamp', title: 'Indicator Lamp (H)' },
      { key: 'elec-buzzer', type: 'elec-buzzer', title: 'Buzzer / Horn' },
    ],
  },
  {
    id: 'digital',
    title: 'Digital Technique',
    defaultOpen: false,
    items: [
      { key: 'lg-and', type: 'logic-gate', title: 'AND Gate (&)', labelOverride: 'AND', configOverride: { gateKind: 'AND' } },
      { key: 'lg-or', type: 'logic-gate', title: 'OR Gate (≥1)', labelOverride: 'OR', configOverride: { gateKind: 'OR' } },
      { key: 'lg-not', type: 'logic-gate', title: 'NOT Gate (1○)', labelOverride: 'NOT', configOverride: { gateKind: 'NOT' } },
      { key: 'lg-nand', type: 'logic-gate', title: 'NAND Gate (&○)', labelOverride: 'NAND', configOverride: { gateKind: 'NAND' } },
      { key: 'lg-nor', type: 'logic-gate', title: 'NOR Gate (≥1○)', labelOverride: 'NOR', configOverride: { gateKind: 'NOR' } },
      { key: 'lg-xor', type: 'logic-gate', title: 'XOR Gate (=1)', labelOverride: 'XOR', configOverride: { gateKind: 'XOR' } },
      { key: 'lg-rs', type: 'logic-rs', title: 'RS Latching Relay' },
      { key: 'lg-clk', type: 'logic-clock', title: 'Pulse / Clock Generator' },
    ],
  },
  {
    id: 'grafcet',
    title: 'PLC & GRAFCET (TIA / IEC)',
    defaultOpen: true,
    items: [
      {
        key: 'plc-logo8',
        type: 'plc-s7-1200',
        title: 'SIEMENS LOGO! 8 (8I/4Q)',
        labelOverride: 'LOGO! 8',
        configOverride: { plcProgram: createDefaultPlcProgram('logo-8') },
      },
      {
        key: 'plc-s7-1212c',
        type: 'plc-s7-1200',
        title: 'S7-1200 CPU 1212C (8I/6Q/2AI)',
        labelOverride: 'CPU 1212C',
        configOverride: { plcProgram: createDefaultPlcProgram('s7-1212c') },
      },
      {
        key: 'plc-s7-1200',
        type: 'plc-s7-1200',
        title: 'S7-1200 CPU 1214C (8I/8Q/2AI)',
        labelOverride: 'CPU 1214C',
        configOverride: { plcProgram: createDefaultPlcProgram('s7-1214c') },
      },
      {
        key: 'plc-s7-1511c',
        type: 'plc-s7-1200',
        title: 'S7-1500 CPU 1511C (12I/12Q/2AI)',
        labelOverride: 'CPU 1511C',
        configOverride: { plcProgram: createDefaultPlcProgram('s7-1511c') },
      },
      {
        key: 'gf-init',
        type: 'grafcet-step',
        title: 'Initial Step (S0)',
        labelOverride: 'S0',
        configOverride: { initialStep: true },
      },
      {
        key: 'gf-step',
        type: 'grafcet-step',
        title: 'GRAFCET Step (S1)',
        labelOverride: 'S1',
        configOverride: { initialStep: false },
      },
      { key: 'gf-trans', type: 'grafcet-transition', title: 'Transition (Condition)' },
      { key: 'gf-act', type: 'grafcet-action', title: 'Action (Drive Y1/K1)' },
    ],
  },
  {
    id: 'annotations',
    title: 'Annotations',
    defaultOpen: false,
    items: [{ key: 'text-note', type: 'text-note', title: 'Text Label / Note' }],
  },
];

interface ComponentPaletteProps {
  running: boolean;
  onAdd: (
    type: ComponentType,
    opts?: { label?: string; config?: Partial<ComponentConfig> }
  ) => void;
}

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  running,
  onAdd,
}) => {
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const g of PALETTE_GROUPS) map[g.id] = Boolean(g.defaultOpen);
    return map;
  });

  const q = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!q) return PALETTE_GROUPS;
    return PALETTE_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          COMPONENT_SPECS[item.type].name.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q)
      ),
    })).filter((g) => g.items.length > 0);
  }, [q]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className="palette">
      <div className="palette-search-wrap">
        <input
          type="search"
          aria-label="Search components"
          className="palette-search"
          placeholder="Search library…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filteredGroups.map((group) => {
        const isOpen = q ? true : Boolean(openGroups[group.id]);
        return (
          <div key={group.id} className="palette-group">
            <button
              type="button"
              className="palette-group-header"
              onClick={() => toggleGroup(group.id)}
              aria-expanded={isOpen}
            >
              <span>{isOpen ? '▾' : '▸'} {group.title}</span>
              <span className="palette-group-count">{group.items.length}</span>
            </button>
            {isOpen && (
              <div className="palette-group-body">
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="palette-item"
                    disabled={running}
                    title={
                      running
                        ? 'Pause simulation to add components'
                        : `Add ${item.title}`
                    }
                    onClick={() =>
                      onAdd(item.type, {
                        label: item.labelOverride,
                        config: item.configOverride,
                      })
                    }
                  >
                    <PaletteIcon type={item.type} />
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {filteredGroups.length === 0 && (
        <div className="inspector-hint" style={{ padding: '8px 6px' }}>
          No matching components.
        </div>
      )}
    </aside>
  );
};
