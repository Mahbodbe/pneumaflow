# PneumaFlow (v0.1 MVP)

A modern, browser-based **ISO 1219-1 Pneumatic & Electro-Pneumatic Simulator** built with React, TypeScript, and pure SVG — designed as a clean, open-source alternative for Industrial Control courses.

## Implemented in v0.1 (Prototype)
- **Pure TypeScript Nodal Pressure-Flow Engine (`src/engine/`):**
  - Compressed Air Source (6 bar), 3/2-way valves (pushbutton / roller limit switch / pilot), 5/2-way valves (single-pilot spring & double-pilot), One-way Flow Control (throttle + check valve for Meter-In / Meter-Out), Shuttle (`OR`) & Two-Pressure (`AND`) valves, Double-Acting Cylinder with chamber pressure ODE.
  - Real-time **Signal Conflict Detection** when both `12` and `14` pilots of a 5/2 valve are pressurized simultaneously.
- **Interactive ISO 1219-1 SVG Editor:**
  - Drag & drop components on a snap grid, port-to-port orthogonal pipe wiring, live pressure visualization, interactive buttons during simulation.
  - Live **Displacement-Step Diagram** (`x(t)`), **Export SVG**, **Save/Load JSON**, and **Dark/Light Mode**.
- **Built-in Industrial Control Presets:**
  - `A+ A-` Indirect Control with Meter-Out speed control
  - Two-Hand Safety (`AND` Gate)
  - Auto-Reciprocating `A+ A-` Cycle with `a0 / a1` limit switches

## Roadmap (Next Phases — Block-by-Block)
- **Phase 2:** Electro-Pneumatics (`24V/0V` rails, pushbuttons, relays `K1/K2`, timers `TON/TOF`, solenoids `Y1/Y2`, cascade circuits).
- **Phase 3:** Full Undo/Redo stack, PNG/PDF export, shareable URL circuits, enhanced `5/3` valves & quick-exhaust valves.
- **Phase 4:** Expanded Industrial Control preset library & optional hydraulics module.

## Local Development
```bash
npm install
npm run dev
npm test
npm run build
```
