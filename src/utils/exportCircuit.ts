import { COMPONENT_SPECS } from '../engine/components';
import type { Circuit } from '../engine/types';

const STANDALONE_PRINT_CSS = `
  svg { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; background: #ffffff; }
  .grid-line { stroke: #f0f0f0; stroke-width: 0.75; }
  .pipe-hit { fill: none; stroke: transparent; }
  .pipe { fill: none; stroke: #666666; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
  .pipe.is-pressurized { stroke: #1d4ed8; stroke-width: 2.6; }
  .pipe.is-selected { stroke: #dc2626; stroke-dasharray: 5 3; }
  .wire { fill: none; stroke: #666666; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
  .wire.is-energized { stroke: #dc2626; stroke-width: 2.2; }
  .wire.is-selected { stroke: #dc2626; stroke-dasharray: 5 3; }
  .elec-rail-24 { stroke: #dc2626; stroke-width: 2; }
  .elec-tag-24 { font-size: 10px; font-weight: 700; fill: #dc2626; }
  .elec-blade-closed { stroke: #dc2626; stroke-width: 2; }
  .elec-tag-label { font-size: 11px; font-weight: 600; fill: #dc2626; }
  .elec-coil-on { fill: #fee2e2; stroke: #dc2626; stroke-width: 1.8; }
  .elec-progress-on { fill: #dc2626; }
  .estop-cap { fill: #dc2626; stroke: #141414; stroke-width: 1.2; }
  .lamp-on.lamp-green { fill: #22c55e; stroke: #15803d; }
  .lamp-on.lamp-red { fill: #ef4444; stroke: #b91c1c; }
  .lamp-on.lamp-amber { fill: #f59e0b; stroke: #b45309; }
  .lamp-on.lamp-blue { fill: #3b82f6; stroke: #1d4ed8; }
  .note-hit-box { fill: none; stroke: none; }
  .canvas-note-text { font-weight: 600; fill: #141414; }
  .wire-handle, .pipe-flow { display: none; }
  .selection-halo { display: none; }
  .iso-box { fill: #ffffff; stroke: #141414; stroke-width: 1.5; }
  .iso-box-active { fill: #eff6ff; stroke: #1d4ed8; stroke-width: 1.8; }
  .iso-box-clear { fill: none; stroke: #141414; stroke-width: 1.7; }
  .iso-stroke { stroke: #141414; stroke-width: 1.5; }
  .iso-stroke-thin { stroke: #141414; stroke-width: 1.25; }
  .iso-fill-bg { fill: #ffffff; }
  .iso-fill-accent { fill: #1d4ed8; }
  .iso-arrow { fill: #141414; }
  .iso-exhaust { fill: #5c5c5c; }
  .iso-btn { fill: #f5f5f5; stroke: #141414; stroke-width: 1.3; }
  .iso-btn.is-pressed { fill: #1d4ed8; stroke: #1d4ed8; }
  .iso-detent-dot { fill: #1d4ed8; }
  .iso-label { font-size: 11px; font-weight: 500; fill: #141414; }
  .iso-tag { font-size: 10px; font-weight: 600; fill: #1d4ed8; }
  .iso-port-num { font-size: 9px; fill: #5c5c5c; }
  .iso-logic-glyph { font-size: 14px; font-weight: 600; fill: #141414; }
  .iso-piston { fill: #141414; }
  .iso-rod { fill: #f5f5f5; stroke: #141414; stroke-width: 1.2; }
  .iso-chamber-fill { fill: #1d4ed8; }
  .iso-ruler { stroke: #dcdcdc; stroke-width: 1.25; }
  .iso-limit { font-size: 10px; font-weight: 600; fill: #5c5c5c; }
  .iso-limit.is-active { fill: #1d4ed8; }
  .iso-port { fill: #ffffff; stroke: #141414; stroke-width: 1.4; }
  .iso-port.is-pressurized { fill: #1d4ed8; stroke: #1d4ed8; }
  .iso-port.is-energized { fill: #dc2626; stroke: #dc2626; }
  .iso-enclosure { fill: none; stroke: #5c5c5c; stroke-width: 1; stroke-dasharray: 4 2; }
  .iso-gauge-needle { stroke: #1d4ed8; stroke-width: 1.6; stroke-linecap: round; }
  .conflict-badge { fill: #dc2626; }
  .conflict-text { font-size: 9px; font-weight: 700; fill: #ffffff; }
  .title-block-box { fill: #ffffff; stroke: #141414; stroke-width: 1; }
  .title-block-name { font-size: 11px; font-weight: 700; fill: #141414; }
  .title-block-sub { font-size: 8.5px; fill: #5c5c5c; }
`;

