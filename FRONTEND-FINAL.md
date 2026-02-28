# COSMEON FS-LITE — Final Frontend Design

### Data Transfer Visualization First, Pretty Graphics Second

---

## 1. The Core Idea

The frontend is a **network packet visualizer in space**. Think Wireshark meets a space sim.

The star of the show is NOT the globe — it's watching **data move between nodes in real-time**. The globe is just the skeleton that gives structure to the visualization.

```
What judges should remember:

  "I could SEE the file being split, I could SEE the chunks
   flying between satellites, I could SEE the relay path
   light up, I could SEE erasure coding reconstruct the
   missing pieces. And the log told me exactly what
   algorithm was running at each moment."
```

---

## 2. The Architecture: Event Queue (Algorithm ≠ Animation)

This is the critical design decision: **the algorithm and the animation are decoupled**.

```
BACKEND (runs at full speed):
  Upload file
    → Split into chunks (instant)
    → Erasure encode (instant)
    → Hash each chunk (instant)
    → Compute placement via consistent hashing (instant)
    → Compute relay routes via CGR (instant)
    → Write chunks to satellite storage (instant)
    → Total real time: ~50-200ms

  WHILE doing all this, the backend EMITS EVENTS:
    { type: 'chunk_created', chunkId: 'D1', size: 256000, t: 12 }
    { type: 'hash_computed', chunkId: 'D1', hash: '0xa3f2...', t: 14 }
    { type: 'placement_decided', chunkId: 'D1', target: 'sat-0', method: 'direct', t: 15 }
    { type: 'transfer_start', chunkId: 'D1', from: 'ground', to: 'sat-0', t: 16 }
    { type: 'transfer_complete', chunkId: 'D1', latency: 5, t: 21 }
    ...

FRONTEND (plays back events at chosen speed):
  Events arrive via WebSocket
  Queued in an event buffer
  Played back at:
    1x speed  → real-time (things happen in ms, very fast)
    0.1x      → slow-mo (each transfer takes ~1-2 seconds visually)
    0.01x     → step-by-step (each event takes ~5 seconds, fully readable)
    PAUSED    → freeze, inspect current state, step forward manually
```

**Why this matters:**
- The algorithm runs at full speed — no performance compromise
- The animation replays events — you choose how fast to watch
- Judges can watch in slow-mo during the demo
- The system ACTUALLY works at real speed (you can show this too)

```typescript
// Event queue concept
interface CosmeonEvent {
  type: string;
  timestamp: number;      // actual ms when it happened
  data: Record<string, any>;
}

class EventPlayer {
  private queue: CosmeonEvent[] = [];
  private playbackSpeed: number = 0.1;  // 10x slower than real
  private currentIndex: number = 0;
  private paused: boolean = false;

  addEvent(event: CosmeonEvent) {
    this.queue.push(event);
  }

  // Called every frame by useFrame
  tick(deltaTime: number) {
    if (this.paused) return null;

    const scaledTime = deltaTime * this.playbackSpeed;
    // Return next event if enough time has passed
    // ...
  }

  setSpeed(speed: number) { this.playbackSpeed = speed; }
  pause() { this.paused = true; }
  step() { /* advance one event */ }
}
```

---

## 3. Single Page — Yes, But Zoned

One page. No routing. No tabs that hide content. Everything visible, but organized into clear zones.

### The Layout

