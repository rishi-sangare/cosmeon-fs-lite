# COSMEON FS-LITE — Final Frontend Design (Complete)

### An Orbital File System Where You Watch Algorithms Work in Space

---

## 1. Identity & Core Idea

This is an **Orbital File System**. Files are split, erasure-coded, and distributed across satellites orbiting Earth. The algorithms — consistent hashing, Reed-Solomon erasure coding, Contact Graph Routing, Merkle tree verification, ISL relay — are the product. The frontend makes them **visible**.

```
What judges should remember:

  "I could SEE the file being split, I could SEE the chunks
   flying between satellites, I could SEE the relay path
   light up when a satellite was out of range, I could SEE
   erasure coding reconstruct missing pieces after a solar
   flare. The log told me exactly what algorithm was running
   at each step. And then they showed me the same thing at
   real speed — 150 milliseconds flat."
```

The frontend is a **network packet visualizer in space** — Wireshark meets orbital mechanics. The wireframe globe is scaffolding. The animated data transfers and the algorithm log are the show.

---

## 2. Pages & Navigation

### Two pages, connected by a simple nav link:

```
Page 1: /              — MISSION CONTROL (demo page, 3D + live log)
Page 2: /details       — DEEP INSPECTION (tables, timelines, history)
```

**Page 1** is what you show judges during the 2-minute pitch. Everything happens here — uploads, downloads, failures, relay routing, erasure recovery.

**Page 2** is what you show when judges ask "how does the routing work?" or "can I see the contact windows?" It's the reference screen with tables and charts.

Navigation: a small link in the header, or keyboard shortcut (1/2 keys). No fancy router needed — React Router with two routes.

---

## 3. Page 1: Mission Control — Layout

Single page. No tabs. No hidden panels. Two zones side by side.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE  [Sim: 12:34 / 90:00 ━━━━●━━━━━━━━━━━━]              │
│  [⏪][◀ -1m][▶ Play][⏩ +1m]  Speed: [0.01x][0.1x][▶1x][10x][⏸][⏭]   │
├────────────────────────────────────────┬────────────────────────────────┤
│                                        │                                │
│     3D NETWORK VISUALIZATION           │    LIVE ALGORITHM LOG          │
│     (55% width)                        │    (45% width)                 │
│                                        │                                │
│          .  · sat-0 ·  .              │    ┌─ UPLOAD cat.jpg ────────┐  │
│        ·  ╱    ║    ╲  ·             │    │                          │  │
│      sat-5 ═══╬═══ sat-1             │    │ CHUNK  D1 created 256KB  │  │
│      ·  ║  ╱  |  ╲  ║  ·            │    │ CHUNK  D2 created 256KB  │  │
│       · ║╱  [GND]  ╲║ ·             │    │                          │  │
│      sat-4 ═══╬═══ sat-2             │    │ ENCODE RS k=4 m=2       │  │
│        ·  ╲    ║    ╱  ·             │    │   P1 parity created     │  │
│          .  · sat-3 ·  .              │    │   P2 parity created     │  │
│                                        │    │                          │  │
│     Legend:                             │    │ ROUTE D1→Sat-0 DIRECT   │  │
│     ── orbit   ═══ ISL   ● particle   │    │ ROUTE D3→Sat-3 RELAY    │  │
│     🟢 visible  🔵 relay  🔴 offline   │    │   via Sat-1, 2 hops     │  │
│                                        │    │                          │  │
│                                        │    │ XFER  ████░░ D1 67%     │  │
│                                        │    │ XFER  ██░░░░ D3 33%     │  │
│                                        │    └────────────────────────┘  │
│                                        │                                │
├────────────────────────────────────────┼────────────────────────────────┤
│ SCENARIOS                              │ STATUS                         │
│ [Golden][Eclipse][Flare][Cascade]      │ S0🟢 S1🟢 S2🟢 S3🟢 S4🔴 S5🟡│
│ [Orbital Shift][Data Mule]             │ ISL: 8/12 | Visible: 3/6      │
├────────────────────────────────────────┤ Files: cat.jpg, doc.pdf        │
│ [📤 Upload] [📥 Download]             │ Erasure: k=4 m=2              │
│ [💥 Kill Satellite ▼] [🔄 Rebalance]  │ [Details Page →]              │
└────────────────────────────────────────┴────────────────────────────────┘
```

### Zone 1: Header (fixed, ~80px)

Two rows:

**Row 1 — Time Slider:**
```
Simulation time: 12:34 / 90:00  [━━━━━━━━━●━━━━━━━━━━━━━━━━━]
```
- Draggable slider from 0:00 to 90:00 (one full orbit = 90 minutes)
- Dragging instantly updates satellite positions, ISL links, ground visibility
- Shows current simulation time in MM:SS

**Row 2 — Controls:**
```
[⏪ -5m] [◀ -1m] [▶ Play] [⏩ +1m] [⏩ +5m]     Speed: [0.01x] [0.1x] [▶1x] [10x] [⏸] [⏭ Step]
```
- Left group: **Orbital time controls** — move forward/backward in the 90-min orbit
- Right group: **Animation speed controls** — how fast events play back
- These are INDEPENDENT: time slider controls WHERE in the orbit we are, speed controls HOW FAST animations replay

### Zone 2: 3D Network View (left, 55% width)

The wireframe globe with satellites, orbits, ISL links, and transfer particles.

**What's always visible:**
- Wireframe Earth sphere (dark mesh, 30% opacity)
- 2-3 orbital plane rings (thin white lines, 8% opacity)
- 6 satellite dots moving along orbits (colored by status)
- ISL connection lines between satellites (cyan dashed, appear/disappear dynamically)
- Ground station marker (small cone at Earth surface)
- OrbitControls for mouse drag-to-rotate, scroll-to-zoom

**What appears during operations:**
- Transfer particles (cyan for direct, violet for relay, gold for data mule)
- Visibility cone (translucent cone from ground station showing which sats are reachable)
- Relay path highlights (glowing line along the computed CGR route)
- Arrival pulse (satellite briefly pulses when chunk arrives)

### Zone 3: Live Algorithm Log (right, 45% width)

Terminal-style scrolling log with styled event cards. This is NOT plain text — each event is a visual card with borders, colors, mini-diagrams, and progress bars. Details in Section 6.

### Zone 4: Bottom Bar (fixed, ~80px)

Two columns:

**Left column — Actions & Scenarios:**
- Scenario preset buttons (Golden Path, Eclipse, Solar Flare, etc.)
- Action buttons (Upload, Download, Kill Satellite, Rebalance)
- Kill Satellite has a dropdown to pick which satellite

**Right column — Status:**
- Satellite status dots with labels (one row, colored)
- ISL link count and ground visibility count
- Currently uploaded files list
- Current erasure coding params
- Link to Page 2

---

## 4. Page 2: Deep Inspection — Layout

Pure React + Tailwind. No 3D. Zero performance cost. Accessed via link from Page 1 or keyboard shortcut.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE — Details    [← Back to Mission Control]              │
│  Sim Time: 12:34 / 90:00  [━━━━━━━━━●━━━━━━━━━━━━━━━━━]               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  CONTACT TIMELINE (Gantt chart)                                         │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Time:   0min    15min    30min    45min    60min    75min  90min│    │
│  │          |        |        |     ▼cursor   |        |        | │    │
│  │ S0↔S1   ████████████████████████████████████████████████████████│    │
│  │ S0↔S3   ░░░████████░░░░░░░░░░░░░████████░░░░░░░░░░████████░░░░│    │
│  │ S1↔S4   ░░░░░░████████░░░░░░░░░░░░░░████████░░░░░░░░░████████░│    │
│  │ S2↔S5   ████████░░░░░░░░░░████████░░░░░░░░░████████░░░░░░░░░░░│    │
│  │ S3↔S4   ████████████████████████████████████████████████████████│    │
│  │ GS↔S0   ████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░│    │
│  │ GS↔S1   ░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░│    │
│  │ GS↔S2   ░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░│    │
│  │ GS↔S3   ░░░░░░░░░░░░░░████████░░░░░░░░░████████░░░░░░░░░░░░░░░│    │
│  │ GS↔S4   ░░░░░░░░░░░░░░░░░░░████████░████████░░░░░░░░░░░░░░░░░░│    │
│  │ GS↔S5   ░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░│    │
│  │                                                                 │    │
│  │ ████ = in contact     ░░░ = no contact     ▼ = current time     │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                         │
├─────────────────────────────────┬───────────────────────────────────────┤
│                                 │                                       │
│  SATELLITE POSITIONS            │  CHUNK DISTRIBUTION                   │
│  (live, updates with time)      │                                       │
│  ┌───────┬──────┬──────┬──────┐│  ┌────────┬───────┬──────┬──────────┐ │
│  │ Sat   │ X km │ Y km │ Z km ││  │ File   │ Chunk │ Node │ Method   │ │
│  ├───────┼──────┼──────┼──────┤│  ├────────┼───────┼──────┼──────────┤ │
│  │ S0 🟢 │ 4231 │ 2871 │ 3102 ││  │cat.jpg │ D1    │ S0   │ direct   │ │
│  │ S1 🟢 │-1892 │ 5102 │ 1203 ││  │        │ D2    │ S1   │ direct   │ │
│  │ S2 🟢 │-3401 │-2301 │ 4521 ││  │        │ D3    │ S3   │ relay    │ │
│  │ S3 🟢 │ 2103 │-4201 │ 1892 ││  │        │ D4    │ S4   │ relay    │ │
│  │ S4 🔴 │-4012 │ 1203 │-3201 ││  │        │ P1    │ S2   │ direct   │ │
│  │ S5 🟡 │  892 │-3401 │-4521 ││  │        │ P2    │ S5   │ relay    │ │
│  └───────┴──────┴──────┴──────┘│  └────────┴───────┴──────┴──────────┘ │
│                                 │                                       │
│  Visible to Ground: S0, S1, S2 │  Erasure: k=4 m=2 (survive 2 losses) │
│  Relay-reachable: S3, S5       │  Chunks healthy: 6/6                  │
│  Unreachable: S4 (offline)     │                                       │
│                                 │                                       │
├─────────────────────────────────┴───────────────────────────────────────┤
│                                                                         │
│  OPERATION HISTORY                                                      │
│  ┌─ #1 Upload cat.jpg ─────────────── 12:00:01 ─── 156ms ─── ✅ ────┐  │
│  │ 6 chunks (4 data + 2 parity) | 4 direct + 2 relayed              │  │
│  │ Max hops: 2 | Merkle root: 0xf7a2... | RS(4,2)                   │  │
│  │ [Expand ▼]                                                        │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│  ┌─ #2 Solar Flare ────────────────── 12:01:45 ──────────── ⚠️ ────┐  │
│  │ Sat-3, Sat-4 knocked offline | 3 chunks lost | RECOVERABLE       │  │
│  │ Rebalanced to surviving satellites in 23ms                        │  │
│  │ [Expand ▼]                                                        │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│  ┌─ #3 Download cat.jpg ──────────── 12:02:30 ─── 23ms ──── ✅ ────┐  │
│  │ Fetched 4 chunks: 3 direct + 1 relay (2 hops via Sat-1)          │  │
│  │ RS decode from D1,D2,D3,P2 | Merkle verified                     │  │
│  │ [Expand ▼]                                                        │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  Expanded view shows full log cards (same style as Page 1 live log)    │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Page 2 Sections:

**Contact Timeline (Gantt Chart)**
- Horizontal bars showing when each satellite pair can communicate
- Cursor line at current simulation time (synced with Page 1's time slider)
- Same-plane links shown as solid (always on), cross-plane as periodic
- Ground-satellite contacts shown as short periodic bars (~10 min each)
- Built with HTML Canvas or a light charting lib (recharts)

**Satellite Positions Table**
- Live XYZ coordinates for each satellite, computed from orbital params
- Updates every second (or when time slider moves)
- Color-coded status column
- Shows which satellites are visible from ground, relay-reachable, or offline
- Pure Tailwind-styled table

**Chunk Distribution Table**
- For each uploaded file: which chunk is on which satellite
- Shows method (direct/relay) and current health status
- If a satellite is offline, its chunks are highlighted red

**Operation History**
- Collapsible cards for every upload/download/failure event
- Summary line (always visible): operation type, time, duration, result
- Expanded view: shows the full log cards (same design as Page 1 live log)
- This is the historical record — Page 1 shows live, Page 2 shows past

---

## 5. The Architecture: Event Queue (Algorithm ≠ Animation)

The critical design decision: **the algorithm and the animation are fully decoupled**.

```
BACKEND (runs at full speed, ~50-200ms per operation):
  Algorithm executes → emits events via WebSocket

  Event stream for an upload:
    { type: 'operation_start', op: 'upload', file: 'cat.jpg', t: 0 }
    { type: 'chunk_created', chunkId: 'D1', size: 256000, t: 2 }
    { type: 'chunk_created', chunkId: 'D2', size: 256000, t: 3 }
    { type: 'erasure_encode', k: 4, m: 2, parityChunks: ['P1','P2'], t: 8 }
    { type: 'hash_computed', chunkId: 'D1', hash: '0xa3f2...', t: 10 }
    { type: 'placement_decided', chunkId: 'D1', target: 'sat-0', method: 'direct', ringPos: 2847, t: 12 }
    { type: 'route_computed', chunkId: 'D3', target: 'sat-3', method: 'relay', path: ['ground','sat-1','sat-3'], hops: 2, t: 14 }
    { type: 'transfer_start', chunkId: 'D1', from: 'ground', to: 'sat-0', hop: 1, totalHops: 1, t: 15 }
    { type: 'transfer_progress', chunkId: 'D1', progress: 50, t: 16 }
    { type: 'transfer_complete', chunkId: 'D1', latency: 3, t: 18 }
    { type: 'transfer_start', chunkId: 'D3', from: 'sat-3', to: 'sat-1', hop: 1, totalHops: 2, t: 15 }
    { type: 'transfer_hop', chunkId: 'D3', from: 'sat-1', to: 'ground', hop: 2, totalHops: 2, t: 20 }
    { type: 'transfer_complete', chunkId: 'D3', latency: 15, method: 'relay', t: 30 }
    { type: 'merkle_verified', root: '0xf7a2...', valid: true, t: 35 }
    { type: 'operation_complete', op: 'upload', duration: 35, t: 35 }

