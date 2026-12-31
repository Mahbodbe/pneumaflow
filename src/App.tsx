import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CascadeGeneratorModal } from './components/CascadeGeneratorModal';
import { ChallengesModal } from './components/ChallengesModal';
import { ComponentPalette } from './components/ComponentPalette';
import { CylinderConfiguratorModal } from './components/CylinderConfiguratorModal';
import { DiagnosticsBomModal } from './components/DiagnosticsBomModal';
import { HmiPanelModal } from './components/HmiPanelModal';
import { Inspector } from './components/Inspector';
import { IsoSymbol, type PortHoverInfo } from './components/IsoSymbol';
import { PlcIdeModal } from './components/PlcIdeModal';
import { ProjectsModal } from './components/ProjectsModal';
import {
  HMI_CHANNEL_NAME,
  StandaloneHmiTab,
  type HmiChannelMessage,
  type HmiHwSwitchInfo,
} from './components/StandaloneHmiTab';
import { StepDiagram } from './components/StepDiagram';
import { ValveConfiguratorModal } from './components/ValveConfiguratorModal';
import {
  LAB_CHALLENGES,
  type ChallengeResult,
  type LabChallenge,
} from './engine/challenges';
import {
  COMPONENT_SPECS,
  getComponentPorts,
  getPortWorldPos,
  isElectricPort,
  portKey,
} from './engine/components';
import { runCircuitErc } from './engine/erc';
import { PRESET_CIRCUITS } from './engine/presets';
import {
  computeConnectionPoints,
  getComponentObstacleBox,
  insertWaypointAtPoint,
  pointsToSvgPath,
  type Point2D,
} from './engine/routing';
import {
  createInitialSimState,
  resetCounterState,
  setManualButton,
  stepSimulation,
} from './engine/solver';
import type {
  Circuit,
  CircuitComponent,
  ComponentConfig,
  ComponentType,
  FaultKind,
  RotationDeg,
  SimState,
} from './engine/types';
import {
  isDetentSide,
  isDirectionalValve,
  resolveValveConfig,
} from './engine/valveConfig';
import {
  computeCircuitBounds,
  downloadHighResPng,
  downloadStandaloneSvg,
} from './utils/exportCircuit';
import { buildShareUrl, decodeCircuitFromHash } from './utils/shareUrl';
import { soundEngine } from './utils/soundEngine';

const DEFAULT_VIEWBOX = { x: 0, y: 0, w: 820, h: 520 };
const MAX_UNDO = 40;
const AUTOSAVE_KEY = 'pneumaflow-autosave-v1';

function loadAutoSavedCircuit(): Circuit | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Circuit>;
    if (Array.isArray(parsed.components) && Array.isArray(parsed.connections)) {
      return {
        id: parsed.id || 'autosaved',
        name: parsed.name || 'Untitled Circuit',
        description: parsed.description || '',
        components: parsed.components,
        connections: parsed.connections,
      };
    }
  } catch {
    // ignore corrupt autosave
  }
  return null;
}

function snap(v: number): number {
  return Math.round(v / 10) * 10;
}

export const App: React.FC = () => {
  const standaloneHmiId = useMemo(
    () => new URLSearchParams(window.location.search).get('hmi'),
    []
  );
  if (standaloneHmiId !== null) {
    return <StandaloneHmiTab compId={standaloneHmiId} />;
  }

  return <PneumaFlowWorkspace />;
};

