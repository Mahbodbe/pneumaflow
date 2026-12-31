import React, { useEffect, useRef, useState } from 'react';
import type {
  CircuitComponent,
  ComponentConfig,
  ComponentRuntimeState,
} from '../engine/types';
import { HmiPanelModal } from './HmiPanelModal';

export const HMI_CHANNEL_NAME = 'pneumaflow-hmi-sync';

export interface HmiHwSwitchInfo {
  id: string;
  label: string;
  pressed: boolean;
  detent: boolean;
}

export type HmiChannelMessage =
  | { type: 'hmi-hello'; compId: string }
  | { type: 'hmi-start-sim' }
  | { type: 'hmi-hw-button'; compId: string; pressed: boolean; toggle?: boolean }
  | {
      type: 'hmi-update-config';
      compId: string;
      patch: { config: Partial<ComponentConfig> };
    }
  | {
      type: 'plc-state';
      compId: string;
      comp: CircuitComponent;
      runtime?: ComponentRuntimeState;
      running: boolean;
      manualSwitches: HmiHwSwitchInfo[];
    };

interface StandaloneHmiTabProps {
  compId: string;
}

export const StandaloneHmiTab: React.FC<StandaloneHmiTabProps> = ({ compId }) => {
  const [comp, setComp] = useState<CircuitComponent | null>(null);
  const [runtime, setRuntime] = useState<ComponentRuntimeState | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [manualSwitches, setManualSwitches] = useState<HmiHwSwitchInfo[]>([]);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    document.title = 'SIMATIC HMI — KTP700 Basic PN';
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(HMI_CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (ev: MessageEvent<HmiChannelMessage>) => {
      const msg = ev.data;
      if (msg?.type === 'plc-state' && (!compId || msg.compId === compId)) {
        setComp(msg.comp);
        setRuntime(msg.runtime);
        setRunning(msg.running);
        setManualSwitches(msg.manualSwitches ?? []);
      }
    };

    const ping = () => ch.postMessage({ type: 'hmi-hello', compId } satisfies HmiChannelMessage);
    ping();
    const timer = window.setInterval(ping, 1200);

    return () => {
      window.clearInterval(timer);
      ch.close();
      channelRef.current = null;
    };
  }, [compId]);

  if (!comp) {
    return (
      <div className="hmi-standalone-page">
        <div className="hmi-bezel hmi-standalone-bezel">
          <div className="hmi-bezel-top">
            <span className="hmi-brand">SIMATIC HMI</span>
            <span className="hmi-model">KTP700 Basic PN</span>
            <span className="hmi-conn-pill">○ SEARCHING PROFINET…</span>
          </div>
          <div className="hmi-screen" style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
            Waiting for connection from the main PneumaFlow tab…
            <br />
            Keep your PneumaFlow schematic tab open in the same browser.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hmi-standalone-page">
      <HmiPanelModal
        comp={comp}
        runtime={runtime}
        running={running}
        manualSwitches={manualSwitches}
        standalone
        onStartSim={() =>
          channelRef.current?.postMessage({ type: 'hmi-start-sim' } satisfies HmiChannelMessage)
        }
        onHwButton={(swId, pressed, toggle) =>
          channelRef.current?.postMessage({
            type: 'hmi-hw-button',
            compId: swId,
            pressed,
            toggle,
          } satisfies HmiChannelMessage)
        }
        onUpdateConfig={(id, patch) =>
          channelRef.current?.postMessage({
            type: 'hmi-update-config',
            compId: id,
            patch,
          } satisfies HmiChannelMessage)
        }
        onOpenPlcIde={() => {
          window.opener?.focus?.();
        }}
        onClose={() => window.close()}
      />
    </div>
  );
};
