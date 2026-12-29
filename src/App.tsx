import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CylinderConfiguratorModal } from './components/CylinderConfiguratorModal';
import { Inspector } from './components/Inspector';
import { IsoSymbol } from './components/IsoSymbol';
import { PaletteIcon } from './components/PaletteIcon';
import { StepDiagram } from './components/StepDiagram';
import { ValveConfiguratorModal } from './components/ValveConfiguratorModal';
import {
  COMPONENT_SPECS,
  getComponentPorts,
  getPortWorldPos,
  isElectricComponent,
  portKey,
} from './engine/components';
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
import {
  isDetentSide,
  isDirectionalValve,
  resolveValveConfig,
} from './engine/valveConfig';

const PNEUMATIC_PALETTE: ComponentType[] = [
  'air-source',
  'valve-32',
  'valve-52',
  'flow-control',
  'quick-exhaust',
  'time-delay',
  'shuttle-or',
  'twin-and',
  'pressure-gauge',
  'cylinder-da',
];

const ELECTRIC_PALETTE: ComponentType[] = [
  'elec-24v',
  'elec-0v',
  'elec-switch',
  'elec-contact',
  'elec-relay',
  'elec-solenoid',
];

const DEFAULT_VIEWBOX = { x: 0, y: 0, w: 820, h: 520 };
const MAX_UNDO = 40;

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
  const [showDiagram, setShowDiagram] = useState(false);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [configuringCompId, setConfiguringCompId] = useState<string | null>(null);
  const [wiringFrom, setWiringFrom] = useState<{
    compId: string;
    portId: string;
  } | null>(null);
  const [viewBox, setViewBox] = useState(DEFAULT_VIEWBOX);
  const [undoStack, setUndoStack] = useState<Circuit[]>([]);
  const [redoStack, setRedoStack] = useState<Circuit[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark' | 'amoled'>(() => {
    const saved = localStorage.getItem('pneumaflow-theme');
    if (saved === 'light' || saved === 'dark' || saved === 'amoled') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    compId: string;
    offsetX: number;
    offsetY: number;
    startSnapshot: Circuit;
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    startVb: typeof DEFAULT_VIEWBOX;
  } | null>(null);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;

  const commitCircuit = useCallback((updater: (prev: Circuit) => Circuit) => {
    setCircuit((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), structuredClone(prev)]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setRedoStack((r) => [...r.slice(-(MAX_UNDO - 1)), structuredClone(circuitRef.current)]);
      setCircuit(previous);
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), structuredClone(circuitRef.current)]);
      setCircuit(next);
      return r.slice(0, -1);
    });
  }, []);

  // Apply theme via color-scheme meta & data attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? 'light' : 'dark');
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

  // Keyboard shortcuts (Delete, Escape, Ctrl+Z / Ctrl+Y Undo/Redo)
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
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
          commitCircuit((c) => ({
            ...c,
            connections: c.connections.filter((cn) => cn.id !== selectedConnId),
          }));
          setSelectedConnId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCompId, selectedConnId, handleUndo, handleRedo, commitCircuit]);

  const loadPreset = (presetId: string) => {
    const found = PRESET_CIRCUITS.find((p) => p.id === presetId);
    if (!found) return;
    const cloned = structuredClone(found);
    setCircuit(cloned);
    setSimState(createInitialSimState(cloned));
    setUndoStack([]);
    setRedoStack([]);
    setViewBox(DEFAULT_VIEWBOX);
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
    const cx = viewBox.x + viewBox.w / 2;
    const cy = viewBox.y + viewBox.h / 2;
    const newComp: CircuitComponent = {
      id,
      type,
      label: spec.shortName,
      x: snap(cx + (Math.random() - 0.5) * 120),
      y: snap(cy + (Math.random() - 0.5) * 80),
      config: structuredClone(spec.defaultConfig),
    };
    commitCircuit((c) => ({ ...c, components: [...c.components, newComp] }));
    setSelectedCompId(id);
    setSelectedConnId(null);
  };

  const handleUpdateComponent = (
    id: string,
    patch: { label?: string; config?: Partial<ComponentConfig> }
  ) => {
    commitCircuit((c) => {
      const nextComponents = c.components.map((comp) =>
        comp.id === id
          ? {
              ...comp,
              label: patch.label ?? comp.label,
              config: patch.config
                ? { ...comp.config, ...patch.config }
                : comp.config,
            }
          : comp
      );
      const updated = nextComponents.find((comp) => comp.id === id);
      if (!updated || !patch.config) {
        return { ...c, components: nextComponents };
      }
      // Prune connections referencing ports that no longer exist after reconfiguration
      const validPorts = new Set(getComponentPorts(updated).map((p) => p.id));
      const nextConnections = c.connections.filter((cn) => {
        if (cn.fromComp === id && !validPorts.has(cn.fromPort)) return false;
        if (cn.toComp === id && !validPorts.has(cn.toPort)) return false;
        return true;
      });
      return {
        ...c,
        components: nextComponents,
        connections: nextConnections,
      };
    });
  };

  const handleDeleteComponent = (id: string) => {
    commitCircuit((c) => ({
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
    if (e.button === 1) return; // middle button reserved for pan
    e.stopPropagation();
    setSelectedCompId(comp.id);
    setSelectedConnId(null);
    const pt = clientToSvg(e.clientX, e.clientY);
    dragRef.current = {
      compId: comp.id,
      offsetX: pt.x - comp.x,
      offsetY: pt.y - comp.y,
      startSnapshot: structuredClone(circuitRef.current),
      moved: false,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button === 0) {
      setSelectedCompId(null);
      setSelectedConnId(null);
      setWiringFrom(null);
    }
    panRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startVb: { ...viewBox },
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (dragRef.current) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const { compId, offsetX, offsetY } = dragRef.current;
      const nx = snap(pt.x - offsetX);
      const ny = snap(pt.y - offsetY);
      dragRef.current.moved = true;
      setCircuit((c) => ({
        ...c,
        components: c.components.map((comp) =>
          comp.id === compId ? { ...comp, x: nx, y: ny } : comp
        ),
      }));
      return;
    }
    if (panRef.current && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPx = e.clientX - panRef.current.startClientX;
      const dyPx = e.clientY - panRef.current.startClientY;
      const scaleX = panRef.current.startVb.w / rect.width;
      const scaleY = panRef.current.startVb.h / rect.height;
      setViewBox({
        ...panRef.current.startVb,
        x: panRef.current.startVb.x - dxPx * scaleX,
        y: panRef.current.startVb.y - dyPx * scaleY,
      });
    }
  };

  const handleCanvasPointerUp = () => {
    if (dragRef.current?.moved) {
      const snap0 = dragRef.current.startSnapshot;
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), snap0]);
      setRedoStack([]);
    }
    dragRef.current = null;
    panRef.current = null;
  };

  const handleCanvasWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY > 0 ? 1.12 : 0.89;
    const pt = clientToSvg(e.clientX, e.clientY);
    setViewBox((vb) => {
      const nextW = Math.max(320, Math.min(2200, vb.w * zoomFactor));
      const nextH = (nextW / DEFAULT_VIEWBOX.w) * DEFAULT_VIEWBOX.h;
      const ratio = nextW / vb.w;
      return {
        x: pt.x - (pt.x - vb.x) * ratio,
        y: pt.y - (pt.y - vb.y) * ratio,
        w: nextW,
        h: nextH,
      };
    });
  };

  const handleZoomBy = (factor: number) => {
    setViewBox((vb) => {
      const cx = vb.x + vb.w / 2;
      const cy = vb.y + vb.h / 2;
      const nextW = Math.max(320, Math.min(2200, vb.w * factor));
      const nextH = (nextW / DEFAULT_VIEWBOX.w) * DEFAULT_VIEWBOX.h;
      return { x: cx - nextW / 2, y: cy - nextH / 2, w: nextW, h: nextH };
    });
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
    const cFrom = circuit.components.find((c) => c.id === wiringFrom.compId);
    const cTo = circuit.components.find((c) => c.id === compId);
    if (
      !cFrom ||
      !cTo ||
      isElectricComponent(cFrom.type) !== isElectricComponent(cTo.type)
    ) {
      // Prevent wiring pneumatic ports directly to electrical terminals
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
      commitCircuit((c) => ({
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

  const handleDoubleClickBody = (
    e: React.MouseEvent,
    comp: CircuitComponent
  ) => {
    e.stopPropagation();
    if (isDirectionalValve(comp.type) || comp.type === 'cylinder-da') {
      setSelectedCompId(comp.id);
      setConfiguringCompId(comp.id);
    }
  };

  const handleButtonDown = (
    comp: CircuitComponent,
    side: 'left' | 'right' = 'left'
  ) => {
    const detent =
      comp.type === 'elec-switch'
        ? Boolean(comp.config.detent)
        : isDetentSide(
            side === 'left'
              ? resolveValveConfig(comp).left
              : resolveValveConfig(comp).right
          );
    if (detent) {
      setSimState((prev) => {
        const st = prev.compStates[comp.id];
        const cur =
          side === 'right'
            ? Boolean(st?.manualRightPressed)
            : Boolean(st?.manualPressed);
        return setManualButton(prev, comp.id, !cur, side);
      });
    } else {
      setSimState((prev) => setManualButton(prev, comp.id, true, side));
    }
  };

  const handleButtonUp = (
    comp: CircuitComponent,
    side: 'left' | 'right' = 'left'
  ) => {
    const detent =
      comp.type === 'elec-switch'
        ? Boolean(comp.config.detent)
        : isDetentSide(
            side === 'left'
              ? resolveValveConfig(comp).left
              : resolveValveConfig(comp).right
          );
    if (!detent) {
      setSimState((prev) => setManualButton(prev, comp.id, false, side));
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

  const configuringComp = useMemo(
    () => circuit.components.find((c) => c.id === configuringCompId) ?? null,
    [circuit.components, configuringCompId]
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
        <div className="brand">PneumaFlow</div>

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
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`btn ${running ? 'btn-active' : ''}`}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? 'Pause' : 'Run'}
          </button>
          <button type="button" className="btn" onClick={handleStepOnce}>
            Step
          </button>
          <button type="button" className="btn" onClick={handleReset}>
            Reset
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Y)"
          >
            Redo
          </button>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn"
            onClick={() => handleZoomBy(1.18)}
            title="Zoom Out"
          >
            −
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setViewBox(DEFAULT_VIEWBOX)}
            title="Reset Zoom & Pan"
          >
            {Math.round((DEFAULT_VIEWBOX.w / viewBox.w) * 100)}%
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => handleZoomBy(0.84)}
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            className={`btn ${showDiagram ? 'btn-active' : ''}`}
            onClick={() => setShowDiagram((s) => !s)}
          >
            Diagram
          </button>
          <button type="button" className="btn" onClick={handleExportSvg}>
            SVG
          </button>
          <button type="button" className="btn" onClick={handleSaveJson}>
            Save
          </button>
          <label className="btn">
            Open
            <input type="file" accept=".json" onChange={handleLoadJson} hidden />
          </label>
          <select
            aria-label="Color theme"
            value={theme}
            onChange={(e) =>
              setTheme(e.target.value as 'light' | 'dark' | 'amoled')
            }
            className="preset-select"
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="amoled">AMOLED</option>
          </select>
        </div>
      </header>

      <div className="workspace">
        <aside className="palette">
          <div className="panel-title">Pneumatics</div>
          {PNEUMATIC_PALETTE.map((type) => {
            const spec = COMPONENT_SPECS[type];
            return (
              <button
                key={type}
                type="button"
                className="palette-item"
                onClick={() => handleAddComponent(type)}
              >
                <PaletteIcon type={type} />
                <span>{spec.name}</span>
              </button>
            );
          })}
          <div className="panel-title panel-title-spaced">Electrical (24V)</div>
          {ELECTRIC_PALETTE.map((type) => {
            const spec = COMPONENT_SPECS[type];
            return (
              <button
                key={type}
                type="button"
                className="palette-item"
                onClick={() => handleAddComponent(type)}
              >
                <PaletteIcon type={type} />
                <span>{spec.name}</span>
              </button>
            );
          })}
        </aside>

        <main className="canvas-column">
          <div className="canvas-wrap">
            {wiringFrom && (
              <div className="wiring-banner">
                {wiringFrom.compId}:{wiringFrom.portId} → select target port (Esc)
              </div>
            )}
            <svg
              ref={svgRef}
              viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
              className="schematic-svg"
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
              onPointerDown={handleCanvasPointerDown}
              onWheel={handleCanvasWheel}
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
              <rect
                x={viewBox.x - 1000}
                y={viewBox.y - 1000}
                width={viewBox.w + 2000}
                height={viewBox.h + 2000}
                fill="url(#pf-grid)"
              />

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

                const isElec =
                  isElectricComponent(cFrom.type) && isElectricComponent(cTo.type);
                const kA = portKey(conn.fromComp, conn.fromPort);
                const kB = portKey(conn.toComp, conn.toPort);
                const pressA = simState.portPressures[kA] ?? 0;
                const pressB = simState.portPressures[kB] ?? 0;
                const pressurized = !isElec && Math.max(pressA, pressB) >= 1.8;
                const energized =
                  isElec &&
                  Boolean(
                    simState.energizedPorts?.[kA] || simState.energizedPorts?.[kB]
                  );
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
                      className={`${isElec ? 'wire' : 'pipe'} ${
                        pressurized ? 'is-pressurized' : ''
                      } ${energized ? 'is-energized' : ''} ${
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
                  energizedPorts={simState.energizedPorts}
                  selected={selectedCompId === comp.id}
                  wiringFrom={wiringFrom}
                  running={running}
                  onPointerDownBody={handlePointerDownBody}
                  onDoubleClickBody={handleDoubleClickBody}
                  onPortClick={handlePortClick}
                  onButtonDown={handleButtonDown}
                  onButtonUp={handleButtonUp}
                />
              ))}
            </svg>
          </div>

          {showDiagram && (
            <StepDiagram
              history={simState.history}
              cylinderLabels={cylinderLabels}
            />
          )}
        </main>

        <Inspector
          selected={selectedComp}
          runtime={selectedComp ? simState.compStates[selectedComp.id] : undefined}
          portPressures={simState.portPressures}
          running={running}
          onUpdate={handleUpdateComponent}
          onDelete={handleDeleteComponent}
          onToggleManual={handleButtonDown}
          onOpenConfigurator={(id) => setConfiguringCompId(id)}
        />
      </div>

      {configuringComp && isDirectionalValve(configuringComp.type) && (
        <ValveConfiguratorModal
          comp={configuringComp}
          onApply={handleUpdateComponent}
          onClose={() => setConfiguringCompId(null)}
        />
      )}

      {configuringComp && configuringComp.type === 'cylinder-da' && (
        <CylinderConfiguratorModal
          comp={configuringComp}
          onApply={handleUpdateComponent}
          onClose={() => setConfiguringCompId(null)}
        />
      )}
    </div>
  );
};