FRONTEND (plays back events at any speed):
  Events arrive via WebSocket → pushed into EventQueue
  EventPlayer reads queue at playback speed:

    0.01x → each event spaced ~200ms apart (ultra slow-mo, 5 sec per transfer)
    0.1x  → each event spaced ~20ms apart  (slow-mo, 0.5 sec per transfer) ← DEMO DEFAULT
    1x    → real-time gaps (events flash by in milliseconds)
    10x   → compressed (long sims in seconds)
    Pause → freeze, inspect current state
    Step  → advance exactly one event, then pause
```

### EventPlayer Implementation Reference

```typescript
// src/engine/EventPlayer.ts

interface CosmeonEvent {
  type: string;
  t: number;              // real timestamp in ms (from backend)
  data: Record<string, any>;
}

interface EventPlayerState {
  queue: CosmeonEvent[];
  playbackSpeed: number;  // 0.01, 0.1, 1, 10
  paused: boolean;
  currentIndex: number;
  playbackTime: number;   // virtual time cursor
}

class EventPlayer {
  private state: EventPlayerState;
  private onEvent: (event: CosmeonEvent) => void;

  constructor(onEvent: (event: CosmeonEvent) => void) {
    this.state = {
      queue: [],
      playbackSpeed: 0.1,
      paused: false,
      currentIndex: 0,
      playbackTime: 0,
    };
    this.onEvent = onEvent;
  }

  enqueue(events: CosmeonEvent[]) {
    this.state.queue.push(...events);
  }

  // Called every frame from useFrame or requestAnimationFrame
  tick(deltaSec: number): CosmeonEvent[] {
    if (this.state.paused) return [];
    const fired: CosmeonEvent[] = [];

    // Advance playback time by delta * speed
    // Lower speed = slower playback time advancement
    this.state.playbackTime += deltaSec * 1000 * this.state.playbackSpeed;

    // Fire all events whose real timestamp <= playbackTime
    while (this.state.currentIndex < this.state.queue.length) {
      const event = this.state.queue[this.state.currentIndex];
      if (event.t <= this.state.playbackTime) {
        fired.push(event);
        this.onEvent(event);
        this.state.currentIndex++;
      } else {
        break;
      }
    }
    return fired;
  }

  setSpeed(speed: number) { this.state.playbackSpeed = speed; }
  pause() { this.state.paused = true; }
  resume() { this.state.paused = false; }
  step() {
    // Advance to next event regardless of time
    if (this.state.currentIndex < this.state.queue.length) {
      const event = this.state.queue[this.state.currentIndex];
      this.onEvent(event);
      this.state.currentIndex++;
      this.state.playbackTime = event.t;
    }
  }
  reset() {
    this.state.currentIndex = 0;
    this.state.playbackTime = 0;
    this.state.queue = [];
  }
}
```

### Key Guarantee

```
THE ALGORITHM NEVER WAITS FOR THE ANIMATION.

  Upload at 1x:    Backend finishes in 150ms.  Animation plays in 150ms.
  Upload at 0.1x:  Backend STILL finishes in 150ms.  Animation plays in 1500ms.
  Upload at 0.01x: Backend STILL finishes in 150ms.  Animation plays in 15000ms.

