import React from 'react';
import type { ComponentType } from '../engine/types';

interface PaletteIconProps {
  type: ComponentType;
}

export const PaletteIcon: React.FC<PaletteIconProps> = ({ type }) => {
  return (
    <svg
      viewBox="0 0 36 24"
      className="palette-icon"
      aria-hidden="true"
    >
      {type === 'air-source' && (
        <g>
          <line x1="18" y1="3" x2="18" y2="8" className="iso-stroke" />
          <polygon points="18,8 10,20 26,20" className="iso-stroke iso-fill-accent" />
        </g>
      )}

      {type === 'valve-32' && (
        <g>
          <rect x="7" y="5" width="11" height="14" className="iso-box" />
          <rect x="18" y="5" width="11" height="14" className="iso-box" />
          <line x1="12.5" y1="16" x2="12.5" y2="8" className="iso-stroke-thin" />
          <line x1="23.5" y1="8" x2="23.5" y2="16" className="iso-stroke-thin" />
          <line x1="2" y1="12" x2="7" y2="12" className="iso-stroke-thin" />
          <polyline points="29,12 31,9 33,15 35,12" className="iso-stroke-thin" fill="none" />
        </g>
      )}

      {type === 'valve-52' && (
        <g>
          <rect x="6" y="5" width="12" height="14" className="iso-box" />
          <rect x="18" y="5" width="12" height="14" className="iso-box" />
          <line x1="10" y1="16" x2="14" y2="8" className="iso-stroke-thin" />
          <line x1="22" y1="16" x2="26" y2="8" className="iso-stroke-thin" />
          <polygon points="6,9 2,12 6,15" className="iso-stroke-thin iso-fill-bg" />
          <polygon points="30,9 34,12 30,15" className="iso-stroke-thin iso-fill-bg" />
        </g>
      )}

      {type === 'flow-control' && (
        <g>
          <rect x="7" y="3" width="22" height="18" rx="2" className="iso-box" />
          <line x1="13" y1="5" x2="13" y2="19" className="iso-stroke-thin" />
          <path d="M 11,8 Q 13,12 11,16" className="iso-stroke-thin" fill="none" />
          <path d="M 15,8 Q 13,12 15,16" className="iso-stroke-thin" fill="none" />
          <line x1="23" y1="5" x2="23" y2="19" className="iso-stroke-thin" />
          <circle cx="23" cy="12" r="2.5" className="iso-stroke-thin iso-fill-bg" />
        </g>
      )}

      {type === 'quick-exhaust' && (
        <g>
          <rect x="7" y="4" width="22" height="16" rx="2" className="iso-box" />
          <line x1="3" y1="12" x2="12" y2="12" className="iso-stroke-thin" />
          <line x1="18" y1="2" x2="18" y2="10" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="2.8" className="iso-stroke-thin iso-fill-bg" />
          <polygon points="18,20 15,23 21,23" className="iso-exhaust" />
        </g>
      )}

      {type === 'sequence-valve' && (
        <g>
          <rect x="3" y="3" width="30" height="18" rx="2" className="iso-enclosure" />
          <line x1="4" y1="12" x2="12" y2="12" className="iso-stroke-thin" />
          <rect x="12" y="6" width="8" height="12" className="iso-box" />
          <rect x="20" y="6" width="8" height="12" className="iso-box" />
          <line x1="29" y1="16" x2="33" y2="8" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'time-delay' && (
        <g>
          <rect x="3" y="3" width="30" height="18" rx="2" className="iso-enclosure" />
          <rect x="6" y="7" width="8" height="10" rx="3" className="iso-box" />
          <rect x="17" y="6" width="7" height="12" className="iso-box" />
          <rect x="24" y="6" width="7" height="12" className="iso-box" />
        </g>
      )}

      {type === 'shuttle-or' && (
        <g>
          <rect x="7" y="5" width="22" height="14" rx="2" className="iso-box" />
          <line x1="3" y1="12" x2="7" y2="12" className="iso-stroke-thin" />
          <line x1="29" y1="12" x2="33" y2="12" className="iso-stroke-thin" />
          <line x1="18" y1="2" x2="18" y2="5" className="iso-stroke-thin" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">≥1</text>
        </g>
      )}

      {type === 'twin-and' && (
        <g>
          <rect x="7" y="5" width="22" height="14" rx="2" className="iso-box" />
          <line x1="3" y1="12" x2="7" y2="12" className="iso-stroke-thin" />
          <line x1="29" y1="12" x2="33" y2="12" className="iso-stroke-thin" />
          <line x1="18" y1="2" x2="18" y2="5" className="iso-stroke-thin" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">&amp;</text>
        </g>
      )}

      {type === 'pressure-gauge' && (
        <g>
          <circle cx="18" cy="11" r="8" className="iso-box" />
          <line x1="18" y1="11" x2="22" y2="7" className="iso-gauge-needle" />
          <line x1="18" y1="19" x2="18" y2="23" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'cylinder-da' && (
        <g>
          <rect x="3" y="6" width="21" height="12" className="iso-box-clear" />
          <rect x="7" y="6.5" width="3.5" height="11" className="iso-piston" />
          <rect x="10.5" y="10.2" width="22" height="3.6" className="iso-rod" />
          <line x1="6" y1="18" x2="6" y2="22" className="iso-stroke-thin" />
          <line x1="21" y1="18" x2="21" y2="22" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'elec-24v' && (
        <g>
          <line x1="8" y1="10" x2="28" y2="10" className="elec-rail-24" />
          <line x1="18" y1="10" x2="18" y2="21" className="elec-rail-24" />
          <text x="18" y="7" textAnchor="middle" className="palette-glyph-elec">+24V</text>
        </g>
      )}

      {type === 'elec-0v' && (
        <g>
          <line x1="18" y1="3" x2="18" y2="13" className="iso-stroke" />
          <line x1="8" y1="13" x2="28" y2="13" className="iso-stroke" />
          <text x="18" y="22" textAnchor="middle" className="palette-glyph">0V</text>
        </g>
      )}

      {type === 'elec-switch' && (
        <g>
          <line x1="20" y1="2" x2="20" y2="7" className="iso-stroke" />
          <line x1="20" y1="17" x2="20" y2="22" className="iso-stroke" />
          <line x1="20" y1="17" x2="15" y2="7" className="iso-stroke" />
          <line x1="9" y1="12" x2="17" y2="12" className="iso-stroke-thin" strokeDasharray="2 1" />
          <line x1="9" y1="8" x2="9" y2="16" className="iso-stroke" />
        </g>
      )}

      {type === 'elec-contact' && (
        <g>
          <line x1="16" y1="2" x2="16" y2="7" className="iso-stroke" />
          <line x1="16" y1="17" x2="16" y2="22" className="iso-stroke" />
          <line x1="16" y1="17" x2="11" y2="7" className="elec-blade-closed" />
          <text x="22" y="15" className="palette-glyph-elec">K1</text>
        </g>
      )}

      {type === 'elec-relay' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="6" className="iso-stroke" />
          <line x1="18" y1="18" x2="18" y2="22" className="iso-stroke" />
          <rect x="8" y="6" width="20" height="12" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">K1</text>
        </g>
      )}

      {type === 'elec-solenoid' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="6" className="iso-stroke" />
          <line x1="18" y1="18" x2="18" y2="22" className="iso-stroke" />
          <rect x="8" y="6" width="20" height="12" className="iso-box" />
          <line x1="11" y1="18" x2="16" y2="6" className="iso-stroke-thin" />
          <text x="21" y="15" textAnchor="middle" className="palette-glyph">Y1</text>
        </g>
      )}

      {type === 'elec-timer' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="6" className="iso-stroke" />
          <line x1="18" y1="18" x2="18" y2="22" className="iso-stroke" />
          <rect x="6" y="6" width="24" height="12" className="iso-box" />
          <line x1="12" y1="6" x2="12" y2="18" className="iso-stroke-thin" />
          <line x1="6" y1="6" x2="12" y2="18" className="iso-stroke-thin" />
          <line x1="12" y1="6" x2="6" y2="18" className="iso-stroke-thin" />
          <text x="21" y="15" textAnchor="middle" className="palette-glyph">T1</text>
        </g>
      )}

      {type === 'elec-counter' && (
        <g>
          <line x1="12" y1="2" x2="12" y2="6" className="iso-stroke" />
          <line x1="24" y1="2" x2="24" y2="6" className="iso-stroke" />
          <line x1="18" y1="18" x2="18" y2="22" className="iso-stroke" />
          <rect x="6" y="6" width="24" height="12" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">C1</text>
        </g>
      )}

      {type === 'elec-estop' && (
        <g>
          <line x1="22" y1="2" x2="22" y2="7" className="iso-stroke" />
          <line x1="22" y1="17" x2="22" y2="22" className="iso-stroke" />
          <line x1="22" y1="17" x2="24" y2="7" className="elec-blade-closed" />
          <line x1="13" y1="12" x2="21" y2="12" className="iso-stroke-thin" strokeDasharray="2 1" />
          <path d="M 13,6 A 6,6 0 0,0 13,18 Z" className="estop-cap" />
        </g>
      )}

      {type === 'elec-lamp' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="5" className="iso-stroke" />
          <line x1="18" y1="19" x2="18" y2="22" className="iso-stroke" />
          <circle cx="18" cy="12" r="7" className="iso-box" />
          <line x1="13" y1="7" x2="23" y2="17" className="iso-stroke-thin" />
          <line x1="23" y1="7" x2="13" y2="17" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'pneumatic-tee' && (
        <g>
          <line x1="4" y1="12" x2="32" y2="12" className="iso-stroke" />
          <line x1="18" y1="12" x2="18" y2="22" className="iso-stroke" />
          <circle cx="18" cy="12" r="3.5" className="iso-fill-solid" />
        </g>
      )}

      {type === 'elec-junction' && (
        <g>
          <line x1="4" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
          <line x1="18" y1="12" x2="18" y2="22" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="3.2" className="iso-fill-solid" />
        </g>
      )}

      {type === 'elec-pressure-switch' && (
        <g>
          <line x1="2" y1="12" x2="10" y2="12" className="iso-stroke-thin" />
          <rect x="10" y="5" width="16" height="14" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">P/E</text>
        </g>
      )}

      {type === 'elec-voltmeter' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="5" className="iso-stroke-thin" />
          <line x1="18" y1="19" x2="18" y2="22" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="7" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">V</text>
        </g>
      )}

      {type === 'elec-ammeter' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="5" className="iso-stroke-thin" />
          <line x1="18" y1="19" x2="18" y2="22" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="7" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">A</text>
        </g>
      )}

      {type === 'grafcet-step' && (
        <g>
          <rect x="10" y="4" width="16" height="16" className="iso-box" />
          <rect x="12.5" y="6.5" width="11" height="11" className="iso-stroke-thin" fill="none" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">S</text>
        </g>
      )}

      {type === 'grafcet-transition' && (
        <g>
          <line x1="18" y1="3" x2="18" y2="21" className="iso-stroke-thin" />
          <line x1="10" y1="12" x2="26" y2="12" className="iso-stroke" />
        </g>
      )}

      {type === 'grafcet-action' && (
        <g>
          <line x1="3" y1="12" x2="9" y2="12" className="iso-stroke-thin" />
          <rect x="9" y="6" width="22" height="12" className="iso-box" />
          <text x="20" y="15" textAnchor="middle" className="palette-glyph">Y1</text>
        </g>
      )}

      {type === 'text-note' && (
        <g>
          <rect x="5" y="4" width="26" height="16" rx="2" className="iso-enclosure" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">Abc</text>
        </g>
      )}

      {type === 'air-frl' && (
        <g>
          <line x1="2" y1="12" x2="7" y2="12" className="iso-stroke-thin" />
          <line x1="29" y1="12" x2="34" y2="12" className="iso-stroke-thin" />
          <rect x="7" y="5" width="22" height="14" className="iso-box" />
          <line x1="12" y1="5" x2="12" y2="19" className="iso-stroke-thin" strokeDasharray="2 1" />
          <circle cx="19" cy="12" r="3.5" className="iso-stroke-thin iso-fill-bg" />
        </g>
      )}

      {type === 'pressure-regulator' && (
        <g>
          <line x1="3" y1="12" x2="10" y2="12" className="iso-stroke-thin" />
          <line x1="26" y1="12" x2="33" y2="12" className="iso-stroke-thin" />
          <rect x="10" y="5" width="16" height="14" className="iso-box" />
          <line x1="12" y1="12" x2="23" y2="12" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'air-reservoir' && (
        <g>
          <rect x="11" y="3" width="14" height="16" rx="6" className="iso-box" />
          <line x1="18" y1="19" x2="18" y2="23" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'throttle-valve' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="22" className="iso-stroke-thin" />
          <path d="M 13,7 Q 18,12 13,17" className="iso-stroke-thin" fill="none" />
          <path d="M 23,7 Q 18,12 23,17" className="iso-stroke-thin" fill="none" />
        </g>
      )}

      {type === 'check-valve' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="22" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="3.5" className="iso-stroke-thin iso-fill-bg" />
          <polyline points="13,15 18,10 23,15" className="iso-stroke-thin" fill="none" />
        </g>
      )}

      {type === 'flow-meter' && (
        <g>
          <line x1="4" y1="12" x2="10" y2="12" className="iso-stroke-thin" />
          <line x1="26" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
          <circle cx="18" cy="12" r="8" className="iso-box" />
          <path d="M 15,7 Q 18,12 15,17" className="iso-stroke-thin" fill="none" />
          <path d="M 21,7 Q 18,12 21,17" className="iso-stroke-thin" fill="none" />
        </g>
      )}

      {type === 'air-motor' && (
        <g>
          <circle cx="18" cy="11" r="8" className="iso-box" />
          <polygon points="11,8 15,11 11,14" className="iso-arrow" />
          <polygon points="25,8 21,11 25,14" className="iso-arrow" />
        </g>
      )}

      {type === 'vacuum-gen' && (
        <g>
          <rect x="8" y="3" width="20" height="10" className="iso-box" />
          <line x1="18" y1="13" x2="18" y2="17" className="iso-stroke-thin" />
          <path d="M 11,22 L 15,17 L 21,17 L 25,22 Z" className="iso-box" />
        </g>
      )}

      {type === 'elec-changeover' && (
        <g>
          <line x1="18" y1="2" x2="18" y2="8" className="iso-stroke" />
          <line x1="12" y1="16" x2="12" y2="22" className="iso-stroke" />
          <line x1="24" y1="16" x2="24" y2="22" className="iso-stroke" />
          <line x1="18" y1="8" x2="13" y2="16" className="elec-blade-closed" />
        </g>
      )}

      {type === 'elec-proximity' && (
        <g>
          <rect x="7" y="5" width="22" height="14" className="iso-box" />
          <polygon points="18,7 21,10 18,13 15,10" className="iso-stroke-thin iso-fill-bg" />
          <line x1="18" y1="19" x2="18" y2="23" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'elec-buzzer' && (
        <g>
          <line x1="16" y1="2" x2="16" y2="7" className="iso-stroke" />
          <line x1="16" y1="17" x2="16" y2="22" className="iso-stroke" />
          <path d="M 12,8 L 17,8 L 24,4 L 24,20 L 17,16 L 12,16 Z" className="iso-box" />
        </g>
      )}

      {type === 'logic-gate' && (
        <g>
          <line x1="4" y1="8" x2="10" y2="8" className="iso-stroke-thin" />
          <line x1="4" y1="16" x2="10" y2="16" className="iso-stroke-thin" />
          <line x1="26" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
          <rect x="10" y="4" width="16" height="16" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">&amp;</text>
        </g>
      )}

      {type === 'logic-rs' && (
        <g>
          <line x1="4" y1="8" x2="10" y2="8" className="iso-stroke-thin" />
          <line x1="4" y1="16" x2="10" y2="16" className="iso-stroke-thin" />
          <line x1="26" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
          <rect x="10" y="4" width="16" height="16" className="iso-box" />
          <text x="18" y="15" textAnchor="middle" className="palette-glyph">RS</text>
        </g>
      )}

      {type === 'logic-clock' && (
        <g>
          <line x1="26" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
          <rect x="6" y="4" width="20" height="16" className="iso-box" />
          <polyline points="9,15 9,9 14,9 14,15 19,15 19,9 23,9" className="iso-stroke-thin" fill="none" />
        </g>
      )}

      {type === 'plc-s7-1200' && (
        <g>
          <rect x="4" y="4" width="28" height="16" rx="2" className="iso-box" />
          <text x="18" y="14.5" textAnchor="middle" className="palette-glyph">PLC</text>
          <circle cx="8" cy="7" r="1.2" fill="#16a34a" />
          <circle cx="12" cy="7" r="1.2" fill="#16a34a" />
          <circle cx="24" cy="17" r="1.2" fill="#16a34a" />
          <circle cx="28" cy="17" r="1.2" fill="#16a34a" />
        </g>
      )}

      {type === 'elec-analog-pressure' && (
        <g>
          <rect x="6" y="4" width="20" height="14" rx="2" className="iso-box" />
          <text x="16" y="13.5" textAnchor="middle" className="palette-glyph">PT</text>
          <line x1="16" y1="18" x2="16" y2="23" className="iso-stroke-thin" />
          <line x1="26" y1="11" x2="32" y2="11" className="iso-stroke-thin" />
        </g>
      )}

      {type === 'elec-analog-position' && (
        <g>
          <rect x="5" y="5" width="21" height="14" rx="2" className="iso-box" />
          <text x="15.5" y="14.5" textAnchor="middle" className="palette-glyph">x%</text>
          <line x1="26" y1="12" x2="32" y2="12" className="iso-stroke-thin" />
        </g>
      )}
    </svg>
  );
};
