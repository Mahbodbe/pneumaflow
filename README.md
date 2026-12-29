# PneumaFlow

A browser-based **ISO 1219-1 Pneumatic & IEC 60617 Electro-Pneumatic Simulator** built with React, TypeScript, and pure SVG — designed as a lightweight, open-source teaching and lab tool for Industrial Control courses.

> **Live Demo:** https://mahbodbe.github.io/pneumaflow/
>
> **Note:** This project was built with AI (vibe-coded with Gemini in Antigravity) under human direction, engineering review, and automated unit-test verification.

## Features
- **FluidSIM-Style Double-Click Configurators:**
  - **Directional Valves:** `2/2`, `3/2`, `4/2`, `5/2`, and `5/3` (`Closed`, `Exhaust`, `Pressure` center) with live ISO 1219-1 SVG preview and independent left/right actuation (pushbutton, detent, lever, pedal, roller, idle-roller, plunger, pneumatic pilot, solenoid coil, spring return).
  - **Cylinders:** Double-acting & single-acting (spring return), end-position cushioning, external load, initial position, and customizable Distance Rule limit switches (`a0`, `a1`, intermediate positions).
- **Pneumatic Physics Engine (`src/engine/solver.ts`):**
  - Compressible polytropic chamber ODE with real **Meter-Out** backpressure speed control.
  - Compressed Air Source, One-Way Flow Control, Quick Exhaust Valve, Time Delay Valve (`0.2s–10s`), Pressure Gauge, Shuttle (`OR`) & Two-Pressure (`AND`) valves, and live **Signal Conflict Detection**.
- **Electro-Pneumatics (`24V / 0V`):**
  - `+24V` / `0V` rails, `NO`/`NC` pushbuttons & detent switches, relay/limit contacts (`K1`, `a0`, `a1`), relay coils (`K1..`), and valve solenoid coils (`Y1..`) coupled directly to directional valves.
- **CAD Workspace & Exports:**
  - Pan & Zoom, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), ISO/IEC palette icons, live Displacement-Step diagram, SVG export, JSON save/load, and **Light / Dark / AMOLED** themes.
- **Built-in Presets:**
  - `A+ A-` Indirect Control + Meter-Out
  - Two-Hand Safety (`AND` Gate)
  - Auto-Reciprocating Cycle (`a0 / a1`)
  - `A+ B+ A- B-` 2-Group Cascade (conflict-free)
  - Electro-Pneumatic Self-Latching (`K1 + Y1`)
  - Electro-Pneumatic Auto Cycle (`Y1 / Y2`)

## Local Development
```bash
npm install
npm run dev
npm test
npm run build
```