The backend result is ALREADY DONE. The frontend replays the recording.
Like a sports replay — the game happened, you choose the playback speed.
```

---

## 6. Time Control System — Two Independent Clocks

This is the most important UI concept to get right. There are TWO clocks:

### Clock 1: Orbital Simulation Time (WHERE in the orbit)

```
[━━━━━━━━━━━━●━━━━━━━━━━━━━━━━━━━━━━━━━━━] 34:12 / 90:00
[⏪ -5m] [◀ -1m] [▶ Play] [▶ +1m] [⏩ +5m]
```

- Controls satellite positions (sin/cos orbital math)
- Dragging the slider instantly moves all satellites
- ISL links recalculate (some appear, some disappear based on distance)
- Ground visibility changes (different satellites overhead)
- Play button advances orbital time continuously (satellites orbit in real-time)
- This is like "what time of day is it in orbit?"
- **One full orbit = 90 minutes real LEO period**
- Can fast-forward to demonstrate different orbital configurations

### Clock 2: Animation Playback Speed (HOW FAST events replay)

```
Speed: [0.01x] [0.1x] [▶ 1x] [10x] [⏸ Pause] [⏭ Step]
```

- Controls how fast log entries appear and particles animate
- Only active when an operation is playing back
- Has no effect on orbital positions
- This is like "replay speed for the last action"

### How They Interact

```
EXAMPLE 1: Demo at orbital time 0:00
  - Time slider at 0:00 → Sat-0, Sat-1, Sat-2 overhead
  - Upload file at 0.1x speed → watch slow-mo transfers to visible sats
  - Upload is done. Orbital time still at 0:00.

EXAMPLE 2: Jump to 45:00, demo again
  - Drag time slider to 45:00 → now Sat-3, Sat-4 overhead instead
  - Download same file at 0.1x speed → completely different relay routes!
  - The SAME file uses different paths at different orbital times

EXAMPLE 3: Watch orbital mechanics in action
  - Set time slider to Play mode (orbits advance in real-time)
  - Watch satellites physically orbit
  - ISL links flicker on/off as satellites move in/out of range
  - This runs independently of any file operations
```

### Implementation Note

```typescript
// Two separate state values in Zustand store:

interface SimulationState {
  // Clock 1: Orbital time
  orbitalTime: number;        // 0 to 5400 seconds (90 min)
  orbitalPlaying: boolean;    // auto-advance orbital time?
  orbitalSpeed: number;       // 1 = real-time, 10 = 10x fast-forward

  // Clock 2: Event playback
  playbackSpeed: number;      // 0.01, 0.1, 1, 10
  playbackPaused: boolean;
}

// In the R3F useFrame loop:
useFrame((_, delta) => {
  // Advance orbital time (Clock 1)
  if (store.orbitalPlaying) {
    store.orbitalTime += delta * store.orbitalSpeed;
    store.orbitalTime %= 5400; // wrap around at 90 min
  }

  // Advance event playback (Clock 2)
  const firedEvents = eventPlayer.tick(delta);
  // Process fired events → update log, trigger particles, etc.

  // Update satellite positions from orbital time
  satellites.forEach(sat => {
    sat.updatePosition(store.orbitalTime);
  });

  // Update ISL links from current positions
  updateISLLinks(satellites, maxISLRange);
});
```

---

## 7. The 3D Scene — Wireframe Globe + Data Flow

### 7.1 Wireframe Earth

```typescript
// src/components/network/WireframeEarth.tsx

function WireframeEarth() {
  return (
    <group>
      {/* Main wireframe sphere */}
      <mesh rotation={[0, 0, 0.41]}>  {/* Earth's axial tilt */}
        <sphereGeometry args={[1, 32, 24]} />
        <meshBasicMaterial
          color="#1a1a2e"
          wireframe={true}
          transparent={true}
          opacity={0.2}
        />
      </mesh>

      {/* Subtle solid core for depth perception */}
      <mesh>
        <sphereGeometry args={[0.98, 16, 12]} />
        <meshBasicMaterial
          color="#050510"
          transparent={true}
          opacity={0.5}
        />
      </mesh>
    </group>
  );
}

// Performance: 2 draw calls, ~0.5ms/frame
// Visual: dark wireframe grid with slightly visible solid core
```

### 7.2 Orbital Paths

```typescript
// src/components/network/OrbitalPaths.tsx
// Each orbital plane = one elliptical ring around Earth

function OrbitalPaths({ planes }: { planes: OrbitalPlane[] }) {
  return (
    <group>
      {planes.map((plane, i) => {
        // Generate ring points
        const points: THREE.Vector3[] = [];
        for (let a = 0; a <= 360; a += 2) {
          const rad = (a * Math.PI) / 180;
          const r = plane.radius; // e.g., 1.15 (Earth radius + altitude)
          const x = r * Math.cos(rad);
          const y = r * Math.sin(rad) * Math.cos(plane.inclination);
          const z = r * Math.sin(rad) * Math.sin(plane.inclination);
          // Rotate by RAAN
          points.push(rotateByRAAN(new THREE.Vector3(x, y, z), plane.raan));
        }

        return (
          <Line
            key={i}
            points={points}
            color="#ffffff"
            transparent
            opacity={0.08}
            lineWidth={1}
          />
        );
      })}
    </group>
  );
}

// Performance: 2-3 draw calls (one per plane), negligible cost
```

### 7.3 Satellites

```typescript
// src/components/network/Satellites.tsx
// InstancedMesh: all satellites rendered in 1 draw call

function Satellites({ satellites, orbitalTime }: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorArray = useMemo(() => new Float32Array(satellites.length * 3), []);

  useFrame(() => {
    if (!meshRef.current) return;

    satellites.forEach((sat, i) => {
      // Compute position from orbital params + current time
      const pos = computeSatellitePosition(sat, orbitalTime);
      dummy.position.set(pos.x, pos.y, pos.z);
      dummy.scale.set(0.04, 0.04, 0.04); // satellite dot size
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);

      // Set color based on status
      const color = STATUS_COLORS[sat.status]; // green/blue/yellow/red
      colorArray[i * 3]     = color.r;
      colorArray[i * 3 + 1] = color.g;
      colorArray[i * 3 + 2] = color.b;
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.geometry.setAttribute(
      'color', new THREE.InstancedBufferAttribute(colorArray, 3)
    );
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, satellites.length]}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshBasicMaterial vertexColors toneMapped={false} />
    </instancedMesh>
  );
}

// Performance: 1 draw call for ALL satellites (6, 12, or even 50)
// Adding more satellites = just pushing more entries to the config array
```

### 7.4 Satellite Labels

```typescript
// Floating text labels near each satellite dot
// Using drei's <Html> for crisp DOM text in 3D space

function SatelliteLabels({ satellites, orbitalTime }: Props) {
  return (
    <group>
      {satellites.map((sat) => {
        const pos = computeSatellitePosition(sat, orbitalTime);
        return (
          <Html key={sat.id} position={[pos.x, pos.y + 0.06, pos.z]}
                center style={{ pointerEvents: 'none' }}>
            <div className="text-[10px] font-mono text-gray-400 whitespace-nowrap">
              {sat.id.toUpperCase()}
            </div>
          </Html>
        );
      })}
    </group>
  );
}
```

### 7.5 ISL Links (Dynamic)

```typescript
// src/components/network/ISLLinks.tsx
// Lines between satellites that can see each other

function ISLLinks({ satellites, orbitalTime, maxRange }: Props) {
  const linesRef = useRef<LineSegments>();

  useFrame(() => {
    // Compute which satellite pairs are in range
    const positions: number[] = [];

    for (let i = 0; i < satellites.length; i++) {
      for (let j = i + 1; j < satellites.length; j++) {
        const posA = computeSatellitePosition(satellites[i], orbitalTime);
        const posB = computeSatellitePosition(satellites[j], orbitalTime);
        const dist = posA.distanceTo(posB);

        // Same plane = always connected (larger range)
        // Cross plane = connected if close enough
        const samePlane = satellites[i].plane === satellites[j].plane;
        const range = samePlane ? maxRange * 1.5 : maxRange;

        if (dist <= range) {
          positions.push(posA.x, posA.y, posA.z);
          positions.push(posB.x, posB.y, posB.z);
        }
      }
    }

    // Update line geometry
    const geometry = linesRef.current?.geometry;
    if (geometry) {
      geometry.setAttribute('position',
        new THREE.Float32BufferAttribute(positions, 3)
      );
      geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <lineSegments ref={linesRef}>
      <bufferGeometry />
      <lineBasicMaterial color="#00f0ff" transparent opacity={0.25} />
    </lineSegments>
  );
}

// Performance: 1 draw call, updates vertex positions each frame
// ISL lines appear/disappear in real-time as satellites move
```

### 7.6 Transfer Particles (Pooled)

```typescript
// src/components/network/TransferParticles.tsx
// Pre-allocated particle pool — never create/destroy during animation

const POOL_SIZE = 40; // max simultaneous transfer particles

interface ParticleState {
  active: boolean;
  from: THREE.Vector3;
  to: THREE.Vector3;
  progress: number;     // 0 to 1
  speed: number;        // units per second
  color: THREE.Color;   // cyan (direct), violet (relay), gold (mule)
  chunkId: string;
  nextHop?: {           // for multi-hop relay: next segment after arrival
    from: THREE.Vector3;
    to: THREE.Vector3;
    color: THREE.Color;
  };
}

function TransferParticles({ playbackSpeed }: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const particles = useRef<ParticleState[]>(
    Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      progress: 0,
      speed: 1,
      color: new THREE.Color('#00f0ff'),
      chunkId: '',
    }))
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Listen for transfer events from Zustand store
  const startTransfer = useCosmeonStore(s => s.startTransfer);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles.current[i];

      if (!p.active) {
        dummy.position.set(0, -100, 0); // hide off-screen
        dummy.scale.set(0, 0, 0);
      } else {
        // Advance along path
        p.progress += delta * p.speed * playbackSpeed;

        if (p.progress >= 1) {
          // Arrived at destination
          if (p.nextHop) {
            // Multi-hop: start next segment
            p.from.copy(p.nextHop.from);
            p.to.copy(p.nextHop.to);
            p.color.copy(p.nextHop.color);
            p.progress = 0;
            p.nextHop = undefined;
          } else {
            p.active = false; // Return to pool
            // Trigger arrival pulse on destination satellite
          }
        }

        // Lerp position
        const pos = p.from.clone().lerp(p.to, Math.min(p.progress, 1));
        dummy.position.copy(pos);
        dummy.scale.set(0.02, 0.02, 0.02);
      }

      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, POOL_SIZE]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color="#00f0ff" toneMapped={false} />
    </instancedMesh>
  );
}