```
┌─────────────────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE                    [▶ 0.1x] [1x] [10x] [⏸ Pause] │
├──────────────────────────────────────┬──────────────────────────────┤
│                                      │                              │
│                                      │  LIVE LOG                    │
│    NETWORK VISUALIZATION             │  (monospace, terminal-style)  │
│    (wireframe globe + dots           │                              │
│     + animated transfer lines)       │  12:00:01.003                │
│                                      │  ┌─ UPLOAD cat.jpg ─────┐   │
│         .  · sat-0 ·  .             │  │                        │   │
│       ·  ╱    ║    ╲  ·            │  │ CHUNK  D1 created      │   │
│     sat-5 ═══╬═══ sat-1            │  │        256KB sha:0xa3  │   │
│     ·  ║  ╱ ·|· ╲  ║  ·           │  │                        │   │
│      · ║╱  [GND]  ╲║ ·            │  │ CHUNK  D2 created      │   │
│     sat-4 ═══╬═══ sat-2            │  │        256KB sha:0xb7  │   │
│       ·  ╲    ║    ╱  ·            │  │                        │   │
│         .  · sat-3 ·  .             │  │ ENCODE Reed-Solomon    │   │
│                                      │  │        k=4 m=2        │   │
│     ── orbital path                  │  │        P1 created     │   │
│     ═══ ISL link (active)            │  │        P2 created     │   │
│     ╫╫╫ data transfer (animated)     │  │                        │   │
│     · · visibility range             │  │ ROUTE  D1 → sat-0    │   │
│                                      │  │        [DIRECT] 3ms   │   │
│                                      │  │                        │   │
│                                      │  │ ROUTE  D3 → sat-3    │   │
│                                      │  │        [RELAY]        │   │
│                                      │  │        ground → sat-1 │   │
│                                      │  │          → sat-3      │   │
│                                      │  │        2 hops, 15ms   │   │
│                                      │  │                        │   │
│                                      │  │ XFER   ████░░ D1 67% │   │
│                                      │  │ XFER   ██░░░░ D3 33% │   │
│                                      │  └────────────────────────┘  │
│                                      │                              │
├──────────────────────────────────────┼──────────────────────────────┤
│  ACTIONS                             │  STATUS                      │
│  [📤 Upload File] [📥 Download]     │  sat-0 🟢  sat-1 🟢  sat-2🟢│
│  [💥 Solar Flare] [🔄 Rebalance]    │  sat-3 🟢  sat-4 🔴  sat-5🟡│
│  [📁 Files: cat.jpg, doc.pdf]       │  ISL: 8/12  Ground: 3 visible│
└──────────────────────────────────────┴──────────────────────────────┘
```

### Zone Breakdown

**Zone 1: Network Visualization (left, ~55% width)**
- Wireframe globe (mesh sphere, not textured)
- Satellite dots on orbital paths
- ISL links as lines between dots
- **Animated particles moving along links** when data transfers happen
- Ground station marker at bottom
- This is THE visual — the chunk particles flying between nodes

