import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Inspector } from './components/Inspector';
import { IsoSymbol } from './components/IsoSymbol';
import { StepDiagram } from './components/StepDiagram';
import { COMPONENT_SPECS, getPortWorldPos, portKey } from './engine/components';
import { PRESET_CIRCUITS } from './engine/presets';
import {
  createInitialSimState,
  setManualButton,
  stepSimulation,
} from './engine/solver';
import type {
  Circuit,
  CircuitComponent,
  ComponentConfig,
  ComponentType,
  SimState,
} from './engine/types';

const PALETTE_ORDER: ComponentType[] = [
  'air-source',
  'valve-32',
  'valve-52',
  'flow-control',
  'shuttle-or',
  'twin-and',
  'cylinder-da',
];

function snap(v: number): number {
  return Math.round(v / 10) * 10;
}

function buildOrthogonalPath(
  a: { x: number; y: number },
  b: { x: number; y: number }
): string {
  const midY = (a.y + b.y) / 2;
  return `M ${a.x} ${a.y} L ${a.x} ${midY} L ${b.x} ${midY} L ${b.x} ${b.y}`;
}

export const App: React.FC = () => {
  const [circuit, setCircuit] = useState<Circuit>(() =>
    structuredClone(PRESET_CIRCUITS[0])
  );
  const [simState, setSimState] = useState<SimState>(() =>
    createInitialSimState(PRESET_CIRCUITS[0])
  );
  const [running, setRunning] = useState(true);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [wiringFrom, setWiringFrom] = useState<{
    compId: string;
    portId: string;
  } | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('pneumaflow-theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    compId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;

  // Apply theme via color-scheme meta & data attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', theme);
    localStorage.setItem('pneumaflow-theme', theme);
  }, [theme]);

  // Fixed-timestep simulation loop
  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (elapsed > 0.001) {
        setSimState((prev) => stepSimulation(circuitRef.current, prev, elapsed));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  // Keyboard shortcuts (Delete selected component/pipe, Escape cancel wire)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setWiringFrom(null);
        setSelectedCompId(null);
        setSelectedConnId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedCompId) {
          handleDeleteComponent(selectedCompId);
        } else if (selectedConnId) {
          setCircuit((c) => ({
            ...c,
            connections: c.connections.filter((cn) => cn.id !== selectedConnId),
          }));
          setSelectedConnId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCompId, selectedConnId]);

  const loadPreset = (presetId: string) => {
    const found = PRESET_CIRCUITS.find((p) => p.id === presetId);
    if (!found) return;
    const cloned = structuredClone(found);
    setCircuit(cloned);
    setSimState(createInitialSimState(cloned));
    setSelectedCompId(null);
    setSelectedConnId(null);
    setWiringFrom(null);
  };

  const handleReset = () => {
    setSimState(createInitialSimState(circuit));
  };

  const handleStepOnce = () => {
    setRunning(false);
    setSimState((prev) => stepSimulation(circuit, prev, 0.05));
  };

  const handleAddComponent = (type: ComponentType) => {
    const spec = COMPONENT_SPECS[type];
    const id = `${type}-${Date.now().toString(36)}`;
    const newComp: CircuitComponent = {
      id,
      type,
      label: spec.shortName,
      x: snap(380 + (Math.random() - 0.5) * 140),
      y: snap(240 + (Math.random() - 0.5) * 100),
      config: structuredClone(spec.defaultConfig),
    };
    setCircuit((c) => ({ ...c, components: [...c.components, newComp] }));
    setSelectedCompId(id);
    setSelectedConnId(null);
  };

  const handleUpdateComponent = (
    id: string,
    patch: { label?: string; config?: Partial<ComponentConfig> }
  ) => {
    setCircuit((c) => ({
      ...c,
      components: c.components.map((comp) =>
        comp.id === id
          ? {
              ...comp,
              label: patch.label ?? comp.label,
              config: patch.config
                ? { ...comp.config, ...patch.config }
                : comp.config,
            }
          : comp
      ),
    }));
  };

  const handleDeleteComponent = (id: string) => {
    setCircuit((c) => ({
      ...c,
      components: c.components.filter((comp) => comp.id !== id),
      connections: c.connections.filter(
        (cn) => cn.fromComp !== id && cn.toComp !== id
      ),
    }));
    setSelectedCompId(null);
  };

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  }, []);

  const handlePointerDownBody = (
    e: React.PointerEvent,
    comp: CircuitComponent
  ) => {
    e.stopPropagation();
    setSelectedCompId(comp.id);
    setSelectedConnId(null);
    const pt = clientToSvg(e.clientX, e.clientY);
    dragRef.current = {
      compId: comp.id,
      offsetX: pt.x - comp.x,
      offsetY: pt.y - comp.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    const { compId, offsetX, offsetY } = dragRef.current;
    const nx = snap(pt.x - offsetX);
    const ny = snap(pt.y - offsetY);
    setCircuit((c) => ({
      ...c,
      components: c.components.map((comp) =>
        comp.id === compId ? { ...comp, x: nx, y: ny } : comp
      ),
    }));
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const handlePortClick = (
    e: React.MouseEvent,
    compId: string,
    portId: string
  ) => {
    e.stopPropagation();
    if (!wiringFrom) {
      setWiringFrom({ compId, portId });
      return;
    }
    if (wiringFrom.compId === compId && wiringFrom.portId === portId) {
      setWiringFrom(null);
      return;
    }
    const exists = circuit.connections.some(
      (cn) =>
        (cn.fromComp === wiringFrom.compId &&
          cn.fromPort === wiringFrom.portId &&
          cn.toComp === compId &&
          cn.toPort === portId) ||
        (cn.toComp === wiringFrom.compId &&
          cn.toPort === wiringFrom.portId &&
          cn.fromComp === compId &&
          cn.fromPort === portId)
    );
    if (!exists) {
      setCircuit((c) => ({
        ...c,
        connections: [
          ...c.connections,
          {
            id: `conn-${Date.now().toString(36)}`,
            fromComp: wiringFrom.compId,
            fromPort: wiringFrom.portId,
            toComp: compId,
            toPort: portId,
          },
        ],
      }));
    }
    setWiringFrom(null);
  };

  const handleButtonDown = (comp: CircuitComponent) => {
    if (comp.config.detent) {
      setSimState((prev) => {
        const cur = prev.compStates[comp.id]?.manualPressed ?? false;
        return setManualButton(prev, comp.id, !cur);
      });
    } else {
      setSimState((prev) => setManualButton(prev, comp.id, true));
    }
  };

  const handleButtonUp = (comp: CircuitComponent) => {
    if (!comp.config.detent) {
      setSimState((prev) => setManualButton(prev, comp.id, false));
    }
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.id || 'pneumaflow-circuit'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(circuit, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.id || 'pneumaflow-circuit'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Circuit;
        if (Array.isArray(parsed.components) && Array.isArray(parsed.connections)) {
          setCircuit(parsed);
          setSimState(createInitialSimState(parsed));
          setSelectedCompId(null);
          setSelectedConnId(null);
        }
      } catch {
        alert('Invalid PneumaFlow JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedComp = useMemo(
    () => circuit.components.find((c) => c.id === selectedCompId) ?? null,
    [circuit.components, selectedCompId]
  );

  const cylinderLabels = useMemo(
    () =>
      circuit.components
        .filter((c) => c.type === 'cylinder-da')
        .map((c) => c.config.strokeLabel || c.label),
    [circuit.components]
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <strong>PneumaFlow</strong>
          <span className="badge">v0.1 MVP</span>
        </div>

        <div className="toolbar-group">
          <select
            aria-label="Load preset circuit"
            value={
              PRESET_CIRCUITS.some((p) => p.id === circuit.id) ? circuit.id : ''
            }
            onChange={(e) => loadPreset(e.target.value)}
            className="preset-select"
          >
            {PRESET_CIRCUITS.map((p) => (
              <option key={p.id} value={p.id}>
                Preset: {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`btn ${running ? 'btn-primary' : ''}`}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? '⏸ Pause' : '▶ Run'}
          </button>
          <button type="button" className="btn" onClick={handleStepOnce}>
            ⏭ Step
          </button>
          <button type="button" className="btn" onClick={handleReset}>
            ↺ Reset
          </button>
        </div>

        <div className="toolbar-group">
          <button type="button" className="btn" onClick={handleExportSvg}>
            Export SVG
          </button>
          <button type="button" className="btn" onClick={handleSaveJson}>
            Save JSON
          </button>
          <label className="btn file-btn">
            Load JSON
            <input type="file" accept=".json" onChange={handleLoadJson} hidden />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? '☀ Light' : '☾ Dark'}
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="palette">
          <div className="panel-title">ISO 1219-1 Library</div>
          <div className="palette-list">
            {PALETTE_ORDER.map((type) => {
              const spec = COMPONENT_SPECS[type];
              return (
                <button
                  key={type}
                  type="button"
                  className="palette-item"
                  onClick={() => handleAddComponent(type)}
                >
                  <span className="palette-code">{spec.shortName}</span>
                  <span className="palette-name">{spec.name}</span>
                </button>
              );
            })}
          </div>
          <div className="preset-desc">
            <div className="tips-title">Active Circuit</div>
            <p>{circuit.description}</p>
          </div>
        </aside>

        <main className="canvas-column">
          <div className="canvas-wrap">
            {wiringFrom && (
              <div className="wiring-banner">
                Wiring from <strong>{wiringFrom.compId}:{wiringFrom.portId}</strong> — click target port (Esc to cancel)
              </div>
            )}
            <svg
              ref={svgRef}
              viewBox="0 0 820 520"
              className="schematic-svg"
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerDown={() => {
                setSelectedCompId(null);
                setSelectedConnId(null);
                setWiringFrom(null);
              }}
            >
              <defs>
                <pattern
                  id="pf-grid"
                  width="20"
                  height="20"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 20 0 L 0 0 0 20"
                    fill="none"
                    className="grid-line"
                  />
                </pattern>
              </defs>
              <rect width="820" height="520" fill="url(#pf-grid)" />

              {/* Connections (Pipes) */}
              {circuit.connections.map((conn) => {
                const cFrom = circuit.components.find(
                  (c) => c.id === conn.fromComp
                );
                const cTo = circuit.components.find((c) => c.id === conn.toComp);
                if (!cFrom || !cTo) return null;
                const pA = getPortWorldPos(cFrom, conn.fromPort);
                const pB = getPortWorldPos(cTo, conn.toPort);
                if (!pA || !pB) return null;

                const pressA =
                  simState.portPressures[portKey(conn.fromComp, conn.fromPort)] ??
                  0;
                const pressB =
                  simState.portPressures[portKey(conn.toComp, conn.toPort)] ?? 0;
                const pressurized = Math.max(pressA, pressB) >= 1.8;
                const isSel = selectedConnId === conn.id;
                const d = buildOrthogonalPath(pA, pB);

                return (
                  <g
                    key={conn.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedConnId(conn.id);
                      setSelectedCompId(null);
                    }}
                  >
                    <path d={d} className="pipe-hit" />
                    <path
                      d={d}
                      className={`pipe ${pressurized ? 'is-pressurized' : ''} ${
                        isSel ? 'is-selected' : ''
                      }`}
                    />
                  </g>
                );
              })}

              {/* Components */}
              {circuit.components.map((comp) => (
                <IsoSymbol
                  key={comp.id}
                  comp={comp}
                  runtime={simState.compStates[comp.id]}
                  portPressures={simState.portPressures}
                  selected={selectedCompId === comp.id}
                  wiringFrom={wiringFrom}
                  running={running}
                  onPointerDownBody={handlePointerDownBody}
                  onPortClick={handlePortClick}
                  onButtonDown={handleButtonDown}
                  onButtonUp={handleButtonUp}
                />
              ))}
            </svg>
          </div>

          <StepDiagram
            history={simState.history}
            cylinderLabels={cylinderLabels}
          />
        </main>

        <Inspector
          selected={selectedComp}
          runtime={selectedComp ? simState.compStates[selectedComp.id] : undefined}
          running={running}
          conflictCount={simState.conflicts.length}
          onUpdate={handleUpdateComponent}
          onDelete={handleDeleteComponent}
          onToggleManual={handleButtonDown}
        />
      </div>
    </div>
  );
};
