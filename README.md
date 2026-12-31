# PneumaFlow

**Web-based ISO 1219-1 Pneumatic, IEC 60617 Electro-Pneumatic, IEC 60617-12 Digital Technique & IEC 60848 GRAFCET Simulator**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-2563eb?style=flat-square)](https://mahbodbe.github.io/pneumaflow/)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a?style=flat-square)](LICENSE)

> **Live App:** https://mahbodbe.github.io/pneumaflow/

PneumaFlow is a lightweight, zero-backend browser CAD & physics simulator inspired by Festo FluidSIM. Built with **React 19 + TypeScript + Vite + pure SVG**, it combines a compressible polytropic pneumatic chamber solver ($\gamma = 1.4$), a multi-pass 24V/0V electro-pneumatic & digital logic solver, an IEC 60848 GRAFCET engine, and an automatic Cascade circuit generator.

---

## Key Features

### 1. Physics & Simulation Engine
- **Compressible Pneumatic Nodal Solver ($\gamma = 1.4$):** Real backpressure dynamics for Meter-Out / Meter-In flow control, end-position cushioning, opposing external loads, air reservoirs, and venturi vacuum generators.
- **Signal Conflict Detection:** Automatically flags simultaneous opposing pilot signals (`12` & `14`) on directional valves in real time.
- **24V / 0V Electro-Pneumatics:** Multi-pass BFS solver supporting relay latching, NO/NC/SPDT contacts, 3-wire proximity sensors, TON/TOF timers, batch counters, Pressure-to-Electric (P/E) switches, and live Voltmeter / Ammeter telemetry.
- **Digital Technique (IEC 60617-12):** `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, reset-dominant `RS` latch, and pulse/clock generators driving 24V coils directly.
- **GRAFCET Engine (IEC 60848):** Initial/normal Steps, boolean & dwell-time Transitions (`a1`, `Start & a0`, `t>0.8`), and Actions directly coupled to solenoids (`Y1`, `Y2`) and relays (`K1`).
- **Embedded Siemens PLC Suite (TIA Portal LAD & SCL + KTP700 HMI):** Drop **LOGO! 8** (`8I/4Q`), **S7-1200 CPU 1212C/1214C** (`8I/6–8Q/2AI`), or **S7-1500 CPU 1511C** (`12I/12Q/2AI`) onto the schematic with live green I/O LEDs, analog pressure/position transmitters (`0–10V` → `0–27648` `%IW64`/`%IW66`), **LAD** (`NO`, `NC`, `P_TRIG`, analog comparators, `TON`/`TOF`/`CTU`) & **SCL** (`NORM_X`/`SCALE_X`), **PLCSIM Watch & Force Table**, live green **Online Monitoring**, `.scl`/Tags CSV export, and a configurable **SIMATIC KTP700 Basic Touch HMI**!

### 2. Engineering Power Tools
- **Automatic Cascade Circuit Generator:** Type any cyclic sequence (e.g. `A+ B+ B- C+ C- A-`), and PneumaFlow computes the minimum conflict-free Cascade groups, displays group-switching equations, and generates a complete, ready-to-run ISO 1219-1 schematic on the canvas.
- **Multi-Channel State Diagram / Oscilloscope:** Live plotting of cylinder displacement $x(t)$, chamber pressures ($P_A, P_B$), and digital/solenoid/limit signals with an interactive hover cursor readout.
- **Live Fault Injection Mode:** Inject pneumatic leaks, stuck valve spools, clogged exhaust silencers, or open/burned-out coils while the simulation is running for industrial troubleshooting practice.
- **Circuit Rule Check (ERC) & Diagnostics:** Live electrical/pneumatic linting (24V–0V short circuits, unlinked solenoids/limit tags, unwired coils, open working ports, and Signal Conflict root-cause analysis) with one-click `Locate` on the canvas + Markdown/CSV BOM export.
- **Interactive Lab & Challenges Mode:** 5 guided engineering challenges (Troubleshooting, Two-Hand Safety, S7-1200 LAD, S7-1200 SCL, and Conflict-Free Cascade) with automated headless Pass/Fail simulation verification.
- **Smart Obstacle-Avoiding Routing & Waypoints:** Orthogonal auto-routing around component bodies, draggable segment handles, and double-click manual waypoints.
- **Optional Synthesized Audio:** Web Audio API exhaust hiss on valve switching and 2.2 kHz acoustic buzzer tone (muted by default).

### 3. CAD Editor & Export
- **FluidSIM-Style Configurators:** Double-click any directional valve (`2/2`, `3/2`, `4/2`, `5/2`, `5/3` with configurable actuators and port terminators) or cylinder (double-acting, single-acting with/without spring, through-rod, arbitrary distance-rule limit switches).
- **Full CAD Ergonomics:** Pan & Zoom, Slow-Motion (`0.1x`–`1x`) & Single-Step (`.`), Marquee Box Select (`Shift+Drag`), Group Drag, `Ctrl+C/V` Copy/Paste, `R` Rotate 90°, `H`/`V` Flip, click-on-pipe **T-Junction splicing**, draggable orthogonal pipe routing, Undo/Redo, and live Port Inspect HUD.
- **Print-Ready Exports & Sharing:** Standalone SVG with Title Block, 300-DPI PNG, Vector PDF print layout, JSON Save/Open, Local Projects Manager, and URL Hash sharing (`#circuit=...`).
- **Themes:** Light, Dark, and AMOLED modes + PLC Ladder overlay mode.

---

## Included Presets (15)
1. `A+ A-` Indirect Control + Meter-Out
2. Two-Hand Safety (`AND` Gate)
3. Auto-Reciprocating Cycle (`a0` / `a1`)
4. `A+ B+ A- B-` (2-Group Cascade)
5. Electro-Pneumatic Latching (`K1` + `Y1`)
6. Electro-Pneumatic Auto Cycle (`Y1` / `Y2`)
7. Electro-Pneumatic Timed Dwell (`TON T1`)
8. Electro-Pneumatic 3-Cycle Batch (`C1`)
9. Pressure Sequence Clamping ($\ge 4.5\text{ bar}$)
10. 3-Group Cascade (`A+ B+ B- C+ C- A-`)
11. Vacuum Pick & Place (Venturi + P/E Switch + Meters)
12. GRAFCET Auto-Cycle (IEC 60848)
13. PLC S7-1200: `A+ Dwell A-` (TIA Portal LAD + `TON`)
14. PLC S7-1200: `A+ B+ B- A-` (TIA Portal SCL)
15. PLC S7-1200 + Analog AI (`%IW64`/`%IW66`) + KTP700 HMI

---

## Keyboard Shortcuts (when Paused)
| Shortcut | Action |
|---|---|
| `R` | Rotate selected component(s) 90° |
| `H` / `V` | Flip selected component(s) Horizontally / Vertically |
| `Shift + Drag` | Marquee Box Select |
| `Ctrl+C` / `Ctrl+V` | Copy / Paste selection (with internal links) |
| `Ctrl+D` | Duplicate selected component |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `.` | Single-Step simulation forward |
| `F` | Fit circuit to view |
| `Delete` / `Esc` | Delete selection / Cancel wiring |

---

## Local Development

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest solver & generator test suite
npm run build    # Type-check (tsc) and build production bundle
```

---

## License
MIT © [Mahbod BemaniCham](https://nomoreidea.ir)
