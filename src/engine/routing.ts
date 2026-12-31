import { getPlcModelSpec } from './plcEngine';
import type { CircuitComponent, Connection } from './types';
import { isDirectionalValve } from './valveConfig';

export interface Point2D {
  x: number;
  y: number;
}

export interface RectBox {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Conservative bounding box around a component body used by orthogonal
 * auto-routing to avoid drawing pipes/wires directly across symbols.
 */
export function getComponentObstacleBox(comp: CircuitComponent): RectBox | null {
  if (
    comp.type === 'pneumatic-tee' ||
    comp.type === 'elec-junction' ||
    comp.type === 'text-note'
  ) {
    return null;
  }

  let hw = 24;
  let hh = 20;

  if (comp.type === 'cylinder-da') {
    hw = 58;
    hh = 24;
  } else if (isDirectionalValve(comp.type)) {
    hw = comp.config.valveBody === '5/3' ? 56 : 42;
    hh = 20;
  } else if (comp.type === 'air-source' || comp.type === 'elec-24v' || comp.type === 'elec-0v') {
    hw = 16;
    hh = 14;
  } else if (comp.type === 'grafcet-step' || comp.type === 'grafcet-action') {
    hw = 28;
    hh = 20;
  } else if (comp.type === 'plc-s7-1200') {
    const spec = getPlcModelSpec(comp.config.plcProgram?.model);
    hw = spec.width / 2;
    hh = spec.height / 2;
  }

  const rot = comp.rotation ?? 0;
  if (rot === 90 || rot === 270) {
    const tmp = hw;
    hw = hh;
    hh = tmp;
  }

  return {
    id: comp.id,
    x1: comp.x - hw,
    y1: comp.y - hh,
    x2: comp.x + hw,
    y2: comp.y + hh,
  };
}

function segmentIntersectsRect(a: Point2D, b: Point2D, r: RectBox): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);

  // Strictly interior intersection (ignore grazing the outer border by 2px)
  const pad = 2;
  if (maxX <= r.x1 + pad || minX >= r.x2 - pad) return false;
  if (maxY <= r.y1 + pad || minY >= r.y2 - pad) return false;
  return true;
}

export function simplifyOrthogonalPoints(pts: Point2D[]): Point2D[] {
  if (pts.length <= 2) return pts;
  const dedup: Point2D[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 0.5) {
      dedup.push(pts[i]);
    }
  }
  if (dedup.length <= 2) return dedup;

  const out: Point2D[] = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const p0 = out[out.length - 1];
    const p1 = dedup[i];
    const p2 = dedup[i + 1];
    const sameX = Math.abs(p0.x - p1.x) < 0.5 && Math.abs(p1.x - p2.x) < 0.5;
    const sameY = Math.abs(p0.y - p1.y) < 0.5 && Math.abs(p1.y - p2.y) < 0.5;
    if (!sameX && !sameY) {
      out.push(p1);
    }
  }
  out.push(dedup[dedup.length - 1]);
  return out;
}

function scorePolyline(pts: Point2D[], obstacles: RectBox[], bias = 0): number {
  let hits = 0;
  let length = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    length += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    for (const r of obstacles) {
      if (segmentIntersectsRect(a, b, r)) {
        hits += 1;
      }
    }
  }
  const bends = Math.max(0, pts.length - 2);
  return hits * 10000 + bends * 18 + length + bias;
}

/**
 * Connects a sequence of anchor points using orthogonal Manhattan elbows.
 */
function buildManualOrthogonalPolyline(a: Point2D, b: Point2D, waypoints: Point2D[]): Point2D[] {
  const anchors = [a, ...waypoints, b];
  const pts: Point2D[] = [a];
  for (let i = 0; i < anchors.length - 1; i++) {
    const p = anchors[i];
    const q = anchors[i + 1];
    if (Math.abs(p.x - q.x) < 0.5 || Math.abs(p.y - q.y) < 0.5) {
      pts.push(q);
    } else {
      // Choose elbow orientation that continues cleanly from the previous segment
      const prev = pts.length >= 2 ? pts[pts.length - 2] : null;
      const prevWasVert = prev ? Math.abs(prev.x - p.x) < 0.5 : false;
      if (prevWasVert) {
        // Horizontal first, then vertical
        pts.push({ x: q.x, y: p.y });
      } else {
        // Vertical first, then horizontal
        pts.push({ x: p.x, y: q.y });
      }
      pts.push(q);
    }
  }
  return simplifyOrthogonalPoints(pts);
}