export interface CircuitBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeCircuitBounds(circuit: Circuit, padding = 54): CircuitBounds {
  if (circuit.components.length === 0) {
    return { x: 0, y: 0, w: 820, h: 520 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const comp of circuit.components) {
    const spec = COMPONENT_SPECS[comp.type];
    const isRot90 = comp.rotation === 90 || comp.rotation === 270;
    const halfW = (isRot90 ? spec.height : spec.width) / 2 + 28;
    const halfH = (isRot90 ? spec.width : spec.height) / 2 + 28;
    minX = Math.min(minX, comp.x - halfW);
    maxX = Math.max(maxX, comp.x + halfW);
    minY = Math.min(minY, comp.y - halfH);
    maxY = Math.max(maxY, comp.y + halfH);
  }

  const x = Math.floor(minX - padding);
  const y = Math.floor(minY - padding);
  const w = Math.max(460, Math.ceil(maxX - minX + padding * 2));
  const h = Math.max(300, Math.ceil(maxY - minY + padding * 2 + 34));
  return { x, y, w, h };
}

export function buildStandaloneSvgString(
  svgEl: SVGSVGElement,
  circuit: Circuit
): { xml: string; bounds: CircuitBounds } {
  const bounds = computeCircuitBounds(circuit);
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
  clone.setAttribute('width', String(bounds.w));
  clone.setAttribute('height', String(bounds.h));

  // Remove interactive grid background rect & inject crisp white background
  const firstRect = clone.querySelector('rect[fill^="url(#pf-grid)"]');
  if (firstRect) firstRect.remove();

  const svgNS = 'http://www.w3.org/2000/svg';
  const styleEl = document.createElementNS(svgNS, 'style');
  styleEl.textContent = STANDALONE_PRINT_CSS;
  clone.insertBefore(styleEl, clone.firstChild);

  const bgRect = document.createElementNS(svgNS, 'rect');
  bgRect.setAttribute('x', String(bounds.x));
  bgRect.setAttribute('y', String(bounds.y));
  bgRect.setAttribute('width', String(bounds.w));
  bgRect.setAttribute('height', String(bounds.h));
  bgRect.setAttribute('fill', '#ffffff');
  clone.insertBefore(bgRect, styleEl.nextSibling);

  // Engineering Title Block (bottom-right)
  const tbW = Math.min(270, bounds.w - 24);
  const tbH = 34;
  const tbX = bounds.x + bounds.w - tbW - 12;
  const tbY = bounds.y + bounds.h - tbH - 10;

  const tbGroup = document.createElementNS(svgNS, 'g');
  const tbRect = document.createElementNS(svgNS, 'rect');
  tbRect.setAttribute('x', String(tbX));
  tbRect.setAttribute('y', String(tbY));
  tbRect.setAttribute('width', String(tbW));
  tbRect.setAttribute('height', String(tbH));
  tbRect.setAttribute('rx', '2');
  tbRect.setAttribute('class', 'title-block-box');
  tbGroup.appendChild(tbRect);

  const titleText = document.createElementNS(svgNS, 'text');
  titleText.setAttribute('x', String(tbX + 8));
  titleText.setAttribute('y', String(tbY + 14));
  titleText.setAttribute('class', 'title-block-name');
  titleText.textContent = circuit.name || 'PneumaFlow Schematic';
  tbGroup.appendChild(titleText);

  const subText = document.createElementNS(svgNS, 'text');
  subText.setAttribute('x', String(tbX + 8));
  subText.setAttribute('y', String(tbY + 27));
  subText.setAttribute('class', 'title-block-sub');
  subText.textContent = 'PneumaFlow • ISO 1219-1 / IEC 60617';
  tbGroup.appendChild(subText);

  clone.appendChild(tbGroup);

  const xml = new XMLSerializer().serializeToString(clone);
  return { xml, bounds };
}

export function downloadStandaloneSvg(svgEl: SVGSVGElement, circuit: Circuit): void {
  const { xml } = buildStandaloneSvgString(svgEl, circuit);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${circuit.id || 'pneumaflow-circuit'}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadHighResPng(
  svgEl: SVGSVGElement,
  circuit: Circuit,
  scale = 3
): Promise<void> {
  const { xml, bounds } = buildStandaloneSvgString(svgEl, circuit);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render SVG to PNG'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bounds.w * scale);
    canvas.height = Math.round(bounds.h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, bounds.w, bounds.h);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) return;
    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${circuit.id || 'pneumaflow-circuit'}.png`;
    a.click();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