const PneumaFlowWorkspace: React.FC = () => {
  const [circuit, setCircuit] = useState<Circuit>(() => {
    const shared = decodeCircuitFromHash(window.location.hash);
    if (shared) return shared;
    const saved = loadAutoSavedCircuit();
    return saved ?? structuredClone(PRESET_CIRCUITS[0]);
  });
  const [simState, setSimState] = useState<SimState>(() => {
    const shared = decodeCircuitFromHash(window.location.hash);
    if (shared) return createInitialSimState(shared);
    const saved = loadAutoSavedCircuit();
    return createInitialSimState(saved ?? PRESET_CIRCUITS[0]);
  });
  const [shareCopied, setShareCopied] = useState(false);
  const [showDiagModal, setShowDiagModal] = useState(false);
  const [showCascadeModal, setShowCascadeModal] = useState(false);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [challengeResult, setChallengeResult] = useState<ChallengeResult | null>(null);
  const [showChallengeHint, setShowChallengeHint] = useState(false);
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('pneumaflow-lab-progress-v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [openMenu, setOpenMenu] = useState<'file' | 'export' | 'tools' | null>(null);
  const [running, setRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [selectTool, setSelectTool] = useState<'pan' | 'box'>('pan');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [ladderMode, setLadderMode] = useState(false);
  const [showDiagram, setShowDiagram] = useState(false);
  const [selectedCompIds, setSelectedCompIds] = useState<string[]>([]);
  const selectedCompId = selectedCompIds.length === 1 ? selectedCompIds[0] : null;
  const setSelectedCompId = useCallback((id: string | null) => {
    setSelectedCompIds(id ? [id] : []);
  }, []);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [configuringCompId, setConfiguringCompId] = useState<string | null>(null);
  const [hmiCompId, setHmiCompId] = useState<string | null>(null);
  const [wiringFrom, setWiringFrom] = useState<{
    compId: string;
    portId: string;
  } | null>(null);
  const [hoveredPort, setHoveredPort] = useState<PortHoverInfo | null>(null);
  const [marquee, setMarquee] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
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
  const clipboardRef = useRef<{
    components: CircuitComponent[];
    connections: Circuit['connections'];
  } | null>(null);
  const dragRef = useRef<{
    ids: string[];
    startMouseX: number;
    startMouseY: number;
    startPositions: Record<string, { x: number; y: number }>;
    startSnapshot: Circuit;
    moved: boolean;
  } | null>(null);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    startVb: typeof DEFAULT_VIEWBOX;
  } | null>(null);
  const wireDragRef = useRef<
    | {
        mode: 'waypoint';
        connId: string;
        wpIdx: number;
        startSnapshot: Circuit;
        moved: boolean;
      }
    | {
        mode: 'segment';
        connId: string;
        segCornerIdxA: number;
        segCornerIdxB: number;
        isHoriz: boolean;
        baseCorners: Point2D[];
        startSnapshot: Circuit;
        moved: boolean;
      }
    | null
  >(null);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;
  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;
  const prevValvePosRef = useRef<Record<string, number>>({});
  const hmiChannelRef = useRef<BroadcastChannel | null>(null);
  const simStateRef = useRef(simState);
  simStateRef.current = simState;
  const runningRef = useRef(running);
  runningRef.current = running;

  // BroadcastChannel bridge so a popped-out KTP700 HMI Chrome tab syncs live with this PLC!
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(HMI_CHANNEL_NAME);
    hmiChannelRef.current = ch;

    const sendPlcState = (targetId?: string) => {
      const plcs = circuitRef.current.components.filter((c) => c.type === 'plc-s7-1200');
      const target =
        (targetId ? plcs.find((p) => p.id === targetId) : plcs[0]) ?? plcs[0];
      if (!target) return;
      const hwSwitches: HmiHwSwitchInfo[] = circuitRef.current.components
        .filter((c) => c.type === 'elec-switch' || c.type === 'elec-estop')
        .map((c) => ({
          id: c.id,
          label: c.label,
          pressed: Boolean(simStateRef.current.compStates[c.id]?.manualPressed),
          detent: c.type === 'elec-estop' || Boolean(c.config.detent),
        }));
      ch.postMessage({
        type: 'plc-state',
        compId: target.id,
        comp: target,
        runtime: simStateRef.current.compStates[target.id],
        running: runningRef.current,
        manualSwitches: hwSwitches,
      } satisfies HmiChannelMessage);
    };

    ch.onmessage = (ev: MessageEvent<HmiChannelMessage>) => {
      const msg = ev.data;
      if (msg?.type === 'hmi-hello') {
        sendPlcState(msg.compId);
      } else if (msg?.type === 'hmi-start-sim') {
        setRunning(true);
      } else if (msg?.type === 'hmi-hw-button') {
        setSimState((prev) =>
          setManualButton(prev, msg.compId, msg.pressed, 'left')
        );
      } else if (msg?.type === 'hmi-update-config') {
        setCircuit((c) => ({
          ...c,
          components: c.components.map((comp) =>
            comp.id === msg.compId
              ? { ...comp, config: { ...comp.config, ...msg.patch.config } }
              : comp
          ),
        }));
      }
    };

    const interval = window.setInterval(() => {
      sendPlcState();
    }, 90);

    return () => {
      window.clearInterval(interval);
      ch.close();
      hmiChannelRef.current = null;
    };
  }, []);

  // Web Audio synthesizer: buzzer tone + pneumatic exhaust hiss on valve switching
  useEffect(() => {
    soundEngine.setEnabled(audioEnabled);
    if (!audioEnabled || !running) {
      soundEngine.setBuzzer(false);
      return;
    }
    const anyBuzzerOn = circuit.components.some(
      (c) => c.type === 'elec-buzzer' && simState.compStates[c.id]?.energized
    );
    soundEngine.setBuzzer(anyBuzzerOn);

    let switched = false;
    for (const comp of circuit.components) {
      if (isDirectionalValve(comp.type)) {
        const pos = simState.compStates[comp.id]?.valvePos ?? 0;
        const prev = prevValvePosRef.current[comp.id];
        if (prev !== undefined && prev !== pos) {
          switched = true;
        }
        prevValvePosRef.current[comp.id] = pos;
      }
    }
    if (switched) {
      soundEngine.playExhaustHiss();
    }
  }, [audioEnabled, running, circuit.components, simState.compStates]);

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
        const dt = elapsed * simSpeedRef.current;
        setSimState((prev) => stepSimulation(circuitRef.current, prev, dt));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  // Auto-save circuit to localStorage (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(circuit));
      } catch {
        // ignore storage quota errors
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [circuit]);

  // Load shared circuit if URL hash changes
  useEffect(() => {
    const onHashChange = () => {
      const shared = decodeCircuitFromHash(window.location.hash);
      if (shared) {
        setCircuit(shared);
        setSimState(createInitialSimState(shared));
        setUndoStack([]);
        setRedoStack([]);
        setSelectedCompId(null);
        setSelectedConnId(null);
        setWiringFrom(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Keyboard shortcuts (Delete, Escape, R Rotate, Ctrl+Z / Ctrl+Y Undo/Redo)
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
        if (running) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (running) return;
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedCompIds.length > 0) {
          e.preventDefault();
          handleCopySelected();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (running) return;
        if (clipboardRef.current && clipboardRef.current.components.length > 0) {
          e.preventDefault();
          handlePasteClipboard();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (running) return;
        if (selectedCompId) {
          e.preventDefault();
          handleDuplicateComponent(selectedCompId);
        }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === '.') {
        e.preventDefault();
        handleStepOnce();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleFitToView();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'r') {
        if (running) return;
        if (selectedCompIds.length > 0) {
          e.preventDefault();
          commitCircuit((c) => ({
            ...c,
            components: c.components.map((comp) =>
              selectedCompIds.includes(comp.id)
                ? { ...comp, rotation: (((comp.rotation ?? 0) + 90) % 360) as RotationDeg }
                : comp
            ),
          }));
        }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'h') {
        if (running) return;
        if (selectedCompIds.length > 0) {
          e.preventDefault();
          commitCircuit((c) => ({
            ...c,
            components: c.components.map((comp) =>
              selectedCompIds.includes(comp.id)
                ? { ...comp, flipX: !comp.flipX }
                : comp
            ),
          }));
        }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'v') {
        if (running) return;
        if (selectedCompIds.length > 0) {
          e.preventDefault();
          commitCircuit((c) => ({
            ...c,
            components: c.components.map((comp) =>
              selectedCompIds.includes(comp.id)
                ? { ...comp, flipY: !comp.flipY }
                : comp
            ),
          }));
        }
        return;
      }
      if (e.key === 'Escape') {
        setWiringFrom(null);
        setSelectedCompIds([]);
        setSelectedConnId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (running) return;
        if (selectedCompIds.length > 0) {
          handleDeleteSelected();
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
  }, [running, selectedCompId, selectedCompIds, selectedConnId, handleUndo, handleRedo, commitCircuit]);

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

  const handleNewBlank = () => {
    const blank: Circuit = {
      id: `custom-${Date.now().toString(36)}`,
      name: 'Untitled Circuit',
      description: '',
      components: [],
      connections: [],
    };
    commitCircuit(() => blank);
    setSimState(createInitialSimState(blank));
    setViewBox(DEFAULT_VIEWBOX);
    setSelectedCompId(null);
    setSelectedConnId(null);
    setWiringFrom(null);
  };

  const handleFitToView = () => {
    const fit = computeCircuitBounds(circuitRef.current, 42);
    setViewBox(fit);
  };

  const handleCopySelected = () => {
    const idSet = new Set(selectedCompIds);
    const comps = circuitRef.current.components
      .filter((c) => idSet.has(c.id))
      .map((c) => structuredClone(c));
    const conns = circuitRef.current.connections
      .filter((cn) => idSet.has(cn.fromComp) && idSet.has(cn.toComp))
      .map((cn) => structuredClone(cn));
    if (comps.length > 0) {
      clipboardRef.current = { components: comps, connections: conns };
    }
  };

  const handlePasteClipboard = () => {
    const clip = clipboardRef.current;
    if (!clip || clip.components.length === 0) return;
    const stamp = Date.now().toString(36);
    const idMap = new Map<string, string>();
    const newComps: CircuitComponent[] = clip.components.map((c, idx) => {
      const nid = `${c.type}-${stamp}-${idx}`;
      idMap.set(c.id, nid);
      return {
        ...structuredClone(c),
        id: nid,
        x: snap(c.x + 30),
        y: snap(c.y + 30),
      };
    });
    const newConns = clip.connections.map((cn, idx) => ({
      ...structuredClone(cn),
      id: `conn-${stamp}-${idx}`,
      fromComp: idMap.get(cn.fromComp) ?? cn.fromComp,
      toComp: idMap.get(cn.toComp) ?? cn.toComp,
    }));
    commitCircuit((c) => ({
      ...c,
      components: [...c.components, ...newComps],
      connections: [...c.connections, ...newConns],
    }));
    setSelectedCompIds(newComps.map((c) => c.id));
    setSelectedConnId(null);
    // Advance clipboard positions so repeated Ctrl+V cascades neatly
    clipboardRef.current = {
      components: newComps.map((c) => structuredClone(c)),
      connections: newConns.map((cn) => structuredClone(cn)),
    };
  };

  const handleDeleteSelected = () => {
    if (selectedCompIds.length === 0) return;
    const idSet = new Set(selectedCompIds);
    commitCircuit((c) => ({
      ...c,
      components: c.components.filter((comp) => !idSet.has(comp.id)),
      connections: c.connections.filter(
        (cn) => !idSet.has(cn.fromComp) && !idSet.has(cn.toComp)
      ),
    }));
    setSelectedCompIds([]);
  };

  const handleAlignSelected = (axis: 'x' | 'y') => {
    if (selectedCompIds.length < 2) return;
    const idSet = new Set(selectedCompIds);
    const targets = circuitRef.current.components.filter((c) => idSet.has(c.id));
    if (targets.length < 2) return;
    const avg = snap(
      targets.reduce((acc, c) => acc + (axis === 'x' ? c.x : c.y), 0) / targets.length
    );
    commitCircuit((c) => ({
      ...c,
      components: c.components.map((comp) =>
        idSet.has(comp.id)
          ? { ...comp, [axis]: avg }
          : comp
      ),
    }));
  };

  const handleDuplicateComponent = (id: string) => {
    const src = circuitRef.current.components.find((c) => c.id === id);
    if (!src) return;
    const copyId = `${src.type}-${Date.now().toString(36)}`;
    const clone: CircuitComponent = {
      ...structuredClone(src),
      id: copyId,
      x: snap(src.x + 30),
      y: snap(src.y + 30),
    };
    commitCircuit((c) => ({ ...c, components: [...c.components, clone] }));
    setSelectedCompId(copyId);
    setSelectedConnId(null);
  };

  const handleReset = () => {
    setSimState(createInitialSimState(circuit));
  };

  const handleStepOnce = () => {
    setRunning(false);
    setSimState((prev) => stepSimulation(circuitRef.current, prev, 0.04 * simSpeedRef.current));
  };

  const handleAddComponent = (
    type: ComponentType,
    opts?: { label?: string; config?: Partial<ComponentConfig> }
  ) => {
    if (running) return;
    const spec = COMPONENT_SPECS[type];
    const id = `${type}-${Date.now().toString(36)}`;
    const cx = viewBox.x + viewBox.w / 2;
    const cy = viewBox.y + viewBox.h / 2;
    const newComp: CircuitComponent = {
      id,
      type,
      label: opts?.label ?? spec.shortName,
      x: snap(cx + (Math.random() - 0.5) * 120),
      y: snap(cy + (Math.random() - 0.5) * 80),
      config: {
        ...structuredClone(spec.defaultConfig),
        ...(opts?.config ?? {}),
      },
    };
    commitCircuit((c) => ({ ...c, components: [...c.components, newComp] }));
    setSelectedCompId(id);
    setSelectedConnId(null);
  };

  const handleUpdateComponent = (
    id: string,
    patch: {
      label?: string;
      rotation?: RotationDeg;
      flipX?: boolean;
      flipY?: boolean;
      fault?: FaultKind;
      config?: Partial<ComponentConfig>;
    }
  ) => {
    commitCircuit((c) => {
      const nextComponents = c.components.map((comp) =>
        comp.id === id
          ? {
              ...comp,
              label: patch.label ?? comp.label,
              rotation: patch.rotation !== undefined ? patch.rotation : comp.rotation,
              flipX: patch.flipX !== undefined ? patch.flipX : comp.flipX,
              flipY: patch.flipY !== undefined ? patch.flipY : comp.flipY,
              fault: patch.fault !== undefined ? patch.fault : comp.fault,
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
    let nextIds: string[];
    if (e.shiftKey) {
      nextIds = selectedCompIds.includes(comp.id)
        ? selectedCompIds.filter((id) => id !== comp.id)
        : [...selectedCompIds, comp.id];
      setSelectedCompIds(nextIds);
    } else if (selectedCompIds.includes(comp.id) && selectedCompIds.length > 1) {
      nextIds = selectedCompIds;
    } else {
      nextIds = [comp.id];
      setSelectedCompIds(nextIds);
    }
    setSelectedConnId(null);
    if (running) return; // lock component dragging while simulation is running
    const pt = clientToSvg(e.clientX, e.clientY);
    const startPositions: Record<string, { x: number; y: number }> = {};
    for (const id of nextIds) {
      const found = circuitRef.current.components.find((c) => c.id === id);
      if (found) startPositions[id] = { x: found.x, y: found.y };
    }
    dragRef.current = {
      ids: nextIds,
      startMouseX: pt.x,
      startMouseY: pt.y,
      startPositions,
      startSnapshot: structuredClone(circuitRef.current),
      moved: false,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button === 0 && (e.shiftKey || (selectTool === 'box' && !running))) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const box = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      marqueeRef.current = box;
      setMarquee(box);
      setSelectedConnId(null);
      setWiringFrom(null);
      return;
    }
    if (e.button === 0) {
      setSelectedCompIds([]);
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
    if (marqueeRef.current) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const next = { ...marqueeRef.current, x2: pt.x, y2: pt.y };
      marqueeRef.current = next;
      setMarquee(next);
      return;
    }
    if (wireDragRef.current) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const drag = wireDragRef.current;
      drag.moved = true;
      if (drag.mode === 'waypoint') {
        const sx = snap(pt.x);
        const sy = snap(pt.y);
        setCircuit((c) => ({
          ...c,
          connections: c.connections.map((cn) => {
            if (cn.id !== drag.connId || !cn.waypoints) return cn;
            const nextWps = cn.waypoints.map((w, idx) =>
              idx === drag.wpIdx ? { x: sx, y: sy } : w
            );
            return { ...cn, midOffset: undefined, waypoints: nextWps };
          }),
        }));
      } else {
        const nextWps = drag.baseCorners.map((p) => ({ ...p }));
        if (drag.isHoriz) {
          const sy = snap(pt.y);
          if (nextWps[drag.segCornerIdxA]) nextWps[drag.segCornerIdxA].y = sy;
          if (nextWps[drag.segCornerIdxB]) nextWps[drag.segCornerIdxB].y = sy;
        } else {
          const sx = snap(pt.x);
          if (nextWps[drag.segCornerIdxA]) nextWps[drag.segCornerIdxA].x = sx;
          if (nextWps[drag.segCornerIdxB]) nextWps[drag.segCornerIdxB].x = sx;
        }
        setCircuit((c) => ({
          ...c,
          connections: c.connections.map((cn) =>
            cn.id === drag.connId
              ? { ...cn, midOffset: undefined, waypoints: nextWps }
              : cn
          ),
        }));
      }
      return;
    }
    if (dragRef.current) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const { ids, startMouseX, startMouseY, startPositions } = dragRef.current;
      const dx = pt.x - startMouseX;
      const dy = pt.y - startMouseY;
      const idSet = new Set(ids);
      dragRef.current.moved = true;
      setCircuit((c) => ({
        ...c,
        components: c.components.map((comp) => {
          if (!idSet.has(comp.id)) return comp;
          const base = startPositions[comp.id];
          if (!base) return comp;
          return { ...comp, x: snap(base.x + dx), y: snap(base.y + dy) };
        }),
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
    if (marqueeRef.current) {
      const { x1, y1, x2, y2 } = marqueeRef.current;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (maxX - minX > 6 || maxY - minY > 6) {
        const hits = circuitRef.current.components
          .filter((c) => c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY)
          .map((c) => c.id);
        setSelectedCompIds(hits);
      }
      marqueeRef.current = null;
      setMarquee(null);
    }
    if (dragRef.current?.moved) {
      const snap0 = dragRef.current.startSnapshot;
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), snap0]);
      setRedoStack([]);
    }
    if (wireDragRef.current?.moved) {
      const snap0 = wireDragRef.current.startSnapshot;
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), snap0]);
      setRedoStack([]);
    }
    dragRef.current = null;
    wireDragRef.current = null;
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
    if (running) return; // lock wiring while simulation is running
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
      isElectricPort(cFrom, wiringFrom.portId) !== isElectricPort(cTo, portId)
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
    if (comp.type === 'plc-s7-1200') {
      // Allow opening TIA Portal IDE even while running for Online Monitoring!
      setSelectedCompId(comp.id);
      setConfiguringCompId(comp.id);
      return;
    }
    if (running) return; // do not open configurator modals while simulation is running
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
      comp.type === 'elec-estop'
        ? true
        : comp.type === 'elec-switch'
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
      comp.type === 'elec-estop'
        ? true
        : comp.type === 'elec-switch'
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
    downloadStandaloneSvg(svgRef.current, circuit);
  };

  const handleExportPng = () => {
    if (!svgRef.current) return;
    void downloadHighResPng(svgRef.current, circuit, 3);
  };

  const handlePrintPdf = () => {
    const prevVb = viewBox;
    const fitVb = computeCircuitBounds(circuit, 36);
    setSelectedCompId(null);
    setSelectedConnId(null);
    setViewBox(fitVb);
    requestAnimationFrame(() => {
      window.print();
      setTimeout(() => setViewBox(prevVb), 250);
    });
  };

  const handleShareUrl = async () => {
    const url = buildShareUrl(circuit);
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      window.prompt('Copy shareable PneumaFlow link:', url);
    }
  };

  const handleResetCounter = (compId: string) => {
    setSimState((prev) => resetCounterState(prev, compId));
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

  const selectedConn = useMemo(
    () => circuit.connections.find((cn) => cn.id === selectedConnId) ?? null,
    [circuit.connections, selectedConnId]
  );

  const obstacleBoxes = useMemo(
    () =>
      circuit.components
        .map((comp) => getComponentObstacleBox(comp))
        .filter((b): b is NonNullable<typeof b> => b !== null),
    [circuit.components]
  );

  const configuringComp = useMemo(
    () => circuit.components.find((c) => c.id === configuringCompId) ?? null,
    [circuit.components, configuringCompId]
  );

  const hmiComp = useMemo(
    () => circuit.components.find((c) => c.id === hmiCompId) ?? null,
    [circuit.components, hmiCompId]
  );

  const cylinderLabels = useMemo(
    () =>
      circuit.components
        .filter((c) => c.type === 'cylinder-da')
        .map((c) => c.config.strokeLabel || c.label),
    [circuit.components]
  );

  const activeFaultCount = useMemo(
    () =>
      circuit.components.filter((c) => c.fault && c.fault !== 'none').length +
      circuit.connections.filter((cn) => cn.faultLeak).length,
    [circuit.components, circuit.connections]
  );

  const ercIssues = useMemo(
    () => runCircuitErc(circuit, simState),
    [circuit, simState]
  );
  const ercErrors = ercIssues.filter((i) => i.severity === 'error').length;
  const ercWarnings = ercIssues.filter((i) => i.severity === 'warning').length;

  const handleFocusComponent = useCallback((id: string) => {
    setSelectedCompId(id);
    setSelectedConnId(null);
    const target = circuitRef.current.components.find((c) => c.id === id);
    if (target) {
      setViewBox((vb) => ({
        ...vb,
        x: target.x - vb.w / 2,
        y: target.y - vb.h / 2,
      }));
    }
  }, [setSelectedCompId]);

  const activeChallenge = useMemo(
    () => LAB_CHALLENGES.find((c) => c.id === activeChallengeId) ?? null,
    [activeChallengeId]
  );

  const handleStartChallenge = (ch: LabChallenge) => {
    const starter = ch.createStarter();
    setCircuit(starter);
    setSimState(createInitialSimState(starter));
    setUndoStack([]);
    setRedoStack([]);
    setSelectedCompIds([]);
    setSelectedConnId(null);
    setWiringFrom(null);
    setActiveChallengeId(ch.id);
    setChallengeResult(null);
    setShowChallengeHint(false);
    setRunning(false);
    setViewBox(computeCircuitBounds(starter, 42));
  };

  const handleVerifyChallenge = () => {
    if (!activeChallenge) return;
    const res = activeChallenge.verify(circuitRef.current);
    setChallengeResult(res);
    if (res.passed) {
      setCompletedChallengeIds((prev) => {
        if (prev.includes(activeChallenge.id)) return prev;
        const next = [...prev, activeChallenge.id];
        try {
          localStorage.setItem('pneumaflow-lab-progress-v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  const handleClearAllFaults = () => {
    commitCircuit((c) => ({
      ...c,
      components: c.components.map((comp) =>
        comp.fault && comp.fault !== 'none' ? { ...comp, fault: 'none' } : comp
      ),
      connections: c.connections.map((cn) =>
        cn.faultLeak ? { ...cn, faultLeak: false } : cn
      ),
    }));
  };

  return (
    <div className="app-shell">
      <header className="topbar" onClick={() => setOpenMenu(null)}>
        <div className="toolbar-group">
          <div className="brand">PneumaFlow</div>

          <select
            aria-label="Load preset circuit"
            value={
              PRESET_CIRCUITS.some((p) => p.id === circuit.id) ? circuit.id : ''
            }
            onChange={(e) => {
              if (e.target.value) loadPreset(e.target.value);
            }}
            className="preset-select"
          >
            <option value="">Custom Circuit</option>
            {PRESET_CIRCUITS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            aria-label="Circuit name"
            className="circuit-name-input"
            value={circuit.name}
            onChange={(e) =>
              setCircuit((c) => ({ ...c, name: e.target.value }))
            }
            placeholder="Circuit name…"
            title="Edit circuit name (used in Title Block & exports)"
          />

          <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`btn ${openMenu === 'file' ? 'btn-active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
            >
              File ▾
            </button>
            {openMenu === 'file' && (
              <div className="toolbar-dropdown">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    handleNewBlank();
                    setOpenMenu(null);
                  }}
                >
                  New Blank Canvas
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowProjectsModal(true);
                    setOpenMenu(null);
                  }}
                >
                  Local Projects…
                </button>
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    handleSaveJson();
                    setOpenMenu(null);
                  }}
                >
                  Save JSON
                </button>
                <label className="dropdown-item">
                  Open JSON…
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      handleLoadJson(e);
                      setOpenMenu(null);
                    }}
                    hidden
                  />
                </label>
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    void handleShareUrl();
                    setOpenMenu(null);
                  }}
                >
                  {shareCopied ? 'Link Copied!' : 'Copy Share Link'}
                </button>
              </div>
            )}
          </div>

          <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`btn ${openMenu === 'export' ? 'btn-active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}
            >
              Export ▾
            </button>
            {openMenu === 'export' && (
              <div className="toolbar-dropdown">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    handleExportSvg();
                    setOpenMenu(null);
                  }}
                >
                  Export SVG (Title Block)
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    handleExportPng();
                    setOpenMenu(null);
                  }}
                >
                  Export PNG (300-DPI)
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    handlePrintPdf();
                    setOpenMenu(null);
                  }}
                >
                  Print / Vector PDF
                </button>
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowDiagModal(true);
                    setOpenMenu(null);
                  }}
                >
                  Diagnostics &amp; BOM…
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className={`btn ${running ? 'btn-active' : ''}`}
            onClick={() =>
              setRunning((r) => {
                if (!r) {
                  setConfiguringCompId(null);
                  setWiringFrom(null);
                }
                return !r;
              })
            }
          >
            {running ? 'Pause' : 'Run'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleStepOnce}
            title="Step 1 frame forward (Shortcut: .)"
          >
            Step
          </button>
          <select
            aria-label="Simulation speed"
            value={simSpeed}
            onChange={(e) => setSimSpeed(Number(e.target.value))}
            className="preset-select speed-select"
            title="Simulation speed (Slow-motion for debugging)"
          >
            <option value={0.1}>0.1x</option>
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
          </select>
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
          <button
            type="button"
            className={`btn ${selectTool === 'box' ? 'btn-active' : ''}`}
            disabled={running}
            onClick={() => setSelectTool((t) => (t === 'box' ? 'pan' : 'box'))}
            title="Toggle Box Select vs Pan mode (or hold Shift + drag)"
          >
            {selectTool === 'box' ? 'Box' : 'Pan'}
          </button>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-icon"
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
            className="btn btn-icon"
            onClick={() => handleZoomBy(0.84)}
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleFitToView}
            title="Fit circuit to view (Shortcut: F)"
          >
            Fit
          </button>
          <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`btn ${openMenu === 'tools' || activeChallenge ? 'btn-active' : ''}`}
              onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
            >
              Tools ▾
            </button>
            {openMenu === 'tools' && (
              <div className="toolbar-dropdown toolbar-dropdown-right">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowCascadeModal(true);
                    setOpenMenu(null);
                  }}
                >
                  Cascade Generator…
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowLabModal(true);
                    setOpenMenu(null);
                  }}
                >
                  Interactive Lab ({completedChallengeIds.length}/{LAB_CHALLENGES.length})…
                </button>
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setLadderMode((v) => !v);
                    setOpenMenu(null);
                  }}
                >
                  {ladderMode ? '✓ Ladder Overlay' : 'Ladder Overlay'}
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setAudioEnabled((v) => !v);
                    setOpenMenu(null);
                  }}
                >
                  {audioEnabled ? '✓ Sound Effects' : 'Sound Effects (Muted)'}
                </button>
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'amoled' : 'light');
                    setOpenMenu(null);
                  }}
                >
                  Theme: {theme === 'light' ? 'Light' : theme === 'dark' ? 'Dark' : 'AMOLED'} (Switch)
                </button>
              </div>
            )}
          </div>
          {(() => {
            const firstPlc = circuit.components.find((c) => c.type === 'plc-s7-1200');
            if (!firstPlc) return null;
            return (
              <>
                <button
                  type="button"
                  className="btn btn-plc"
                  onClick={() => {
                    setSelectedCompId(firstPlc.id);
                    setConfiguringCompId(firstPlc.id);
                  }}
                  title="Open embedded TIA Portal PLC IDE (LAD / SCL + Live Online Monitoring)"
                >
                  TIA PLC
                </button>
                <button
                  type="button"
                  className="btn btn-plc"
                  onClick={() => setHmiCompId(firstPlc.id)}
                  title="Open SIMATIC KTP700 Touch HMI Panel"
                >
                  HMI
                </button>
              </>
            );
          })()}
          {activeFaultCount > 0 && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleClearAllFaults}
              title="Click to clear all active injected faults"
            >
              Faults ({activeFaultCount}) ✕
            </button>
          )}
          <button
            type="button"
            className={`btn ${
              ercErrors > 0 ? 'btn-danger' : ercWarnings > 0 ? 'btn-warn' : ''
            }`}
            onClick={() => setShowDiagModal(true)}
            title="Circuit Rule Check (ERC) & Live Diagnostics"
          >
            {ercErrors > 0
              ? `ERC ${ercErrors}E${ercWarnings > 0 ? `/${ercWarnings}W` : ''}`
              : ercWarnings > 0
                ? `ERC ${ercWarnings}W`
                : 'ERC ✓'}
          </button>
          <button
            type="button"
            className={`btn ${showDiagram ? 'btn-active' : ''}`}
            onClick={() => setShowDiagram((s) => !s)}
          >
            Scope
          </button>
        </div>
      </header>

      <div className="workspace">
        <ComponentPalette running={running} onAdd={handleAddComponent} />

        <main className="canvas-column">
          <div className="print-header">
            <strong>{circuit.name}</strong>
            <span>PneumaFlow • ISO 1219-1 / IEC 60617</span>
          </div>
          {activeChallenge && (
            <div className="lab-banner">
              <div className="lab-banner-main">
                <strong>{activeChallenge.title}</strong>
                <span>{activeChallenge.brief}</span>
              </div>
              <div className="lab-banner-actions">
                <button
                  type="button"
                  className="btn btn-active"
                  onClick={handleVerifyChallenge}
                >
                  Verify Solution
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShowChallengeHint((h) => !h)}
                >
                  {showChallengeHint ? 'Hide Hint' : 'Hint'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setActiveChallengeId(null);
                    setChallengeResult(null);
                  }}
                >
                  Exit Lab
                </button>
              </div>
              {showChallengeHint && (
                <div className="lab-hint-row">
                  <strong>Hint:</strong> {activeChallenge.hint}
                </div>
              )}
              {challengeResult && (
                <div
                  className={`lab-result-row ${
                    challengeResult.passed ? 'is-pass' : 'is-fail'
                  }`}
                >
                  <div className="lab-result-summary">
                    {challengeResult.passed ? '✓ PASS — ' : '✕ FAIL — '}
                    {challengeResult.summary}
                  </div>
                  <div className="lab-checks-inline">
                    {challengeResult.checks.map((ck, i) => (
                      <span
                        key={i}
                        className={`lab-check-pill ${ck.ok ? 'is-ok' : 'is-bad'}`}
                      >
                        {ck.ok ? '✓' : '✕'} {ck.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="canvas-wrap">
            {wiringFrom && (
              <div className="wiring-banner">
                {wiringFrom.compId}:{wiringFrom.portId} → click target port or pipe/wire for T-junction (Esc)
              </div>
            )}
            {hoveredPort && (
              <div className="port-inspect-hud">
                <strong>
                  {hoveredPort.compLabel}:{hoveredPort.portLabel}
                </strong>
                <span>
                  {hoveredPort.isElectric
                    ? hoveredPort.energized
                      ? '24.0 V DC'
                      : '0 V / Open'
                    : `${hoveredPort.pressure.toFixed(2)} bar${
                        hoveredPort.flowLpm !== undefined
                          ? ` • ${hoveredPort.flowLpm.toFixed(0)} L/min`
                          : ''
                      }`}
                </span>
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
                const pA = getPortWorldPos(
                  cFrom,
                  conn.fromPort,
                  simState.compStates[cFrom.id]
                );
                const pB = getPortWorldPos(
                  cTo,
                  conn.toPort,
                  simState.compStates[cTo.id]
                );
                if (!pA || !pB) return null;

                const isElec =
                  isElectricPort(cFrom, conn.fromPort) &&
                  isElectricPort(cTo, conn.toPort);
                const kA = portKey(conn.fromComp, conn.fromPort);
                const kB = portKey(conn.toComp, conn.toPort);
                const pressA = simState.portPressures[kA] ?? 0;
                const pressB = simState.portPressures[kB] ?? 0;
                const maxP = Math.max(pressA, pressB);
                const dp = pressA - pressB;
                const hasFlow = !isElec && running && Math.abs(dp) > 0.015;
                const pressurized = !isElec && maxP >= 1.8;
                const energized =
                  isElec &&
                  Boolean(
                    simState.energizedPorts?.[kA] || simState.energizedPorts?.[kB]
                  );
                const isSel = selectedConnId === conn.id;
                const pts = computeConnectionPoints(pA, pB, conn, obstacleBoxes);
                const d = pointsToSvgPath(pts);

                return (
                  <g
                    key={conn.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (wiringFrom && !running) {
                        const cStart = circuit.components.find(
                          (c) => c.id === wiringFrom.compId
                        );
                        if (
                          cStart &&
                          isElectricPort(cStart, wiringFrom.portId) === isElec
                        ) {
                          const pt = clientToSvg(e.clientX, e.clientY);
                          const jType: ComponentType = isElec
                            ? 'elec-junction'
                            : 'pneumatic-tee';
                          const stamp = Date.now().toString(36);
                          const jId = `${jType}-${stamp}`;
                          const jComp: CircuitComponent = {
                            id: jId,
                            type: jType,
                            label: isElec ? 'J' : 'T',
                            x: snap(pt.x),
                            y: snap(pt.y),
                            config: {},
                          };
                          commitCircuit((c) => ({
                            ...c,
                            components: [...c.components, jComp],
                            connections: [
                              ...c.connections.filter((cn) => cn.id !== conn.id),
                              {
                                id: `conn-${stamp}-a`,
                                fromComp: conn.fromComp,
                                fromPort: conn.fromPort,
                                toComp: jId,
                                toPort: 'p',
                              },
                              {
                                id: `conn-${stamp}-b`,
                                fromComp: jId,
                                fromPort: 'p',
                                toComp: conn.toComp,
                                toPort: conn.toPort,
                              },
                              {
                                id: `conn-${stamp}-c`,
                                fromComp: wiringFrom.compId,
                                fromPort: wiringFrom.portId,
                                toComp: jId,
                                toPort: 'p',
                              },
                            ],
                          }));
                          setWiringFrom(null);
                          setSelectedCompId(jId);
                          setSelectedConnId(null);
                          return;
                        }
                      }
                      setSelectedConnId(conn.id);
                      setSelectedCompIds([]);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (running) return;
                      const pt = clientToSvg(e.clientX, e.clientY);
                      const snappedPt = { x: snap(pt.x), y: snap(pt.y) };
                      commitCircuit((c) => ({
                        ...c,
                        connections: c.connections.map((cn) => {
                          if (cn.id !== conn.id) return cn;
                          const nextWps = insertWaypointAtPoint(
                            pA,
                            pB,
                            cn.waypoints,
                            snappedPt
                          );
                          return { ...cn, midOffset: undefined, waypoints: nextWps };
                        }),
                      }));
                      setSelectedConnId(conn.id);
                      setSelectedCompIds([]);
                    }}
                  >
                    <path d={d} className="pipe-hit">
                      <title>
                        {isElec
                          ? `Wire (${cFrom.label}:${conn.fromPort} ↔ ${cTo.label}:${conn.toPort}): ${
                              energized ? '24V DC' : '0V / Open'
                            }`
                          : `Pipe (${cFrom.label}:${conn.fromPort} ↔ ${cTo.label}:${conn.toPort}): ${maxP.toFixed(
                              2
                            )} bar${hasFlow ? ` (ΔP ${Math.abs(dp).toFixed(2)} bar)` : ''}`}
                      </title>
                    </path>
                    <path
                      d={d}
                      className={`${isElec ? 'wire' : 'pipe'} ${
                        pressurized ? 'is-pressurized' : ''
                      } ${energized ? 'is-energized' : ''} ${
                        isSel ? 'is-selected' : ''
                      } ${conn.faultLeak ? 'is-fault-leak' : ''}`}
                    />
                    {hasFlow && (
                      <path
                        d={d}
                        className={`pipe-flow ${dp < 0 ? 'is-reverse' : ''}`}
                      />
                    )}
                    {/* Draggable interior segment handles */}
                    {!running &&
                      isSel &&
                      pts.length >= 4 &&
                      pts.slice(1, -2).map((segA, idx) => {
                        const segB = pts[idx + 2];
                        const len = Math.hypot(segB.x - segA.x, segB.y - segA.y);
                        if (len < 22) return null;
                        const isHoriz = Math.abs(segA.y - segB.y) < 0.5;
                        const sx = (segA.x + segB.x) / 2;
                        const sy = (segA.y + segB.y) / 2;
                        const baseCorners = pts.slice(1, -1).map((p) => ({ ...p }));
                        return (
                          <rect
                            key={`seg-${idx}`}
                            x={sx - 4.5}
                            y={sy - 4.5}
                            width={9}
                            height={9}
                            rx={1.5}
                            className={`wire-seg-handle ${isHoriz ? 'is-ns' : 'is-ew'}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              wireDragRef.current = {
                                mode: 'segment',
                                connId: conn.id,
                                segCornerIdxA: idx,
                                segCornerIdxB: idx + 1,
                                isHoriz,
                                baseCorners,
                                startSnapshot: structuredClone(circuitRef.current),
                                moved: false,
                              };
                            }}
                          >
                            <title>
                              Drag {isHoriz ? 'vertically' : 'horizontally'} to route • Double-click pipe to add waypoint
                            </title>
                          </rect>
                        );
                      })}
                    {/* Draggable manual waypoint handles */}
                    {!running &&
                      isSel &&
                      conn.waypoints?.map((wp, wpIdx) => (
                        <circle
                          key={`wp-${wpIdx}`}
                          cx={wp.x}
                          cy={wp.y}
                          r={5}
                          className="wire-handle"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            wireDragRef.current = {
                              mode: 'waypoint',
                              connId: conn.id,
                              wpIdx,
                              startSnapshot: structuredClone(circuitRef.current),
                              moved: false,
                            };
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            commitCircuit((c) => ({
                              ...c,
                              connections: c.connections.map((cn) => {
                                if (cn.id !== conn.id || !cn.waypoints) return cn;
                                const nextWps = cn.waypoints.filter(
                                  (_, i) => i !== wpIdx
                                );
                                return {
                                  ...cn,
                                  waypoints: nextWps.length > 0 ? nextWps : undefined,
                                };
                              }),
                            }));
                          }}
                        >
                          <title>Drag waypoint • Double-click to remove</title>
                        </circle>
                      ))}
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
                  selected={selectedCompIds.includes(comp.id)}
                  wiringFrom={wiringFrom}
                  running={running}
                  ladderMode={ladderMode}
                  onPointerDownBody={handlePointerDownBody}
                  onDoubleClickBody={handleDoubleClickBody}
                  onPortClick={handlePortClick}
                  onPortHover={setHoveredPort}
                  onButtonDown={handleButtonDown}
                  onButtonUp={handleButtonUp}
                />
              ))}

              {/* Marquee Box Select Rectangle */}
              {marquee && (
                <rect
                  x={Math.min(marquee.x1, marquee.x2)}
                  y={Math.min(marquee.y1, marquee.y2)}
                  width={Math.abs(marquee.x2 - marquee.x1)}
                  height={Math.abs(marquee.y2 - marquee.y1)}
                  className="marquee-box"
                />
              )}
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
          selectedCount={selectedCompIds.length}
          selectedConn={selectedConn}
          circuit={circuit}
          runtime={selectedComp ? simState.compStates[selectedComp.id] : undefined}
          portPressures={simState.portPressures}
          energizedPorts={simState.energizedPorts}
          running={running}
          onUpdate={handleUpdateComponent}
          onDuplicate={handleDuplicateComponent}
          onDelete={handleDeleteComponent}
          onDeleteSelected={handleDeleteSelected}
          onCopySelected={handleCopySelected}
          onAlignSelected={handleAlignSelected}
          onToggleManual={handleButtonDown}
          onResetCounter={handleResetCounter}
          onOpenConfigurator={(id) => setConfiguringCompId(id)}
          onResetConnRoute={(connId) =>
            commitCircuit((c) => ({
              ...c,
              connections: c.connections.map((cn) =>
                cn.id === connId
                  ? { ...cn, midOffset: undefined, waypoints: undefined }
                  : cn
              ),
            }))
          }
          onToggleConnLeak={(connId) =>
            commitCircuit((c) => ({
              ...c,
              connections: c.connections.map((cn) =>
                cn.id === connId ? { ...cn, faultLeak: !cn.faultLeak } : cn
              ),
            }))
          }
          onDeleteConn={(connId) => {
            commitCircuit((c) => ({
              ...c,
              connections: c.connections.filter((cn) => cn.id !== connId),
            }));
            setSelectedConnId(null);
          }}
        />
      </div>

      {showLabModal && (
        <ChallengesModal
          completedIds={completedChallengeIds}
          activeChallengeId={activeChallengeId}
          onStartChallenge={handleStartChallenge}
          onClose={() => setShowLabModal(false)}
        />
      )}

      {showDiagModal && (
        <DiagnosticsBomModal
          circuit={circuit}
          simState={simState}
          onSelectComponent={handleFocusComponent}
          onClose={() => setShowDiagModal(false)}
        />
      )}

      {showProjectsModal && (
        <ProjectsModal
          currentCircuit={circuit}
          onLoadProject={(loaded) => {
            commitCircuit(() => loaded);
            setSimState(createInitialSimState(loaded));
            setSelectedCompIds([]);
            setSelectedConnId(null);
            setViewBox(computeCircuitBounds(loaded, 42));
          }}
          onClose={() => setShowProjectsModal(false)}
        />
      )}

      {showCascadeModal && (
        <CascadeGeneratorModal
          onGenerate={(generated) => {
            commitCircuit(() => generated);
            setSimState(createInitialSimState(generated));
            setSelectedCompIds([]);
            setSelectedConnId(null);
            setViewBox(computeCircuitBounds(generated, 42));
            setRunning(true);
          }}
          onClose={() => setShowCascadeModal(false)}
        />
      )}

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

      {configuringComp && configuringComp.type === 'plc-s7-1200' && (
        <PlcIdeModal
          comp={configuringComp}
          runtime={simState.compStates[configuringComp.id]}
          running={running}
          onUpdateConfig={(id, patch) => handleUpdateComponent(id, patch)}
          onOpenHmi={() => {
            const id = configuringComp.id;
            setConfiguringCompId(null);
            setHmiCompId(id);
          }}
          onClose={() => setConfiguringCompId(null)}
        />
      )}

      {hmiComp && hmiComp.type === 'plc-s7-1200' && (
        <HmiPanelModal
          comp={hmiComp}
          runtime={simState.compStates[hmiComp.id]}
          running={running}
          manualSwitches={circuit.components
            .filter((c) => c.type === 'elec-switch' || c.type === 'elec-estop')
            .map((c) => ({
              id: c.id,
              label: c.label,
              pressed: Boolean(simState.compStates[c.id]?.manualPressed),
              detent: c.type === 'elec-estop' || Boolean(c.config.detent),
            }))}
          onStartSim={() => setRunning(true)}
          onHwButton={(swId, pressed) =>
            setSimState((prev) => setManualButton(prev, swId, pressed, 'left'))
          }
          onUpdateConfig={(id, patch) => handleUpdateComponent(id, patch)}
          onOpenPlcIde={() => {
            const id = hmiComp.id;
            setHmiCompId(null);
            setConfiguringCompId(id);
          }}
          onClose={() => setHmiCompId(null)}
        />
      )}
    </div>
  );
};
