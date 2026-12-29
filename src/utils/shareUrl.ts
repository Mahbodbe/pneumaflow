import { COMPONENT_SPECS } from '../engine/components';
import type { Circuit, CircuitComponent, Connection } from '../engine/types';

const HASH_PREFIX = '#circuit=';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeCircuitToHash(circuit: Circuit): string {
  const json = JSON.stringify(circuit);
  const bytes = new TextEncoder().encode(json);
  return HASH_PREFIX + bytesToBase64Url(bytes);
}

function isValidComponent(c: unknown): c is CircuitComponent {
  if (!c || typeof c !== 'object') return false;
  const obj = c as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.type === 'string' &&
    obj.type in COMPONENT_SPECS &&
    typeof obj.label === 'string' &&
    typeof obj.x === 'number' &&
    Number.isFinite(obj.x) &&
    typeof obj.y === 'number' &&
    Number.isFinite(obj.y) &&
    typeof obj.config === 'object' &&
    obj.config !== null
  );
}

function isValidConnection(cn: unknown): cn is Connection {
  if (!cn || typeof cn !== 'object') return false;
  const obj = cn as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.fromComp === 'string' &&
    typeof obj.fromPort === 'string' &&
    typeof obj.toComp === 'string' &&
    typeof obj.toPort === 'string'
  );
}

export function decodeCircuitFromHash(hash: string): Circuit | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const payload = hash.slice(HASH_PREFIX.length).trim();
  if (!payload) return null;

  try {
    const bytes = base64UrlToBytes(payload);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<Circuit>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.components) ||
      !Array.isArray(parsed.connections)
    ) {
      return null;
    }
    const components = parsed.components.filter(isValidComponent);
    const validIds = new Set(components.map((c) => c.id));
    const connections = parsed.connections.filter(
      (cn) => isValidConnection(cn) && validIds.has(cn.fromComp) && validIds.has(cn.toComp)
    );
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : 'shared-circuit',
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Shared Circuit',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      components,
      connections,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(circuit: Circuit): string {
  const hash = encodeCircuitToHash(circuit);
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${base}${hash}`;
}