**Zone 2: Live Log (right, ~45% width)**
- Monospace terminal-style panel
- Dark background (#0d1117) with syntax-highlighted events
- Auto-scrolls as events happen
- Grouped by operation (upload/download/failure inside a bordered block)
- Shows EVERY algorithm step as it happens
- Progress bars for active transfers

**Zone 3: Controls (bottom-left)**
- Action buttons
- File list (simple clickable list)

**Zone 4: Status (bottom-right)**
- Satellite health dots (one row)
- ISL link count
- Ground visibility count

### Why Single Page Works

- Hackathon demo = one screen, one story
- No navigation means no "wait let me switch to..." during demo
- Judge sees everything at once
- The visualization and the log work together — look left to SEE it, look right to READ it

---

## 4. The Wireframe Globe — Dead Simple, Looks Great

Forget realistic Earth textures. A wireframe mesh globe actually looks MORE techy and space-themed:

```typescript
// The entire Earth component — ~15 lines
function Earth() {
  return (
    <mesh rotation={[0, 0, 0.4]}>
      <sphereGeometry args={[1, 24, 24]} />  {/* low-poly sphere */}
      <meshBasicMaterial
        color="#1a1a2e"
        wireframe={true}
        transparent={true}
        opacity={0.3}
      />
    </mesh>
  );
}
```

This gives you:

```
         .·:·:·:·:·.
       ·:·/·:·\·:·:·
     ·:·/·:·:·:·\·:·:·
    ·:·|·:·:·:·:·|·:·:·
    ·:·|·:·:·:·:·|·:·:·
     ·:·\·:·:·:·/·:·:·
       ·:·\·:·/·:·:·
         ·:·:·:·:·
```

A dark wireframe sphere with glowing dots (satellites) and bright lines (ISL/transfers) on top. The wireframe is just context — the animated lines and particles are the focus.

**Performance: ~0.5ms per frame.** A wireframe sphere with 24 segments is trivially cheap.

---

## 5. The Transfer Animation — The Star of the Show

When a chunk moves from one node to another, this is what happens visually:

### Direct Transfer (Ground → Satellite)

```
  sat-0
    ↑
    ●  ← glowing particle moving upward
    ●
    ●
    ↑
  [GND]

  Particle: small glowing dot (cyan #00f0ff)
  Trail: fading line behind the particle
  Speed: proportional to playback speed
  On arrival: brief flash/pulse at destination
```

### Relay Transfer (Ground → Sat-1 → Sat-3)

```
  sat-3
    ↑
    ●  ← particle continues (violet color for ISL hop)
    ↑
  sat-1
    ↑
    ●  ← particle starts (cyan for ground-to-sat hop)
    ↑
  [GND]

  Hop 1 (ground → sat-1): cyan particle
  Brief pause at sat-1: particle color shifts cyan → violet
  Hop 2 (sat-1 → sat-3): violet particle
  On arrival: flash at sat-3
```

### Multiple Simultaneous Transfers

During an upload, multiple chunks transfer at once. Each chunk is a separate particle:

```
         sat-0       sat-1
           ↑           ↑
           ● D1        ● D2
           ↑           ↑
                sat-3 ← ● D3 (via sat-1, relay)
                  ↑
         [GND]──────────
```

With slow-mo, you see them all moving independently, each at their own pace (direct chunks arrive faster than relayed chunks).

### Implementation

```typescript
// Particle pool — pre-create 30 particles, reuse them
const POOL_SIZE = 30;

function TransferParticles({ events }: { events: TransferEvent[] }) {
  const poolRef = useRef<THREE.InstancedMesh>(null);
  const particles = useRef<ParticleState[]>(
    Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      progress: 0,
      color: new THREE.Color(),
      speed: 1,
    }))
  );

  useFrame((_, delta) => {
    const mesh = poolRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles.current[i];
      if (!p.active) {
        // Hide inactive particles off-screen
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      } else {
        // Lerp position along the path
        p.progress += delta * p.speed * playbackSpeed;
        const pos = p.from.clone().lerp(p.to, Math.min(p.progress, 1));
        dummy.position.copy(pos);
        dummy.scale.set(0.03, 0.03, 0.03);

        if (p.progress >= 1) {
          p.active = false; // Return to pool
          // Emit arrival event
        }
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={poolRef} args={[undefined, undefined, POOL_SIZE]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color="#00f0ff" />
    </instancedMesh>
  );
}
```

**Performance: 1 draw call for ALL particles.** Instanced mesh means 30 particles = 1 GPU call.

---

## 6. The Live Log — Terminal-Style Event Stream

This is the second most important element. It tells judges WHAT algorithm is running.

### Visual Style

```
Dark background: #0d1117 (GitHub dark theme)
Font: JetBrains Mono, 13px
Border: 1px solid #1a1a2e with subtle cyan glow

Color coding per event type:
  CHUNK   → green    #22c55e
  ENCODE  → yellow   #eab308
  HASH    → gray     #9ca3af
  ROUTE   → cyan     #00f0ff
  XFER    → violet   #8b5cf6
  RELAY   → violet   #8b5cf6
  VERIFY  → green    #22c55e
  ERROR   → red      #ef4444
  RECOVER → gold     #fbbf24
```

### Log Entry Format

Each entry is a small card/block, not just a line of text:

```typescript
interface LogEntry {
  timestamp: string;     // "12:00:01.003"
  category: string;      // "CHUNK" | "ROUTE" | "XFER" | etc.
  title: string;         // "D1 → Sat-0"
  details?: string[];    // ["[DIRECT]", "3ms latency"]
  progress?: number;     // 0-100 for active transfers
}
```

Rendered as:

```
┌──────────────────────────────────┐
│ 12:00:01.003                     │
│ ROUTE  D3 → Sat-3               │
│        [RELAY via Sat-1]         │
│        Ground → Sat-1 → Sat-3   │
│        2 hops | ETA: 15ms       │
└──────────────────────────────────┘

┌──────────────────────────────────┐
│ 12:00:01.005                     │
│ XFER   D1 → Sat-0               │
│        ████████████████░░ 89%    │
│        [DIRECT] 3ms              │
└──────────────────────────────────┘
```

### React Component

```tsx
function LiveLog({ events }: { events: LogEntry[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to bottom on new events
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events.length]);

  return (
    <div className="h-full overflow-y-auto bg-[#0d1117] font-mono text-sm
                    border-l border-[#1a1a2e] p-3 space-y-2">
      {events.map((entry, i) => (
        <LogCard key={i} entry={entry} />
      ))}
      <div ref={bottomRef} />
    </div>
  );
}

function LogCard({ entry }: { entry: LogEntry }) {
  const categoryColor = {
    CHUNK: 'text-green-400',
    ENCODE: 'text-yellow-400',
    HASH: 'text-gray-400',
    ROUTE: 'text-cyan-400',
    XFER: 'text-violet-400',
    RELAY: 'text-violet-400',
    VERIFY: 'text-green-400',
    ERROR: 'text-red-400',
    RECOVER: 'text-yellow-400',
  }[entry.category] || 'text-gray-400';

  return (
    <div className="border border-[#1e293b] rounded px-3 py-2 bg-[#0a0a1a]">
      <div className="text-gray-500 text-xs">{entry.timestamp}</div>
      <div className="flex gap-2 items-baseline">
        <span className={`font-bold text-xs ${categoryColor}`}>
          {entry.category}
        </span>
        <span className="text-gray-200">{entry.title}</span>
      </div>
      {entry.details?.map((line, j) => (
        <div key={j} className="text-gray-400 text-xs ml-14">{line}</div>
      ))}
      {entry.progress !== undefined && (
        <div className="ml-14 mt-1">
          <ProgressBar value={entry.progress} />
        </div>
      )}
    </div>
  );
}
```

---

## 7. Speed Control — The Slow-Mo System

### Controls

```
┌──────────────────────────────────────────────┐
│  ⏪ 0.01x  │  ◀ 0.1x  │  ▶ 1x  │  ⏩ 10x  │  ⏸  │  ⏭ Step │
└──────────────────────────────────────────────┘

0.01x = Ultra slow-mo (each transfer visible for ~5 seconds)
0.1x  = Slow-mo (each transfer visible for ~0.5-1 second) ← DEFAULT FOR DEMO
1x    = Real-time (things flash by in milliseconds)
10x   = Fast-forward (for showing long simulations quickly)
⏸     = Pause (freeze everything, inspect state)
⏭     = Step (advance exactly one event, then pause)
```

### How It Works

```
BACKEND:
  Algorithm runs at full speed.
  Each step emits an event with a real timestamp.
  Events are sent via WebSocket to frontend.

FRONTEND:
  Events are received and pushed into EventQueue.
  EventPlayer reads from queue at playback speed.

  At 0.1x speed:
    Real event gap: 2ms (chunk D1 created at t=10ms, D2 at t=12ms)
    Displayed gap:  2ms / 0.1 = 20ms between events
    Animation duration for a transfer: 5ms real → 50ms visual

  At 0.01x speed:
    Real event gap: 2ms
    Displayed gap:  2ms / 0.01 = 200ms between events
    Animation duration: 5ms real → 500ms visual (half a second per transfer)

  At 1x speed:
    Everything happens at real speed.
    Particles zip across in milliseconds.
    Log scrolls fast.
    This shows judges: "it ACTUALLY runs this fast."

DEMO FLOW:
  1. Start at 0.1x speed — "Let me show you step by step"
  2. Upload a file — watch particles + log in slow-mo
  3. Switch to 1x — "And in real-time, that's instant"
  4. Upload again — everything flashes by in <1 second
  5. Back to 0.1x — "Now let me show you a failure..."
```

### The Key Guarantee

```
THE ALGORITHM NEVER WAITS FOR THE ANIMATION.

  Upload at 1x speed:    Backend finishes in 150ms.  Animation plays in 150ms.
  Upload at 0.1x speed:  Backend STILL finishes in 150ms.  Animation plays in 1500ms.
  Upload at 0.01x speed: Backend STILL finishes in 150ms.  Animation plays in 15000ms.

The backend result is ALREADY DONE. The frontend is just replaying the recording.
It's like a sports replay — the game already happened, you're just watching it in slow-mo.
```

---

## 8. What Happens During Each Operation — Full Visual Flow

### Upload

```
USER: Clicks [Upload], selects cat.jpg

BACKEND: (runs in ~150ms)
  → Emits 20-30 events

FRONTEND: (plays events at chosen speed)

  LOG SHOWS:                          3D SHOWS:
  ─────────                           ────────
  UPLOAD cat.jpg (2.1 MB)             (nothing yet)

  CHUNK  D1 created (256KB)           (nothing yet, chunking is internal)
  CHUNK  D2 created (256KB)
  CHUNK  D3 created (256KB)
  CHUNK  D4 created (256KB)

  ENCODE Reed-Solomon k=4 m=2        (nothing yet)
  ENCODE P1 created (parity)
  ENCODE P2 created (parity)

  HASH   D1 → sha256:0xa3f2          (nothing yet)
  HASH   D2 → sha256:0xb7e1
  ...

  PLACE  D1 → Sat-0 (ring pos 2847)  Sat-0 briefly highlights
  PLACE  D2 → Sat-1 (ring pos 1037)  Sat-1 briefly highlights
  PLACE  D3 → Sat-3 (ring pos 4521)  Sat-3 briefly highlights
  ...

  ROUTE  D1: DIRECT to Sat-0         Route line lights up
  ROUTE  D3: RELAY via Sat-1         Relay path lights up in different color
  ...

  XFER   D1 → Sat-0 [████░░] 67%    Cyan particle moves: GND → Sat-0
  XFER   D2 → Sat-1 [██░░░░] 33%    Cyan particle moves: GND → Sat-1
  XFER   D3 → Sat-1 → Sat-3 relay   Cyan then violet particle: GND→S1→S3
  ...

  XFER   D1 ✅ arrived (3ms)          Sat-0 pulses cyan briefly
  XFER   D3 ✅ arrived (15ms, relay)  Sat-3 pulses violet briefly
  ...

  MERKLE Root: 0xf7a2... ✅           Brief flash on all satellites

  DONE   cat.jpg uploaded (6 chunks
         across 6 satellites)
```

### Download with Relay

```
USER: Clicks [Download], selects cat.jpg

  LOG SHOWS:                          3D SHOWS:
  ─────────                           ────────
  DOWNLOAD cat.jpg                    (nothing yet)

  LOOKUP Chunks: 6 (k=4, m=2)        All satellites holding chunks
  LOOKUP Need any 4 of 6                briefly highlight

  VISIBILITY                          Visibility cone appears around GND
    Direct:  Sat-0, Sat-1, Sat-2     These dots glow green
    Relay:   Sat-3 (via Sat-1)       This dot glows blue
    Relay:   Sat-5 (via Sat-2)       This dot glows blue
    Offline: Sat-4                    This dot turns red/dim

  STRATEGY
    Need 4 chunks. Have 3 direct
    + 2 relay = 5 reachable.
    Fetching 3 direct + 1 relay.

  CGR    Path for D3 (Sat-3):        Relay route highlights:
         Sat-3 → Sat-1 → Ground       line Sat-3 to Sat-1 lights up
         2 hops, ~15ms                 line Sat-1 to GND lights up

  XFER   D1 ← Sat-0 [████░░]         Particle: Sat-0 → GND (cyan, downward)
  XFER   D2 ← Sat-1 [██░░░░]         Particle: Sat-1 → GND (cyan)
  XFER   P2 ← Sat-2 [███░░░]         Particle: Sat-2 → GND (cyan)
  XFER   D3 ← Sat-3 via Sat-1        Particle: Sat-3 → Sat-1 (violet)
                                       then Sat-1 → GND (cyan)

  XFER   D1 ✅ 3ms                    GND pulses
  XFER   D2 ✅ 4ms                    GND pulses
  XFER   P2 ✅ 5ms                    GND pulses
  XFER   D3 ✅ 15ms (relayed)         GND pulses (bigger pulse — relay arrived!)

  DECODE Reed-Solomon                  Brief glow effect at GND
         Input: D1, D2, D3, P2
         Output: Original file ✅

  VERIFY Merkle root matches ✅        Flash on GND
  VERIFY File hash matches ✅

  DONE   cat.jpg downloaded
         3 direct + 1 relay
         Total: 23ms
```

### Solar Flare (Failure)

```
USER: Clicks [💥 Solar Flare]

  LOG SHOWS:                          3D SHOWS:
  ─────────                           ────────
  ⚠️ SOLAR FLARE                      Screen briefly flashes gold/orange

  IMPACT Orbital Plane 1 hit          Sat-3 and Sat-4 turn red
  IMPACT Sat-3 OFFLINE                ISL links from Sat-3 disappear
  IMPACT Sat-4 OFFLINE                ISL links from Sat-4 disappear
                                       Brief red pulse animation

  DAMAGE Files affected: 1
  DAMAGE cat.jpg:
         Lost: D3 (Sat-3)
               D4 (Sat-4)
         Surviving: 4 of 6
         Min needed: 4
         Status: RECOVERABLE ✅

  REBALANCE Starting...               Surviving satellites glow
  REBALANCE Regenerate D3             Particles converge at Sat-0
            from D1+D2+D4+P2          (showing erasure reconstruction)
  REBALANCE Place D3 → Sat-5          Particle: Sat-0 → Sat-5
  REBALANCE Regenerate D4
            Place D4 → Sat-0

  HEALED cat.jpg fully redundant     All surviving sats pulse green
         again (4 surviving sats)
```

---

## 9. Complete Component Tree

```
App
├── Header
│   ├── Logo ("COSMEON FS-LITE")
│   └── SpeedControls (0.01x, 0.1x, 1x, 10x, pause, step)
│
├── MainContent (flex row, full height)
│   │
│   ├── NetworkView (55% width) ─── React Three Fiber Canvas
│   │   ├── WireframeEarth (mesh sphere, wireframe material)
│   │   ├── OrbitalPaths (line geometries, 1 per orbital plane)
│   │   ├── Satellites (InstancedMesh, 6 dots)
│   │   ├── ISLLinks (line segments, dynamic show/hide)
│   │   ├── GroundStation (small cone/marker)
│   │   ├── VisibilityCone (translucent cone, shown during download)
│   │   ├── TransferParticles (InstancedMesh, pooled 30 particles)
│   │   ├── RelayPathHighlight (glowing line along active relay routes)
│   │   └── OrbitControls (rotate/zoom the view)
│   │
│   └── LiveLog (45% width) ─── Scrollable DOM panel
│       ├── OperationBlock (bordered group per upload/download/failure)
│       │   ├── LogEntry (timestamp + category + title + details)
│       │   ├── LogEntry
│       │   ├── ProgressBar (for active transfers)
│       │   └── LogEntry
│       └── AutoScroll (keeps latest entry in view)
│
└── BottomBar (fixed height, ~60px)
    ├── Actions (Upload, Download, Solar Flare, Rebalance buttons)
    ├── FileList (simple horizontal list of uploaded files)
    └── SatelliteStatus (6 colored dots with labels)
```

### File Structure

```
src/
├── App.tsx                     — Layout shell
├── main.tsx                    — Vite entry
│
├── components/
│   ├── Header.tsx              — Logo + speed controls
│   ├── BottomBar.tsx           — Actions + file list + status dots
│   │
│   ├── network/                — 3D visualization zone
│   │   ├── NetworkView.tsx     — R3F Canvas wrapper
│   │   ├── WireframeEarth.tsx  — Wireframe sphere
│   │   ├── Satellites.tsx      — InstancedMesh, animated positions
│   │   ├── OrbitalPaths.tsx    — Line geometries for orbits
│   │   ├── ISLLinks.tsx        — Dynamic inter-satellite lines
│   │   ├── GroundStation.tsx   — Ground marker + visibility cone
│   │   ├── TransferParticles.tsx — Pooled animated particles
│   │   └── RelayPath.tsx       — Highlighted relay route lines
│   │
│   └── log/                    — Live log zone
│       ├── LiveLog.tsx         — Scrollable container
│       ├── LogCard.tsx         — Individual event card
│       └── ProgressBar.tsx     — Transfer progress bar
│
├── engine/                     — Event system (no 3D dependency)
│   ├── EventPlayer.ts          — Playback speed, queue, pause/step
│   ├── EventTypes.ts           — TypeScript interfaces for all events
│   └── useEventStream.ts       — Hook: WebSocket → EventPlayer → components
│
├── store/                      — State management
│   └── useCosmeonStore.ts      — Zustand store (satellites, files, events)
│
└── styles/
    └── globals.css             — Tailwind + custom scrollbar + glow effects
```

---

## 10. Tech Stack Fit

Everything uses what RESEARCH.md already recommends:

| Need | Solution | Already in Plan? |
|---|---|---|
| 3D wireframe globe | React Three Fiber + drei | Yes (R3F was planned) |
| Satellite animation | useFrame + InstancedMesh | Yes (R3F) |
| Transfer particles | InstancedMesh + object pool | Yes (R3F) |
| Live log panel | React + Tailwind CSS | Yes (both planned) |
| Speed control | Custom EventPlayer class | New (lightweight, no deps) |
| Real-time events | Socket.io | Yes (planned) |
| State management | Zustand | New (tiny, 1.5KB, better than useState for shared state) |
| Monospace font | JetBrains Mono (Google Fonts) | Swap from Space Mono (same weight) |

**New dependencies: only Zustand (~1.5KB).** Everything else was already planned.

---

## 11. Performance Guarantee

### Draw Call Budget

```
Wireframe Earth:         1 draw call
Satellite InstancedMesh: 1 draw call (all 6 satellites)
Orbital paths (merged):  1 draw call
ISL links (merged):      1 draw call
Ground station:          1 draw call
Transfer particles:      1 draw call (all 30 particles, instanced)
Relay path highlights:   1-2 draw calls
Visibility cone:         1 draw call
────────────────────────────────────
TOTAL:                   8-9 draw calls

Budget:                  100+ draw calls for 60 FPS
Headroom:                91+ draw calls unused
```

### Per-Frame Computation

```
Satellite positions (6x sin/cos):     0.01ms
Particle positions (30x lerp):        0.03ms
ISL link visibility (15 pairs):       0.05ms
3D render (8 draw calls):             1-2ms
DOM (log panel, React):               0ms (only updates on new event)
────────────────────────────────────
TOTAL:                                ~1-2ms per frame

Budget (60 FPS):                      16.6ms
Headroom:                             ~14ms unused
```

### Texture Memory

```
Wireframe Earth:        0 bytes (no texture, just wireframe)
Satellite glow sprite:  ~50KB
Particle glow sprite:   ~50KB
────────────────────────────────────
TOTAL:                  ~100KB

VS textured Earth:      ~2-8MB

Wireframe saves 95%+ GPU memory.
```

### Event Throughput

```
Typical upload (6 chunks): ~25-30 events
Events per second at 0.1x: ~2-3 events/sec (smooth)
Events per second at 1x:   ~200 events/sec (DOM can handle this)
Events per second at 10x:  ~2000 events/sec (batch DOM updates)

React can handle 2000 DOM updates/sec easily with proper virtualization.
At worst, cap log at 200 visible entries and virtualize.
```

### Verdict

```
WILL IT LAG?

  3D scene: NO (8 draw calls, 1-2ms/frame — trivially small)
  Log panel: NO (DOM text updates, React handles easily)
  Particles: NO (instanced, 1 draw call for 30 particles)
  WebSocket: NO (25-30 events per operation, tiny payload)
  Slow-mo: NO (just changes playback multiplier, zero extra cost)

  This will run at 55-60 FPS on a budget laptop.
  On a modern laptop, it won't even warm the CPU.
```

---

## 12. Visual Design Tokens

```css
/* Background */
--bg-space:      #0a0a1a;    /* Main background */
--bg-panel:      #0d1117;    /* Log panel background */
--bg-card:       #0a0a1a;    /* Log card background */
--border:        #1e293b;    /* Panel borders */

/* Satellite Status */
--sat-online:    #22c55e;    /* Green — online, visible */
--sat-relay:     #3b82f6;    /* Blue — online, relay only */
--sat-degraded:  #eab308;    /* Yellow — degraded */
--sat-offline:   #ef4444;    /* Red — offline */

/* Data Transfer */
--xfer-direct:   #00f0ff;    /* Cyan — ground ↔ satellite */
--xfer-relay:    #8b5cf6;    /* Violet — satellite ↔ satellite */
--xfer-carry:    #fbbf24;    /* Gold — data mule / store-and-forward */

/* Log Categories */
--log-chunk:     #22c55e;    /* Green */
--log-encode:    #eab308;    /* Yellow */
--log-hash:      #9ca3af;    /* Gray */
--log-route:     #00f0ff;    /* Cyan */
--log-xfer:      #8b5cf6;    /* Violet */
--log-verify:    #22c55e;    /* Green */
--log-error:     #ef4444;    /* Red */
--log-recover:   #fbbf24;    /* Gold */

/* Wireframe Globe */
--globe-wire:    #1a1a2e;    /* Dark blue-gray, 30% opacity */
--orbital-path:  #ffffff15;  /* White, 8% opacity */
--isl-link:      #00f0ff40;  /* Cyan, 25% opacity (idle) */
--isl-active:    #00f0ff;    /* Cyan, 100% (data flowing) */

/* Typography */
--font-mono:     'JetBrains Mono', monospace;
--font-ui:       'Inter', sans-serif;
```

---

## 13. Summary

```
LAYOUT:           Single page. 55% wireframe 3D (left) + 45% live log (right).
GLOBE:            Wireframe mesh, not textured. Dark, minimal, techy.
FOCUS:            Data transfer particles + algorithm log, not graphics.
SLOW-MO:          EventPlayer decouples algorithm (instant) from animation (any speed).
LOG:              Terminal-style, color-coded cards, auto-scrolling.
PERFORMANCE:      8 draw calls, 1-2ms/frame, 100KB textures. Won't lag anywhere.
TECH STACK:       R3F + Tailwind + Socket.io + Zustand. One new 1.5KB dependency.
IMPLEMENTABLE:    Yes. Every component above is straightforward R3F + React.
                  Wireframe globe = 15 lines of code.
                  Particles = instanced mesh with lerp.
                  Log = styled divs with auto-scroll.
```

The whole frontend tells one story: **"Watch the data move through space."**

---

*Final frontend design for COSMEON FS-LITE, February 2026.*
*Optimized for algorithm transparency, demo readability, and zero lag.*