// Performance: 1 draw call for ALL 40 particles
// Multi-hop: particle color shifts cyan→violet when entering ISL segment
```

### 7.7 Ground Station + Visibility Cone

```typescript
// src/components/network/GroundStation.tsx

function GroundStation({ position, showCone }: Props) {
  return (
    <group position={position}>
      {/* Ground station marker — small glowing dot on Earth surface */}
      <mesh>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshBasicMaterial color="#22c55e" toneMapped={false} />
      </mesh>

      {/* Label */}
      <Html position={[0, -0.04, 0]} center style={{ pointerEvents: 'none' }}>
        <div className="text-[10px] font-mono text-green-400">GND</div>
      </Html>

      {/* Visibility cone — shown during downloads to visualize coverage */}
      {showCone && (
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.8, 1.5, 16, 1, true]} />
          <meshBasicMaterial
            color="#22c55e"
            transparent
            opacity={0.06}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}

// The cone visually shows which satellites the ground can "see"
// Satellites inside the cone = directly reachable
// Satellites outside = need relay
```

### 7.8 Relay Path Highlight

```typescript
// When CGR computes a relay route, highlight the entire path
// src/components/network/RelayPath.tsx

function RelayPath({ path, active }: { path: THREE.Vector3[]; active: boolean }) {
  if (!active || path.length < 2) return null;

  return (
    <Line
      points={path}
      color="#8b5cf6"
      lineWidth={2}
      transparent
      opacity={0.6}
      dashed
      dashSize={0.05}
      gapSize={0.03}
    />
  );
}

// Shown temporarily during relay transfers
// Dashed violet line along the computed CGR route
```

---

## 8. The Live Algorithm Log — Styled Event Cards

NOT plain text. Each event is a visual card with colors, borders, mini-diagrams, and animations.

### 8.1 Card Designs Per Event Type

**CHUNK card:**
```
┌─ CHUNK ─────────────────────────────────┐
│ D1 created                              │
│ Size: 256 KB | SHA-256: 0xa3f2...       │
└─────────────────────────────────────────┘
  Left border: 3px solid #22c55e (green)
  Background: #0a0a1a
  Animate: fade-in from right
```

**ENCODE card:**
```
┌─ ENCODE ────────────────────────────────┐
│ Reed-Solomon (k=4, m=2)                 │
│                                         │
│ Data:   [D1] [D2] [D3] [D4]            │
│ Parity: [P1] [P2]                       │
│                                         │
│ Fault tolerance: survives 2 losses      │
└─────────────────────────────────────────┘
  Left border: 3px solid #eab308 (yellow)
  The chunk labels [D1] etc. are small colored pills/badges
```

**ROUTE card (direct):**
```
┌─ ROUTE ─────────────────────────────────┐
│ D1 → Sat-0                              │
│ Method: DIRECT | Latency: ~3ms          │
└─────────────────────────────────────────┘
  Left border: 3px solid #00f0ff (cyan)
```

**ROUTE card (relay — includes mini path diagram):**
```
┌─ ROUTE ─────────────────────────────────┐
│ D3 → Sat-3  [RELAY]                     │
│                                         │
│   Ground                                │
│     ↑  downlink 5ms                     │
│   Sat-1  ●                              │
│     ↑  ISL (cross-plane) 10ms           │
│   Sat-3  ● ← has D3                    │
│                                         │
│ Hops: 2 | Total: ~15ms                  │
└─────────────────────────────────────────┘
  Left border: 3px solid #8b5cf6 (violet)
  The path diagram uses monospace + Tailwind
```

**XFER card (with animated progress):**
```
┌─ XFER ──────────────────────────────────┐
│ D1 → Sat-0  DIRECT                      │
│                                         │
│ ███████████████████░░░░░  78%           │
│                                         │
│ Latency: 3ms | Size: 256KB              │
└─────────────────────────────────────────┘
  Left border: 3px solid #8b5cf6 (violet)
  Progress bar: CSS transition width, fills smoothly
  Bar color: cyan for direct, violet for relay
```

**XFER card (completed):**
```
┌─ XFER ──────────────────────────────────┐
│ D1 ← Sat-0  ✅  3ms  DIRECT            │
└─────────────────────────────────────────┘
  Left border: 3px solid #22c55e (green)
  Compact — replaces the progress card when done
```

**VERIFY card:**
```
┌─ VERIFY ────────────────────────────────┐
│ Merkle root: 0xf7a2...  ✅ verified     │
│ File hash:   0xa3f2b7... ✅ matches     │
└─────────────────────────────────────────┘
  Left border: 3px solid #22c55e (green)
```

**IMPACT card (solar flare / failure):**
```
┌─ ⚠ IMPACT ──────────────────────────────┐
│                                          │
│ Sat-3  🟢 → 🔴  OFFLINE                 │
│ Sat-4  🟢 → 🔴  OFFLINE                 │
│                                          │
│ ISL links lost: 4                        │
│ Chunks at risk: D3, D4, P3              │
└──────────────────────────────────────────┘
  Left border: 3px solid #ef4444 (red)
  Border animation: pulsing red glow
  Background: #1a0000 (very subtle red tint)
```

**DAMAGE ASSESSMENT card:**
```
┌─ DAMAGE ────────────────────────────────┐
│ cat.jpg                                 │
│                                         │
│ ████████████░░░░░░░░  4/6 surviving     │
│                                         │
│ Lost: D3 (Sat-3), D4 (Sat-4)           │
│ Need: 4  Have: 4                        │
│ Status: RECOVERABLE ✅                   │
└─────────────────────────────────────────┘
  Left border: 3px solid #fbbf24 (gold)
  Progress bar: yellow, showing survival ratio
```

**DTN WAIT card:**
```
┌─ DTN ───────────────────────────────────┐
│ Insufficient chunks reachable           │
│                                         │
│ Have: 3 | Need: 4                       │
│                                         │
│ Next contact: Sat-2 at t=12:30         │
│ ETA: 12 min 30 sec                      │
│                                         │
│ ⏳ Waiting for orbital contact...       │
│ ████████░░░░░░░░░░░░  38% of wait     │
└─────────────────────────────────────────┘
  Left border: 3px solid #fbbf24 (gold)
  Pulsing animation on the clock icon
  Progress bar: fills as orbital time advances toward contact
```

**DONE card:**
```
┌─ ✅ COMPLETE ───────────────────────────┐
│ cat.jpg uploaded successfully           │
│                                         │
│ Chunks: 6 (4 data + 2 parity)          │
│ Direct: 4 | Relay: 2 | Max hops: 2     │
│ Total time: 156ms                       │
│ Merkle root: 0xf7a2...                  │
└─────────────────────────────────────────┘
  Left border: 3px solid #22c55e (green)
  Background: #001a00 (very subtle green tint)
```

### 8.2 Log Grouping

Events are grouped inside operation blocks:

```tsx
// Each operation (upload/download/failure) gets a collapsible wrapper
function OperationBlock({ operation, events, isLive }: Props) {
  return (
    <div className="border border-[#1e293b] rounded-lg overflow-hidden mb-3">
      {/* Header — always visible */}
      <div className="bg-[#111827] px-3 py-2 flex justify-between items-center">
        <span className="text-sm font-mono text-gray-200">
          {operation.icon} {operation.title}
        </span>
        <span className="text-xs text-gray-500">{operation.timestamp}</span>
      </div>

      {/* Events — scrollable within the block */}
      <div className="p-2 space-y-1.5 max-h-[500px] overflow-y-auto">
        {events.map((event, i) => (
          <LogCard key={i} event={event} />
        ))}
        {isLive && <PulsingDot />}  {/* "live" indicator */}
      </div>
    </div>
  );
}
```

### 8.3 Log Animations

- **New card appears:** slides in from right + fade-in (CSS transition, 150ms)
- **Progress bar fills:** CSS transition on width property (smooth fill)
- **Error card:** border pulses red (CSS @keyframes, glow effect)
- **Completion card:** brief green flash background then settles
- **Auto-scroll:** `scrollIntoView({ behavior: 'smooth' })` on new event

---

## 9. Scenario Presets — The Demo Playbook

Six scenarios. Each one pre-configures the simulation to demonstrate a specific concept.

### How Scenarios Work Internally

```typescript
interface Scenario {
  id: string;
  name: string;
  icon: string;
  description: string;           // shown in tooltip
  orbitalTime: number;           // where to set the time slider
  offlineSatellites: string[];   // which sats to mark offline
  preUploadedFiles: string[];    // files to have ready
  autoAction?: {                 // optional: auto-trigger an action
    type: 'upload' | 'download' | 'failure';
    delay: number;               // ms after scenario loads
    target?: string;             // file name or satellite id
  };
  narration?: string[];          // optional guided narration text
}

const SCENARIOS: Scenario[] = [
  {
    id: 'golden',
    name: 'Golden Path',
    icon: '🌟',
    description: 'All systems nominal. Upload and download with full constellation.',
    orbitalTime: 0,
    offlineSatellites: [],
    preUploadedFiles: [],
    narration: [
      'All 6 satellites online. Full ISL mesh active.',
      'Upload a file and watch chunks distribute.',
      'Direct transfers to visible satellites, relay to far side.',
    ],
  },
  {
    id: 'eclipse',
    name: 'Partial Eclipse',
    icon: '🌗',
    description: 'Only 2 satellites visible. Heavy relay routing needed.',
    orbitalTime: 2700, // 45 minutes into orbit
    offlineSatellites: [],
    preUploadedFiles: ['cat.jpg'],
    narration: [
      'Time: 45 minutes. Satellites have orbited to new positions.',
      'Only 2 satellites visible from ground station.',
      'Download requires multi-hop relay through ISL mesh.',
    ],
  },
  {
    id: 'flare',
    name: 'Solar Flare',
    icon: '☀️',
    description: 'Solar event knocks out 2 satellites. Erasure coding saves the day.',
    orbitalTime: 0,
    offlineSatellites: [],       // starts healthy, flare is triggered
    preUploadedFiles: ['cat.jpg'],
    autoAction: { type: 'failure', delay: 2000, target: 'plane-1' },
    narration: [
      'File already uploaded to 6 satellites.',
      'Solar flare hits Orbital Plane 1...',
      'Sat-3 and Sat-4 go offline. Watch erasure coding recover.',
    ],
  },
  {
    id: 'cascade',
    name: 'Cascade Failure',
    icon: '💥',
    description: 'Push past erasure coding limits. 3 satellites fail.',
    orbitalTime: 0,
    offlineSatellites: ['sat-3', 'sat-4'], // starts with 2 already down
    preUploadedFiles: ['cat.jpg'],
    narration: [
      'Already lost 2 satellites from solar flare.',
      'Now manually kill a third.',
      'With k=4: 3 survivors < 4 needed = data loss.',
      'This is WHY parity parameter choice matters.',
    ],
  },
  {
    id: 'orbital-shift',
    name: 'Orbital Shift',
    icon: '🕐',
    description: 'Not enough chunks reachable. Wait for orbital contact (DTN).',
    orbitalTime: 1800, // 30 minutes — awkward geometry
    offlineSatellites: ['sat-3', 'sat-4'],
    preUploadedFiles: ['cat.jpg'],
    narration: [
      '2 satellites offline + 2 on far side = only 2 reachable.',
      'Need 4 chunks, only have 2 reachable.',
      'System predicts next contact window.',
      'Fast-forward time slider to watch satellite orbit into range.',
    ],
  },
  {
    id: 'data-mule',
    name: 'Data Mule',
    icon: '🛰️',
    description: 'Satellite physically carries data into ground station range.',
    orbitalTime: 900, // 15 minutes
    offlineSatellites: ['sat-4'],
    preUploadedFiles: ['cat.jpg'],
    narration: [
      'Sat-5 has a chunk but cannot see ground station.',
      'Sat-1 is visible AND will pass near Sat-5 on its orbit.',
      'Watch Sat-1 fetch the chunk via ISL, then carry it in orbit.',
      'When Sat-1 reaches ground visibility: chunk delivered.',
    ],
  },
];
```

### Scenario Button Bar

```tsx
function ScenarioBar({ scenarios, onSelect }: Props) {
  return (
    <div className="flex gap-2 flex-wrap">
      {scenarios.map(s => (
        <button
          key={s.id}
          onClick={() => onSelect(s)}
          className="px-3 py-1.5 rounded text-xs font-mono
                     bg-[#111827] border border-[#1e293b]
                     hover:border-cyan-500/50 hover:bg-[#0d1117]
                     transition-colors"
          title={s.description}
        >
          {s.icon} {s.name}
        </button>
      ))}
    </div>
  );
}
```

### Narration Bar (Optional — Top of 3D View)

When a scenario loads, narration text fades in at the top of the 3D canvas:

```
┌────────────────────────────────────────────────────┐
│  🌗 Only 2 satellites visible from ground station. │
│     Download requires multi-hop relay via ISL.     │
└────────────────────────────────────────────────────┘
```

This auto-dismisses after 5 seconds or on user click. Helps the presenter narrate the demo.

---

## 10. Full Scenario Log Examples

### Scenario: Golden Path

```
┌─ 🌟 GOLDEN PATH ────────────────────────────────────┐
│ All systems nominal. Full constellation.            │
│ Time: 0:00 | Visible: S0, S1, S2 | ISL: 12/12     │
└─────────────────────────────────────────────────────┘

┌─ 📤 UPLOAD cat.jpg ────────── 12:00:01 ─────────────┐
│                                                      │
│ ┌─ CHUNK ──────────────────────────┐                 │
│ │ Split: 4 data + 2 parity (k=4 m=2)               │
│ │ [D1 256KB] [D2 256KB] [D3 256KB]                  │
│ │ [D4 256KB] [P1 256KB] [P2 256KB]                  │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ HASH ───────────────────────────┐                 │
│ │ D1: 0xa3f2...  D2: 0xb7e1...    │                 │
│ │ D3: 0xc1d4...  D4: 0xd98a...    │                 │
│ │ Merkle root: 0xf7a2b3c8...      │                 │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ PLACE ──────────────────────────┐                 │
│ │ Consistent Hash Ring:            │                 │
│ │ D1 (pos 2847) → Sat-0           │                 │
│ │ D2 (pos 1037) → Sat-1           │                 │
│ │ D3 (pos 4521) → Sat-3           │                 │
│ │ D4 (pos 6102) → Sat-4           │                 │
│ │ P1 (pos 3201) → Sat-2           │                 │
│ │ P2 (pos 7841) → Sat-5           │                 │
│ │ Plane diversity: ✅ 3/plane     │                 │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ ROUTE ──────────────────────────┐                 │
│ │ D1 → Sat-0  DIRECT              │                 │
│ │ D2 → Sat-1  DIRECT              │                 │
│ │ P1 → Sat-2  DIRECT              │                 │
│ │ D3 → Sat-3  RELAY (via Sat-0)   │                 │
│ │ D4 → Sat-4  RELAY (via Sat-1)   │                 │
│ │ P2 → Sat-5  RELAY (via Sat-2)   │                 │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ XFER ───────────────────────────┐                 │
│ │ D1 → Sat-0  ██████████████ ✅ 3ms│                 │
│ │ D2 → Sat-1  ██████████████ ✅ 4ms│                 │
│ │ P1 → Sat-2  ██████████████ ✅ 3ms│                 │
│ │ D3 → Sat-3  ██████████████ ✅ 14ms (2 hop relay) │
│ │ D4 → Sat-4  ██████████████ ✅ 16ms (2 hop relay) │
│ │ P2 → Sat-5  ██████████████ ✅ 15ms (2 hop relay) │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ VERIFY ─────────────────────────┐                 │
│ │ Merkle root: 0xf7a2... ✅       │                 │
│ │ All 6 chunk hashes verified ✅   │                 │
│ └──────────────────────────────────┘                 │
│                                                      │
│ ┌─ ✅ COMPLETE ────────────────────┐                 │
│ │ cat.jpg stored across 6 sats    │                 │
│ │ 3 direct + 3 relayed            │                 │
│ │ Total: 16ms | Merkle: 0xf7a2... │                 │
│ └──────────────────────────────────┘                 │
└──────────────────────────────────────────────────────┘
```

### Scenario: Solar Flare

```
┌─ ☀️ SOLAR FLARE ────────────────────────────────────┐
│ Incoming solar event targeting Orbital Plane 1      │
└─────────────────────────────────────────────────────┘

┌─ ⚠ SOLAR FLARE EVENT ────────── 12:01:45 ───────────┐
│                                                      │
│ ┌─ IMPACT ─────────────────────────┐                 │
│ │ ☀️ Orbital Plane 1 hit            │                 │
│ │                                   │                 │
│ │ Sat-3  🟢 ──→ 🔴 OFFLINE         │                 │
│ │ Sat-4  🟢 ──→ 🔴 OFFLINE         │                 │
│ │                                   │                 │
│ │ ISL links destroyed:             │                 │
│ │   Sat-3 ↔ Sat-0  ✗              │                 │
│ │   Sat-3 ↔ Sat-4  ✗              │                 │
│ │   Sat-4 ↔ Sat-1  ✗              │                 │
│ │   Sat-4 ↔ Sat-5  ✗              │                 │
│ │                                   │                 │
│ │ ISL remaining: 4/12              │                 │
│ └───────────────────────────────────┘                 │
│                                                      │
│ ┌─ DAMAGE ─────────────────────────┐                 │
│ │ cat.jpg:                         │                 │
│ │                                   │                 │
│ │ ████████████░░░░░░  4/6 chunks   │                 │
│ │                                   │                 │
│ │ Lost: D3 (Sat-3), D4 (Sat-4)    │                 │
│ │ Surviving: D1, D2, P1, P2       │                 │
│ │ Need: 4 (k=4)  Have: 4          │                 │
│ │ Status: RECOVERABLE ✅           │                 │
│ │ (exactly at threshold!)          │                 │
│ └───────────────────────────────────┘                 │
│                                                      │
│ ┌─ REBALANCE ──────────────────────┐                 │
│ │ Regenerating lost chunks...      │                 │
│ │                                   │                 │
│ │ D3: reconstruct from D1+D2+P1+P2│                 │
│ │     ████████████████████ ✅       │                 │
│ │     → placed on Sat-5           │                 │
│ │                                   │                 │
│ │ D4: reconstruct from D1+D2+P1+P2│                 │
│ │     ████████████████████ ✅       │                 │
│ │     → placed on Sat-0           │                 │
│ │                                   │                 │
│ │ Constellation healed.           │                 │
│ │ Chunks now on: S0, S1, S2, S5   │                 │
│ └───────────────────────────────────┘                 │
└──────────────────────────────────────────────────────┘
```

### Scenario: Orbital Shift (DTN Wait)

```
┌─ 🕐 ORBITAL SHIFT ─────────────────────────────────┐
│ Not enough chunks reachable. Waiting for contact.   │
│ Time: 30:00 | S3,S4 offline | S2,S5 far side       │
└─────────────────────────────────────────────────────┘

┌─ 📥 DOWNLOAD cat.jpg ─────── 12:02:30 ──────────────┐
│                                                      │
│ ┌─ VISIBILITY (t=30:00) ──────────┐                  │
│ │ 🟢 DIRECT   Sat-0 (D1)          │                  │
│ │ 🟢 DIRECT   Sat-1 (D2)          │                  │
│ │ 🔴 OFFLINE  Sat-3, Sat-4        │                  │
│ │ ⚫ FAR SIDE  Sat-2 (P1)          │                  │
│ │ ⚫ FAR SIDE  Sat-5 (P2)          │                  │
│ │                                   │                  │
│ │ Reachable: 2 | Need: 4          │                  │
│ │ ⛔ INSUFFICIENT                   │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ DTN STORE-AND-WAIT ────────────┐                  │
│ │                                   │                  │
│ │ Consulting contact plan...       │                  │
│ │                                   │                  │
│ │ Sat-2 enters visibility at t=42:30│                 │
│ │   └─ has chunk P1                │                  │
│ │ Sat-5 enters visibility at t=48:45│                 │
│ │   └─ has chunk P2                │                  │
│ │                                   │                  │
│ │ Earliest 4-chunk download: t=42:30│                 │
│ │ (D1 + D2 cached, P1 at 42:30)   │                  │
│ │                                   │                  │
│ │ ⏳ Waiting for orbital contact... │                  │
│ │    ETA: 12 min 30 sec            │                  │
│ │    ████████░░░░░░░░░░░  38%      │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│  ──── USER FAST-FORWARDS TIME SLIDER TO 42:30 ────  │
│                                                      │
│ ┌─ CONTACT ACQUIRED ──────────────┐                  │
│ │ Sat-2 entering visibility! 🟢    │                  │
│ │ ██████████████████ Signal locked │                  │
│ │                                   │                  │
│ │ Resuming download...             │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ XFER ───────────────────────────┐                  │
│ │ D1 ← Sat-0  (cached) ✅ 0ms     │                  │
│ │ D2 ← Sat-1  (cached) ✅ 0ms     │                  │
│ │ P1 ← Sat-2  DIRECT   ✅ 4ms     │                  │
│ │ P2 ← Sat-5  (not needed)        │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ ✅ COMPLETE ────────────────────┐                  │
│ │ Downloaded after orbital wait    │                  │
│ │ DTN store-and-forward worked!    │                  │
│ │ Wait time: 12m 30s              │                  │
│ └──────────────────────────────────┘                  │
└──────────────────────────────────────────────────────┘
```

### Scenario: Data Mule

```
┌─ 🛰️ DATA MULE ─────────────────────────────────────┐
│ Satellite carries data physically into range        │
│ Time: 15:00 | Sat-4 offline                         │
└─────────────────────────────────────────────────────┘

┌─ 📥 DOWNLOAD cat.jpg ─────── 12:03:00 ──────────────┐
│                                                      │
│ ┌─ STRATEGY ───────────────────────┐                  │
│ │ Need: P2 from Sat-5              │                  │
│ │ Sat-5: NOT visible to ground     │                  │
│ │ BUT: Sat-1 can reach Sat-5 via ISL│                 │
│ │ AND: Sat-1 IS visible to ground  │                  │
│ │                                   │                  │
│ │ Plan:                             │                  │
│ │ 1. Sat-5 hands P2 to Sat-1 (ISL) │                  │
│ │ 2. Sat-1 carries P2              │                  │
│ │ 3. Sat-1 delivers P2 to Ground   │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ RELAY HANDOFF ──────────────────┐                  │
│ │ Sat-5 ═══ ISL ═══ Sat-1         │                  │
│ │ Transferring P2... ████████ ✅    │                  │
│ │                                   │                  │
│ │ Sat-1 now carrying P2 🛰️💾       │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ XFER ───────────────────────────┐                  │
│ │ P2 ← Sat-1 (carrying) DIRECT ✅  │                  │
│ │ Data mule delivery complete!     │                  │
│ └───────────────────────────────────┘                  │
│                                                      │
│ ┌─ ✅ COMPLETE ────────────────────┐                  │
│ │ Satellite physically carried data│                  │
│ │ Relay: Sat-5 → Sat-1 → Ground   │                  │
│ └──────────────────────────────────┘                  │
└──────────────────────────────────────────────────────┘
```

---

## 11. Adding More Satellites — Configuration

Satellites are defined in a single config file. Adding more = adding array entries:

```typescript
// src/config/constellation.ts

export interface SatelliteConfig {
  id: string;
  plane: number;            // orbital plane index
  phaseOffset: number;      // degrees, position in orbit at t=0
  // Orbital params (shared per plane, but can override per sat)
  altitude?: number;        // km above Earth (default: 550)
  inclination?: number;     // degrees (default: 53)
}

export interface ConstellationConfig {
  name: string;
  planes: {
    id: number;
    raan: number;           // right ascension of ascending node (degrees)
    inclination: number;    // degrees
    altitude: number;       // km
  }[];
  satellites: SatelliteConfig[];
  islMaxRange: number;      // km, max inter-satellite link distance
  groundStation: {
    lat: number;
    lon: number;
    elevationMin: number;   // degrees, min elevation angle for visibility
  };
  erasure: {
    k: number;              // data chunks
    m: number;              // parity chunks
  };
}

// DEFAULT: 6 satellites, 2 planes (Starlink-like)
export const DEFAULT_CONSTELLATION: ConstellationConfig = {
  name: 'COSMEON-6',
  planes: [
    { id: 0, raan: 0,  inclination: 53, altitude: 550 },
    { id: 1, raan: 60, inclination: 53, altitude: 550 },
  ],
  satellites: [
    { id: 'sat-0', plane: 0, phaseOffset: 0 },
    { id: 'sat-1', plane: 0, phaseOffset: 120 },
    { id: 'sat-2', plane: 0, phaseOffset: 240 },
    { id: 'sat-3', plane: 1, phaseOffset: 60 },
    { id: 'sat-4', plane: 1, phaseOffset: 180 },
    { id: 'sat-5', plane: 1, phaseOffset: 300 },
  ],
  islMaxRange: 3000,
  groundStation: { lat: 28.6, lon: 77.2, elevationMin: 10 },
  erasure: { k: 4, m: 2 },
};

// EXPANDED: 12 satellites, 3 planes
export const EXPANDED_CONSTELLATION: ConstellationConfig = {
  name: 'COSMEON-12',
  planes: [
    { id: 0, raan: 0,   inclination: 53, altitude: 550 },
    { id: 1, raan: 60,  inclination: 53, altitude: 550 },
    { id: 2, raan: 120, inclination: 53, altitude: 550 },
  ],
  satellites: [
    { id: 'sat-0',  plane: 0, phaseOffset: 0 },
    { id: 'sat-1',  plane: 0, phaseOffset: 90 },
    { id: 'sat-2',  plane: 0, phaseOffset: 180 },
    { id: 'sat-3',  plane: 0, phaseOffset: 270 },
    { id: 'sat-4',  plane: 1, phaseOffset: 45 },
    { id: 'sat-5',  plane: 1, phaseOffset: 135 },
    { id: 'sat-6',  plane: 1, phaseOffset: 225 },
    { id: 'sat-7',  plane: 1, phaseOffset: 315 },
    { id: 'sat-8',  plane: 2, phaseOffset: 30 },
    { id: 'sat-9',  plane: 2, phaseOffset: 120 },
    { id: 'sat-10', plane: 2, phaseOffset: 210 },
    { id: 'sat-11', plane: 2, phaseOffset: 300 },
  ],
  islMaxRange: 3000,
  groundStation: { lat: 28.6, lon: 77.2, elevationMin: 10 },
  erasure: { k: 8, m: 4 },
};
```

The 3D scene and backend both read from this config. Changing the constellation = swapping the config object. InstancedMesh handles any satellite count with 1 draw call.

---

## 12. Complete Component Tree & File Structure

```
App
├── Header
│   ├── Logo ("COSMEON FS-LITE")
│   ├── OrbitalTimeSlider (0:00 — 90:00 draggable + play/skip buttons)
│   └── PlaybackSpeedControls (0.01x, 0.1x, 1x, 10x, pause, step)
│
├── Routes (React Router, 2 routes)
│   │
│   ├── "/" — MissionControl (Page 1)
│   │   ├── MainContent (flex row, full remaining height)
│   │   │   │
│   │   │   ├── NetworkView (55%) ─── R3F <Canvas>
│   │   │   │   ├── WireframeEarth
│   │   │   │   ├── OrbitalPaths
│   │   │   │   ├── Satellites (InstancedMesh)
│   │   │   │   ├── SatelliteLabels (Html overlays)
│   │   │   │   ├── ISLLinks (dynamic LineSegments)
│   │   │   │   ├── GroundStation + VisibilityCone
│   │   │   │   ├── TransferParticles (InstancedMesh, pooled)
│   │   │   │   ├── RelayPathHighlight
│   │   │   │   ├── NarrationOverlay (scenario text)
│   │   │   │   └── OrbitControls (drei)
│   │   │   │
│   │   │   └── LiveLog (45%) ─── Scrollable DOM
│   │   │       ├── OperationBlock
│   │   │       │   ├── LogCard (CHUNK/ENCODE/HASH/PLACE/ROUTE/XFER/VERIFY/etc.)
│   │   │       │   ├── LogCard
│   │   │       │   └── ProgressBar (active transfers)
│   │   │       └── AutoScrollAnchor
│   │   │
│   │   └── BottomBar
│   │       ├── ScenarioBar (6 preset buttons)
│   │       ├── ActionButtons (Upload, Download, Kill Satellite, Rebalance)
│   │       ├── FileList (uploaded files)
│   │       └── SatelliteStatusDots
│   │
│   └── "/details" — DetailsPage (Page 2)
│       ├── ContactTimeline (Gantt chart, HTML Canvas or recharts)
│       ├── SatellitePositionTable (live XYZ table)
│       ├── ChunkDistributionTable (which chunk → which sat)
│       └── OperationHistory (collapsible past operations)
│
└── Providers
    ├── CosmeonStoreProvider (Zustand)
    └── SocketProvider (Socket.io client)
```

### File Structure

```
frontend/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.ts
├── tsconfig.json
│
├── public/
│   └── (empty — no textures needed for wireframe)
│
├── src/
│   ├── App.tsx                         — Router + layout shell
│   ├── main.tsx                        — Vite entry, mount React
│   │
│   ├── config/
│   │   ├── constellation.ts            — Satellite definitions, orbital params
│   │   ├── scenarios.ts                — 6 scenario presets
│   │   └── theme.ts                    — Color tokens, CSS variables
│   │
│   ├── engine/
│   │   ├── EventPlayer.ts              — Playback queue, speed control, pause/step
│   │   ├── EventTypes.ts               — TypeScript interfaces for all event types
│   │   ├── OrbitalMechanics.ts         — computeSatellitePosition(sat, time)
│   │   ├── ContactPlan.ts              — Pre-compute contact windows from orbits
│   │   └── ISLTopology.ts              — Compute which sats can see each other
│   │
│   ├── store/
│   │   └── useCosmeonStore.ts          — Zustand: satellites, files, events, UI state
│   │
│   ├── hooks/
│   │   ├── useEventStream.ts           — WebSocket → EventPlayer → store
│   │   ├── useOrbitalTime.ts           — Orbital clock (Clock 1)
│   │   └── usePlayback.ts              — Animation speed (Clock 2)
│   │
│   ├── pages/
│   │   ├── MissionControl.tsx          — Page 1 layout
│   │   └── DetailsPage.tsx             — Page 2 layout
│   │
│   ├── components/
│   │   ├── Header.tsx                  — Logo + time slider + speed controls
│   │   ├── BottomBar.tsx               — Scenarios + actions + status
│   │   │
│   │   ├── network/                    — 3D visualization (R3F)
│   │   │   ├── NetworkView.tsx         — <Canvas> wrapper, camera, lights
│   │   │   ├── WireframeEarth.tsx      — Wireframe sphere (15 lines)
│   │   │   ├── OrbitalPaths.tsx        — Orbital plane rings
│   │   │   ├── Satellites.tsx          — InstancedMesh, position animation
│   │   │   ├── SatelliteLabels.tsx     — drei <Html> text labels
│   │   │   ├── ISLLinks.tsx            — Dynamic line segments
│   │   │   ├── GroundStation.tsx       — Marker + visibility cone
│   │   │   ├── TransferParticles.tsx   — Pooled instanced particles
│   │   │   ├── RelayPath.tsx           — Highlighted CGR route
│   │   │   └── NarrationOverlay.tsx    — Scenario text overlay
│   │   │
│   │   ├── log/                        — Live algorithm log (DOM)
│   │   │   ├── LiveLog.tsx             — Scrollable container
│   │   │   ├── OperationBlock.tsx      — Grouped events per operation
│   │   │   ├── LogCard.tsx             — Styled event card (all types)
│   │   │   └── ProgressBar.tsx         — Animated transfer progress
│   │   │
│   │   ├── controls/                   — UI controls
│   │   │   ├── OrbitalTimeSlider.tsx   — Time slider (Clock 1)
│   │   │   ├── PlaybackControls.tsx    — Speed buttons (Clock 2)
│   │   │   ├── ScenarioBar.tsx         — 6 scenario preset buttons
│   │   │   ├── ActionButtons.tsx       — Upload/Download/Kill/Rebalance
│   │   │   └── FileList.tsx            — Uploaded files list
│   │   │
│   │   └── details/                    — Page 2 components
│   │       ├── ContactTimeline.tsx     — Gantt chart (Canvas or recharts)
│   │       ├── SatPositionTable.tsx    — Live XYZ coordinate table
│   │       ├── ChunkDistTable.tsx      — Chunk → satellite mapping
│   │       └── OperationHistory.tsx    — Past operations list
│   │
│   └── styles/
│       └── globals.css                 — Tailwind base + custom properties
│                                         + scrollbar styles + glow keyframes
```

---

## 13. Complete Tech Stack

### Frontend Dependencies

```json
{
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.x",

    "@react-three/fiber": "^9.x",
    "@react-three/drei": "^10.x",
    "three": "^0.172.x",

    "zustand": "^5.x",
    "socket.io-client": "^4.x",

    "recharts": "^2.x"
  },
  "devDependencies": {
    "vite": "^6.x",
    "typescript": "^5.x",
    "@types/react": "^19.x",
    "@types/three": "^0.172.x",

    "tailwindcss": "^4.x",
    "@tailwindcss/vite": "^4.x",

    "eslint": "^9.x"
  }
}
```

| Package | Purpose | Size |
|---|---|---|
| react + react-dom | UI framework | ~40KB gzipped |
| react-router-dom | Page 1 ↔ Page 2 navigation | ~14KB |
| @react-three/fiber | React renderer for Three.js | ~30KB |
| @react-three/drei | Helpers: OrbitControls, Line, Html | Tree-shakeable |
| three | 3D engine | ~150KB gzipped |
| zustand | Global state (satellites, events, UI) | ~1.5KB |
| socket.io-client | WebSocket for real-time events | ~25KB |
| recharts | Contact timeline Gantt chart (Page 2) | ~60KB (optional, can use Canvas) |
| tailwindcss | Utility CSS | 0 runtime (build-time only) |
| vite | Dev server + bundler | Build tool only |

**Total frontend bundle (estimated): ~320KB gzipped.** This loads in <1 second on any connection.

### Backend Dependencies (for reference — detailed in RESEARCH.md)

```
express          — HTTP API
socket.io        — WebSocket server (emits events to frontend)
better-sqlite3   — Metadata store
reed-solomon-erasure or galois — Erasure coding
crypto (built-in) — SHA-256 hashing
multer           — File upload handling
```

### Fonts

```html
<!-- Google Fonts, loaded in index.html -->
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
```

- **JetBrains Mono** — Log panel, code, hashes, technical data
- **Inter** — UI labels, buttons, headers

---

## 14. Performance Budget (Final)

### Draw Calls

```
Wireframe Earth (2 meshes):       2 draw calls
Orbital paths (2-3 rings):        2-3 draw calls
Satellites (InstancedMesh):        1 draw call (any count)
ISL links (LineSegments):          1 draw call
Ground station:                    1 draw call
Visibility cone:                   1 draw call
Transfer particles (Instanced):    1 draw call (40 particles)
Relay path highlights:             1-2 draw calls
Satellite labels (Html):           0 draw calls (DOM overlay)
─────────────────────────────────────
TOTAL:                             10-12 draw calls
BUDGET:                            100+ for 60 FPS
HEADROOM:                          88+ unused
```

### Per-Frame Computation

```
Satellite positions (6-12 × sin/cos):   0.01ms
ISL link checks (15-66 pairs × dist):   0.02-0.10ms
Particle positions (40 × lerp):         0.04ms
EventPlayer.tick():                      0.01ms
3D render (10-12 draw calls):           1.5-2.5ms
React DOM (log panel):                   0ms (event-driven, not per-frame)
─────────────────────────────────────
TOTAL:                                   ~2-3ms per frame
BUDGET (60 FPS):                         16.6ms
HEADROOM:                                ~13ms unused
```

### Memory

```
Wireframe Earth:       0 bytes textures (wireframe = no texture)
Satellite geometries:  ~50KB (shared via InstancedMesh)
Particle pool:         ~20KB (pre-allocated)
Event queue (200 max): ~50KB
Zustand store:         ~10KB
─────────────────────────────────────
TOTAL:                 ~130KB runtime memory
```

### Will It Lag?

```
3D scene:    NO — 10-12 draw calls, 2-3ms/frame
Log panel:   NO — DOM updates only on events, not per-frame
Particles:   NO — 1 instanced draw call for 40 particles
WebSocket:   NO — 25-30 events per operation, ~2KB payload
Slow-mo:     NO — just changes a multiplier, zero extra cost
Time slider: NO — satellite positions are sin/cos (0.01ms for 12 sats)
Page 2:      NO — pure DOM tables, no 3D
Contact plan: NO — computed once at startup (~5ms), cached

55-60 FPS on a budget laptop.
60 FPS locked on any modern machine.
```

---

## 15. Visual Design Tokens

```css
:root {
  /* Backgrounds */
  --bg-space:      #0a0a1a;
  --bg-panel:      #0d1117;
  --bg-card:       #0a0a1a;
  --bg-header:     #111827;
  --border:        #1e293b;
  --border-glow:   #00f0ff20;

  /* Satellite Status */
  --sat-online:    #22c55e;   /* Green — online, directly visible */
  --sat-relay:     #3b82f6;   /* Blue — online, relay-reachable only */
  --sat-degraded:  #eab308;   /* Yellow — degraded */
  --sat-offline:   #ef4444;   /* Red — offline */
  --sat-far:       #6b7280;   /* Gray — not visible, not reachable */

  /* Data Transfer Particles */
  --xfer-direct:   #00f0ff;   /* Cyan — ground ↔ satellite uplink/downlink */
  --xfer-relay:    #8b5cf6;   /* Violet — satellite ↔ satellite ISL hop */
  --xfer-mule:     #fbbf24;   /* Gold — data mule / store-and-forward carry */

  /* Log Card Left Border Colors */
  --log-chunk:     #22c55e;
  --log-encode:    #eab308;
  --log-hash:      #9ca3af;
  --log-place:     #06b6d4;
  --log-route:     #00f0ff;
  --log-xfer:      #8b5cf6;
  --log-verify:    #22c55e;
  --log-error:     #ef4444;
  --log-impact:    #ef4444;
  --log-damage:    #fbbf24;
  --log-recover:   #fbbf24;
  --log-dtn:       #fbbf24;
  --log-done:      #22c55e;

  /* 3D Scene */
  --globe-wire:    #1a1a2e;
  --orbital-path:  rgba(255, 255, 255, 0.08);
  --isl-idle:      rgba(0, 240, 255, 0.25);
  --isl-active:    rgba(0, 240, 255, 1.0);
  --ground-vis:    rgba(34, 197, 94, 0.06);

  /* Typography */
  --font-mono:     'JetBrains Mono', monospace;
  --font-ui:       'Inter', sans-serif;
}

/* Custom scrollbar for log panel */
.log-panel::-webkit-scrollbar { width: 6px; }
.log-panel::-webkit-scrollbar-track { background: var(--bg-panel); }
.log-panel::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }

/* Glow animation for error cards */
@keyframes pulse-red {
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
  50% { box-shadow: 0 0 8px 2px rgba(239, 68, 68, 0.3); }
}

/* Glow animation for active ISL transfer */
@keyframes pulse-cyan {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 0.8; }
}