/**
 * Computes the rendered orthogonal polyline for a connection.
 * Respects manual `waypoints`, legacy `midOffset`, and otherwise runs
 * obstacle-avoiding orthogonal auto-routing.
 */
export function computeConnectionPoints(
  a: Point2D,
  b: Point2D,
  conn: Pick<Connection, 'fromComp' | 'toComp' | 'midOffset' | 'waypoints'>,
  allObstacles: RectBox[]
): Point2D[] {
  if (conn.waypoints && conn.waypoints.length > 0) {
    return buildManualOrthogonalPolyline(a, b, conn.waypoints);
  }

  const baseMidY = (a.y + b.y) / 2;
  if (conn.midOffset && Math.abs(conn.midOffset) > 0.5) {
    const midY = baseMidY + conn.midOffset;
    return simplifyOrthogonalPoints([
      a,
      { x: a.x, y: midY },
      { x: b.x, y: midY },
      b,
    ]);
  }

  const obstacles = allObstacles.filter(
    (r) => r.id !== conn.fromComp && r.id !== conn.toComp
  );

  const midX = (a.x + b.x) / 2;
  const candidates: Array<{ pts: Point2D[]; bias: number }> = [
    // Classic vertical-first Z route (preferred default for schematics)
    {
      pts: simplifyOrthogonalPoints([a, { x: a.x, y: baseMidY }, { x: b.x, y: baseMidY }, b]),
      bias: 0,
    },
    // Horizontal-first Z route
    {
      pts: simplifyOrthogonalPoints([a, { x: midX, y: a.y }, { x: midX, y: b.y }, b]),
      bias: 12,
    },
    // L-shapes
    {
      pts: simplifyOrthogonalPoints([a, { x: a.x, y: b.y }, b]),
      bias: 8,
    },
    {
      pts: simplifyOrthogonalPoints([a, { x: b.x, y: a.y }, b]),
      bias: 10,
    },
  ];

  // Check if default route hits any obstacles; if so, generate clean detours around them
  const defaultScore = scorePolyline(candidates[0].pts, obstacles, 0);
  if (defaultScore >= 10000) {
    const margin = 16;
    const minX = Math.min(a.x, b.x) - 40;
    const maxX = Math.max(a.x, b.x) + 40;
    const minY = Math.min(a.y, b.y) - 40;
    const maxY = Math.max(a.y, b.y) + 40;

    const relevant = obstacles.filter(
      (r) => r.x2 >= minX && r.x1 <= maxX && r.y2 >= minY && r.y1 <= maxY
    );

    const detourYs = new Set<number>();
    const detourXs = new Set<number>();
    for (const r of relevant) {
      detourYs.add(Math.round((r.y1 - margin) / 10) * 10);
      detourYs.add(Math.round((r.y2 + margin) / 10) * 10);
      detourXs.add(Math.round((r.x1 - margin) / 10) * 10);
      detourXs.add(Math.round((r.x2 + margin) / 10) * 10);
    }

    for (const dy of detourYs) {
      candidates.push({
        pts: simplifyOrthogonalPoints([a, { x: a.x, y: dy }, { x: b.x, y: dy }, b]),
        bias: 14,
      });
    }
    for (const dx of detourXs) {
      candidates.push({
        pts: simplifyOrthogonalPoints([a, { x: dx, y: a.y }, { x: dx, y: b.y }, b]),
        bias: 16,
      });
    }
  }

  let bestPts = candidates[0].pts;
  let bestScore = Infinity;
  for (const cand of candidates) {
    const s = scorePolyline(cand.pts, obstacles, cand.bias);
    if (s < bestScore) {
      bestScore = s;
      bestPts = cand.pts;
    }
  }
  return bestPts;
}

export function pointsToSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x} ${pts[i].y}`;
  }
  return d;
}

function distToSegmentSq(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return (p.x - projX) ** 2 + (p.y - projY) ** 2;
}

/**
 * Inserts a new waypoint into a connection's manual waypoint list at the
 * closest segment along its current rendered polyline.
 */
export function insertWaypointAtPoint(
  a: Point2D,
  b: Point2D,
  existingWaypoints: Point2D[] | undefined,
  clickPt: Point2D
): Point2D[] {
  const wps = existingWaypoints ? existingWaypoints.map((w) => ({ ...w })) : [];
  if (wps.length === 0) {
    return [clickPt];
  }
  const anchors = [a, ...wps, b];
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < anchors.length - 1; i++) {
    const d = distToSegmentSq(clickPt, anchors[i], anchors[i + 1]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  wps.splice(bestIdx, 0, clickPt);
  return wps;
}