/* Card entrance animation */
@keyframes slide-in-right {
  from { transform: translateX(20px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}
.log-card-enter { animation: slide-in-right 150ms ease-out; }
```

---

## 16. Implementation Priority

### Must-Have (Demo-ready)

| Component | Est. Hours | Why |
|---|---|---|
| Vite + React + Tailwind + R3F scaffold | 1 | Foundation |
| Zustand store + socket.io client | 1 | State + real-time events |
| WireframeEarth + OrbitalPaths | 1 | The globe |
| Satellites (InstancedMesh + orbital positions) | 1.5 | Moving dots |
| ISLLinks (dynamic) | 1 | Shows topology |
| GroundStation + VisibilityCone | 0.5 | Shows coverage |
| TransferParticles (pooled) | 2 | THE visual — data moving |
| EventPlayer (speed/pause/step) | 1.5 | Slow-mo system |
| LiveLog + LogCard (all card types) | 2 | THE algorithm explainer |
| Header (time slider + speed controls) | 1 | Two clocks |
| BottomBar (actions + status) | 1 | Controls |
| ScenarioBar + 3 key scenarios | 1.5 | Demo flow |
| **TOTAL** | **~15 hours** | |

### Nice-to-Have (Polish)

| Component | Est. Hours |
|---|---|
| Page 2: Contact Timeline (Gantt) | 2 |
| Page 2: Satellite Position Table | 1 |
| Page 2: Operation History | 1.5 |
| SatelliteLabels (Html overlays) | 0.5 |
| RelayPath highlights | 1 |
| NarrationOverlay for scenarios | 0.5 |
| Remaining 3 scenarios | 1 |
| Log card entrance animations | 0.5 |
| Error card glow animation | 0.5 |
| **TOTAL** | **~8.5 hours** |

### Skip for Hackathon

| Feature | Why Skip |
|---|---|
| Post-processing (bloom, SSAO) | Eats FPS, no judge value |
| Realistic Earth texture | Wireframe looks better for this project |
| Satellite 3D models | Dots are cleaner and communicate better |
| Sound effects | Cool but distraction |
| Mobile responsive | Demo is on a laptop |
| Dark/light theme toggle | Always dark, it's space |
| i18n | English only |

---

## 17. Summary

```
PROJECT:   Orbital File System — algorithms are the product
PAGES:     2 (Mission Control + Details)
PAGE 1:    55% wireframe 3D + 45% live algorithm log, single page
PAGE 2:    Contact timeline + position table + chunk map + history
GLOBE:     3D wireframe mesh, rotate/zoom, satellites orbit on rings
ISL:       Dynamic lines showing inter-satellite laser links
PARTICLES: Cyan (direct), violet (relay), gold (data mule)
LOG:       Styled cards with colors, progress bars, mini path diagrams
TIME:      Two independent clocks (orbital position + animation speed)
SLOW-MO:   Algorithm runs at full speed, frontend replays at any speed
SCENARIOS: 6 presets (Golden, Eclipse, Flare, Cascade, Orbital Shift, Mule)
SATS:      Configurable (6 default, easy to add more via config array)
PERF:      10-12 draw calls, 2-3ms/frame, 60 FPS on budget hardware
STACK:     React 19 + Vite + R3F + drei + Tailwind + Zustand + Socket.io
BUNDLE:    ~320KB gzipped total
NEW DEPS:  Zustand (1.5KB) + recharts (optional, Page 2 only)
```

The frontend answers one question for judges: **"Show me your algorithm working."**

They see chunks fly between satellites. They read the log explaining every step. They watch relay paths light up when direct links are unavailable. They see erasure coding reconstruct missing data after a solar flare. They fast-forward time and watch satellites orbit into new positions, changing everything about how the system routes data.

The wireframe globe is the stage. The data transfers are the performance. The algorithm log is the script.

---

*Complete frontend design for COSMEON FS-LITE, February 2026.*
*Built for: algorithm transparency, demo readability, zero lag, hackathon victory.*
