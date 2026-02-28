# COSMEON FS-LITE — Frontend Design & Layout Options

### Making Algorithms Visible, Not Cluttered

---

## 1. The Core Problem With the Original Layout

The dashboard layout from RESEARCH.md tries to fit **everything on one screen**:

```
3D Scene + Node Status + Actions + File Registry + Chunk Distribution + Contact Timeline
```

That's **6 panels** competing for attention. On a 1920x1080 screen, each panel gets ~320x540 pixels — too small for any of them to be readable. Judges at a hackathon are watching from 3-6 feet away. They need to see ONE thing clearly, not six things squished.

**The fix: Show ONE thing at a time, with context.**

---

## 2. Design Principles

Before layouts, let's agree on what matters:

### For Judges
1. **Algorithm transparency** — They need to SEE what's happening step-by-step, not just the result
2. **One focal point** — At any moment, one thing should dominate the screen
3. **Progressive revelation** — Show complexity gradually, not all at once
4. **Real-time narration** — Text/logs that explain what the system is doing RIGHT NOW

### For Performance
1. **3D scene should be simple** — Earth + dots + lines, not AAA graphics
2. **Animate only what's changing** — Don't re-render the whole scene every frame
3. **Defer heavy work** — Contact plans computed once, not per frame
4. **Pool particles** — Pre-allocate, reuse, never create/destroy mid-animation

---

## 3. Layout Options

### Option A: "Mission Control" — Split Screen with Live Log

```
┌──────────────────────────────────┬─────────────────────────┐
│                                  │                         │
│                                  │   MISSION LOG           │
│        3D ORBITAL VIEW           │   (scrolling terminal)  │
│        (65% width)               │                         │
│                                  │   > Uploading cat.jpg   │
│   Earth + satellites + ISL       │   > Splitting into 6    │
│   lines + chunk particles        │     chunks (256KB each) │
│                                  │   > Erasure coding:     │
│                                  │     k=4, m=2            │
│                                  │   > Chunk D1 → Sat-0    │
│                                  │     [DIRECT] 3ms        │
│                                  │   > Chunk D4 → Sat-4    │
│                                  │     [RELAY via Sat-1]   │
│                                  │     hop 1: Sat-1 → Sat-4│
│                                  │     hop 2: Ground ← Sat1│
│                                  │     total: 15ms         │
│                                  │   > ✓ File reconstructed│
│                                  │                         │
├──────────────────────────────────┤   > Merkle root verified│
│  [Upload] [Download] [💥 Flare] │   > SHA-256: 0xab3f...  │
│  Sat-0 🟢 Sat-1 🟢 Sat-2 🟢   │                         │
│  Sat-3 🟢 Sat-4 🔴 Sat-5 🟡   │                         │
└──────────────────────────────────┴─────────────────────────┘
```

**Why this works:**
- 3D scene is the hero (65% of screen) — visible from across the room
- Mission log is the "algorithm explainer" — judges can READ what's happening
- Controls are minimal, at the bottom — out of the way
- Satellite status is a single row of dots — glanceable

**The mission log is key.** Every algorithm step prints a line:
```
[CHUNKING]    Split into 4 data + 2 parity chunks
[HASHING]     Chunk D1: SHA-256 = 0xa3f2...
[PLACEMENT]   Consistent hash → Sat-0 (ring pos 2847)
[ROUTING]     Sat-4 not visible. Finding relay path...
[CGR]         Path found: Ground → Sat-1 → Sat-4 (2 hops, 15ms)
[RELAY]       Requesting D4 via Sat-1...
[TRANSFER]    D4 received. 4/4 chunks collected.
[ERASURE]     Reed-Solomon decode: reconstructing from D1,D3,D4,P2
[MERKLE]      Verifying tree... root matches ✓
[COMPLETE]    File downloaded successfully (238ms total)
```

This is the **most judge-friendly** approach because they can read exactly what's happening.

**Performance impact: LOW.** The log is just DOM text. The 3D scene has breathing room at 65% width.

---

### Option B: "Cinematic" — Full-Screen 3D with HUD Overlay

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│                    FULL-SCREEN 3D VIEW                      │
│                    Earth + Satellites + ISL                  │
│                                                             │
│  ┌─────────────┐                         ┌───────────────┐  │
│  │ SAT-0  🟢   │                         │ DOWNLOADING   │  │
│  │ SAT-1  🟢   │                         │ cat.jpg       │  │
│  │ SAT-2  🟢   │        🌍               │               │  │
│  │ SAT-3  🔴   │      🛰️    🛰️          │ D1 ████ 100%  │  │
│  │ SAT-4  🟡   │    🛰️        🛰️        │ D3 ████ 100%  │  │
│  │ SAT-5  🟢   │      🛰️    🛰️          │ P2 ████ 100%  │  │
│  └─────────────┘                         │ D4 ██░░  47%  │  │
│                                          │ via Sat-1     │  │
│                                          │ (relay, 2hop) │  │
│                                          └───────────────┘  │
│                                                             │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ [CGR] Path: Ground → Sat-1 → Sat-4 | Latency: 15ms   │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                             │
│  [📤 Upload]  [📥 Download]  [💥 Solar Flare]  [⏩ Speed]  │
└─────────────────────────────────────────────────────────────┘
```

**Why this works:**
- Maximum visual impact — the 3D scene IS the entire UI
- HUD elements float on top as semi-transparent overlays
- Feels like a real mission control / space game
- Very demo-friendly — impressive from any distance

**Why it might not work:**
- Algorithm steps are compressed into a single status line at the bottom
- Judges can't see the detailed algorithm flow
- HUD overlays might obscure the 3D scene at key moments
- Harder to show tables/lists of data

**Performance impact: MEDIUM.** Full-screen 3D means more pixels to render. But the HUD is just CSS overlays, no extra 3D cost.

---

### Option C: "Tab-Based" — 3D + Switchable Detail Panels

```
┌─────────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE    [🔴 Live]    [Algorithm] [Network] [Files]
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                    3D ORBITAL VIEW                          │
│                    (full width, 55% height)                 │
│                                                             │
│        Earth + satellites + ISL + chunk animations          │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  [Algorithm] tab selected:                                  │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ STEP 1/7: CHUNKING                                    │  │
│  │                                                       │  │
│  │ File: cat.jpg (2.1 MB)                                │  │
│  │ Strategy: Fixed-size (256 KB)                         │  │
│  │ Result: 9 chunks created                              │  │
│  │                                                       │  │
│  │ [D1 256KB] [D2 256KB] [D3 256KB] [D4 256KB]          │  │
│  │ [D5 256KB] [D6 256KB] [P1 256KB] [P2 256KB] [P3]     │  │
│  │                                                       │  │
│  │ ◀ Prev                              Next: HASHING ▶   │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                             │
│  [Upload] [Download] [💥 Flare]  Sat: 🟢🟢🟢🔴🟡🟢      │
└─────────────────────────────────────────────────────────────┘
```

**Tabs switch the bottom panel:**

- **Algorithm** — Step-by-step walkthrough of current operation (chunking → hashing → erasure coding → placement → routing → transfer → verification)
- **Network** — ISL topology graph, contact timeline, relay paths
- **Files** — File registry, chunk map, Merkle tree visualization

**Why this works:**
- 3D scene always visible at top (context always present)
- Bottom panel shows ONE type of detail at a time — no clutter
- Algorithm tab is a **step-by-step explainer** — the judge follows along
- Can go deep into any topic without squishing other panels

**Why it might not work:**
- Judges have to know to click tabs (might miss content)
- During live demo, the presenter has to switch tabs manually
- Bottom panel takes 45% of screen — could feel cramped

**Performance impact: LOW.** 3D scene is smaller (55% height), and tabs mean only one detail panel renders at a time.

---

### Option D: "Storyteller" — Full 3D with Slide-In Panels (RECOMMENDED)

```
IDLE STATE (most of the time):
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│                  FULL-SCREEN 3D ORBITAL VIEW                │
│                                                             │
│              Earth + Satellites + ISL links                 │
│                                                             │
│                        🌍                                   │
│                  🛰️ ═══════ 🛰️                             │
│               🛰️       |       🛰️                          │
│                  🛰️ ═══════ 🛰️                             │
│                                                             │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  [📤 Upload] [📥 Download] [💥 Solar Flare] [⏩ Time] │   │
│  │  Satellites: 🟢🟢🟢🟢🟢🟢  ISL Links: 8/12 active  │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘

WHEN AN OPERATION HAPPENS (upload/download/failure):
The algorithm panel SLIDES IN from the right →

┌──────────────────────────────────────┬──────────────────────┐
│                                      │                      │
│         3D VIEW (shrinks to 60%)     │  ALGORITHM PANEL     │
│                                      │  (slides in, 40%)    │
│              🌍                      │                      │
│        🛰️ ═══ 🛰️                   │  Downloading cat.jpg │
│      🛰️    |    🛰️                 │                      │
│        🛰️ ═══ 🛰️                   │  ▸ Step 1: Lookup    │
│                                      │    Chunks: 6 total   │
│   [particles flying                  │    Erasure: k=4 m=2  │
│    showing transfers]                │                      │
│                                      │  ▸ Step 2: Visibility│
│                                      │    Direct: Sat-0,1,2 │
│                                      │    Relay:  Sat-4     │
│                                      │    Offline: Sat-3    │
│                                      │                      │
│                                      │  ▾ Step 3: Routing   │
│                                      │  ┌────────────────┐  │
│                                      │  │ D4 needs relay  │  │
│                                      │  │                 │  │
│                                      │  │ Ground          │  │
│                                      │  │   ↑ 5ms         │  │
│                                      │  │ Sat-1           │  │
│                                      │  │   ↑ 10ms (ISL)  │  │
│                                      │  │ Sat-4 ← has D4  │  │
│                                      │  │                 │  │
│                                      │  │ Total: 15ms     │  │
│                                      │  │ Hops: 2         │  │
│                                      │  └────────────────┘  │
│                                      │                      │
│                                      │  ▸ Step 4: Transfer  │
│                                      │    D1 ✅ 3ms direct  │
│                                      │    D3 ✅ 4ms direct  │
│                                      │    P2 ✅ 5ms direct  │
│                                      │    D4 ⏳ 12ms relay  │
│                                      │                      │
│                                      │  ▸ Step 5: Decode    │
│                                      │  ▸ Step 6: Verify    │
├──────────────────────────────────────┤                      │
│ [📤] [📥] [💥] [⏩]  🟢🟢🟢🔴🟡🟢│                      │
└──────────────────────────────────────┴──────────────────────┘

WHEN OPERATION COMPLETES:
Panel slides back out ← (auto-hide after 5 seconds, or manual close)
3D view returns to full screen.
```

**Why this is the best approach:**

1. **Full-screen 3D when idle** — Maximum visual impact for first impressions
2. **Panel slides in only during operations** — Algorithm is visible exactly when it matters
3. **No clutter** — You never see controls + status + files + chunks + timeline all at once
4. **Natural flow** — Judge watches:
   - Full 3D scene (impressive)
   - Presenter clicks "Upload"
   - Panel slides in showing step-by-step algorithm
   - 3D scene simultaneously shows particle animations
   - Judge can look LEFT (visuals) or RIGHT (algorithm) at any time
   - Upload completes, panel slides away
   - Back to impressive 3D view
5. **Synchronized** — Each algorithm step in the panel corresponds to what's animating in the 3D scene. When "Step 3: Routing" is active, the 3D scene highlights the relay path.

**Performance impact: LOW.** Full-screen 3D during idle (no panel DOM), 60% 3D during operations (less pixels). Panel is pure CSS + DOM text.

---

## 4. Comparison Matrix

| Criteria | A: Mission Control | B: Cinematic | C: Tab-Based | D: Storyteller |
|---|---|---|---|---|
| **Algorithm visibility** | High (scrolling log) | Low (one-line status) | High (per tab) | Very High (step-by-step) |
| **Visual impact** | Good (65% 3D) | Excellent (100% 3D) | Good (55% 3D) | Excellent (100% idle, 60% active) |
| **Clutter** | Low-Medium | Low | Low (one tab) | Very Low |
| **Demo friendliness** | Good | Great visuals, poor explanation | Requires tab switching | Great (auto-triggered panels) |
| **Judge readability** | Good (need to read log) | Poor (too compressed) | Good (need to click) | Excellent (steps are large) |
| **Implementation effort** | Low | Medium (HUD positioning) | Medium (tab system) | Medium (slide animation) |
| **Performance** | Light | Heavy (full-screen 3D) | Light | Light-Medium |
| **Best for** | Technical judges | Non-technical audience | Deep exploration | Live demo presentation |

**Recommendation: Option D (Storyteller)** for the primary demo experience. It gives you the best of both worlds — cinematic 3D visuals AND deep algorithm transparency, but never at the same time.

---

## 5. Performance Budget & Will It Lag?

### Short Answer: No, If We Follow These Rules.

### What We're Actually Rendering

Let's count the actual 3D objects:

```
SCENE INVENTORY:
  1x  Earth sphere (textured)          — 1 draw call
  6x  Satellite dots (instanced)       — 1 draw call (InstancedMesh)
  6x  Orbital path lines               — 6 draw calls (or 1 if merged)
  ~12x ISL connection lines (dynamic)  — ~12 draw calls (or 1 if batched)
  ~20x Chunk transfer particles         — 1 draw call (Points/instanced)
  1x  Ground station marker             — 1 draw call
  1x  Visibility cone (translucent)    — 1 draw call
  1x  Starfield background             — 1 draw call
  ─────────────────────────────────────────
  TOTAL: ~10-25 draw calls
```

For context: **browsers handle 100+ draw calls at 60 FPS comfortably**. We're at 10-25. This is nothing.

### Texture Memory

```
Earth texture (2048x1024, compressed):  ~2 MB GPU RAM
Satellite sprites:                      ~50 KB
Particle textures:                      ~100 KB
Starfield:                              ~500 KB
──────────────────────────────────────────
TOTAL TEXTURES: ~3 MB

For reference:
  Average laptop GPU VRAM: 2-8 GB
  Our usage: 3 MB = 0.04% of 8 GB
```

This is trivially small.

### JavaScript Computation per Frame

```
Per-frame work at 60 FPS (16.6ms budget per frame):

  Satellite position updates (6 sats):     ~0.01ms (simple sin/cos)
  ISL link checks (15 pairs):              ~0.05ms (distance calc)
  Particle position updates (20 particles): ~0.02ms
  3D scene render:                         ~2-5ms (for our small scene)
  ──────────────────────────────────────────────────
  TOTAL PER FRAME: ~2-6ms

  Budget: 16.6ms
  Our usage: ~2-6ms
  HEADROOM: 10-14ms of spare time per frame
```

### Heavy Computations (NOT per-frame)

These run ONCE, not every frame:

```
Contact plan computation:
  6 satellites × 15 pairs × 180 time steps = 2,700 distance calculations
  Time: ~5-10ms (one-time, at simulation start)

CGR routing (Dijkstra):
  ~50-100 contacts in plan, 7 nodes (6 sats + ground)
  Time: <1ms per route computation
  Runs: only when upload/download is triggered

Erasure coding (Reed-Solomon):
  Encode/decode 4-6 chunks of 256KB each
  Time: ~5-20ms (one-time per file operation)
  Runs: only during upload/download
```

None of these are per-frame. They run on user action and complete in milliseconds.

### Hardware Expectations

| Hardware | Expected FPS | Notes |
|---|---|---|
| Modern laptop (M2/i7, integrated GPU) | 55-60 FPS | Smooth, no issues |
| Mid-range desktop (GTX 1660+) | 60 FPS locked | Overkill for this scene |
| Budget laptop (i5, Intel UHD 630) | 40-55 FPS | Perfectly playable |
| Chromebook / low-end tablet | 25-35 FPS | Acceptable, might want lower Earth texture |

### What WOULD Cause Lag (And How We Avoid It)

| Lag Source | Risk | Our Mitigation |
|---|---|---|
| High-poly Earth mesh | Low | Use a sphere geometry with 64 segments (not 256) — looks the same on screen |
| Texture too large | Low | Use 2048x1024 Earth texture, not 4096x2048 (saves 75% memory, looks identical at our zoom level) |
| Too many particles | Low | Cap at 30 particles. Pool them (pre-create, reuse). Never `new Mesh()` during animation |
| React re-renders | Medium | Use `useFrame` + refs for ALL animation. Never `useState` for positions/rotations |
| Shader recompilation | Medium | Share materials across objects. Use `useMemo` for materials. Compile shaders at load time |
| ISL line updates | Low | Update line geometry in `useFrame`, don't create/destroy line objects |
| Contact plan recomputation | None | Computed once at start, stored in memory. ~2KB of data. |
| CGR routing | None | Runs in <1ms, only on user action. Not per-frame. |

### Performance Rule Summary

```
DO:
  ✅ useFrame + ref.current.position.x = ... (direct mutation)
  ✅ InstancedMesh for satellites (1 draw call for all 6)
  ✅ Pre-allocate particle pool at scene load
  ✅ useMemo for materials and geometries
  ✅ 2048x1024 Earth texture (not 4096x2048)
  ✅ Sphere geometry with 64 segments

DON'T:
  ❌ useState for any animated value
  ❌ new THREE.Mesh() inside useFrame or animation loops
  ❌ Create/destroy particles — reuse pooled ones
  ❌ 4K+ textures (diminishing returns at our zoom level)
  ❌ Re-run contact plan computation every frame
  ❌ Add post-processing effects (bloom, SSAO) — looks cool but eats FPS
```

---

## 6. The Earth Question — 3D or 2D?

One more option to consider: do we even NEED a 3D Earth?

### Option: 2D Orbital Map (Much Lighter)

```
┌──────────────────────────────────────────────────────┐
│                                                      │
│           2D Top-Down Orbital View                    │
│                                                      │
│              ·  Sat-0  ·                             │
│           ·      |        ·                          │
│         Sat-5 ═══|═══ Sat-1                          │
│         · |      |      | ·                          │
│        ·  |    [Earth]  |  ·                         │
│         · |      |      | ·                          │
│         Sat-4 ═══|═══ Sat-2                          │
│           ·      |        ·                          │
│              ·  Sat-3  ·                             │
│                                                      │
│  ── orbital path    ═══ ISL link    • chunk particle │
│                                                      │
│  🟢 = visible to ground   ⚪ = relay only   🔴 = off│
└──────────────────────────────────────────────────────┘
```

**Pros:**
- Runs at 60 FPS on literally anything (even a phone)
- ALL information visible at once — no need to rotate camera
- ISL links and relay paths are crystal clear
- Can be implemented with HTML Canvas or even SVG
- Implementation: ~2 hours instead of ~6 for 3D

**Cons:**
- Less visually impressive than 3D
- Doesn't have the "wow" factor of seeing Earth rotate
- Doesn't feel as "space themed"

### Recommendation: 3D Primary + 2D as Mini-Map

Best of both worlds — keep the 3D Earth for visual impact, but add a small 2D orbital diagram as a mini-map in the corner:

```
┌──────────────────────────────────────┬──────────────────────┐
│                                      │                      │
│        3D ORBITAL VIEW               │  Algorithm Panel     │
│                                      │                      │
│              🌍                      │  (steps...)          │
│        🛰️ ═══ 🛰️                   │                      │
│                                      │                      │
│                                      │                      │
│                                      │                      │
│  ┌──────────────┐                    │                      │
│  │   2D Mini    │                    │                      │
│  │   Map        │                    │                      │
│  │  · ○ · ○ ·   │                    │                      │
│  │  ○ [E] ○     │                    │                      │
│  │  · ○ · ○ ·   │                    │                      │
│  └──────────────┘                    │                      │
├──────────────────────────────────────┤                      │
│ [📤] [📥] [💥]  🟢🟢🟢🔴🟡🟢      │                      │
└──────────────────────────────────────┴──────────────────────┘
```

The mini-map is a simple Canvas 2D element — zero 3D performance cost. It shows the orbital topology clearly (which satellites are connected, which are in range) while the 3D scene provides the visual spectacle.

---

## 7. What the Algorithm Panel Should Show — Step by Step

This is the most important part for judges. Each operation should show these steps:

### Upload Flow

```
STEP 1: FILE ANALYSIS
  ┌─────────────────────────────────────┐
  │ 📄 cat.jpg                          │
  │ Size: 2.1 MB                        │
  │ SHA-256: 0xa3f2b7...                │
  │ Chunk size: 256 KB                  │
  │ Chunks needed: 9                    │
  └─────────────────────────────────────┘

STEP 2: ERASURE CODING
  ┌─────────────────────────────────────┐
  │ Strategy: Reed-Solomon (k=6, m=3)   │
  │ Data chunks: 6                      │
  │ Parity chunks: 3                    │
  │ Total: 9 chunks                     │
  │ Can survive: 3 satellite failures   │
  │                                     │
  │ [D1][D2][D3][D4][D5][D6][P1][P2][P3]│
  └─────────────────────────────────────┘

STEP 3: CONSISTENT HASHING
  ┌─────────────────────────────────────┐
  │ Hash Ring Assignment:               │
  │                                     │
  │   D1 (pos 284)  → Sat-0            │
  │   D2 (pos 1037) → Sat-1            │
  │   D3 (pos 1892) → Sat-3            │
  │   D4 (pos 2341) → Sat-4            │
  │   ...                               │
  │                                     │
  │ Rule: Max 2 chunks per orbital plane│
  └─────────────────────────────────────┘

STEP 4: TRANSFER
  ┌─────────────────────────────────────┐
  │ D1 → Sat-0  ████████████ ✅ 12ms   │
  │ D2 → Sat-1  ████████████ ✅ 15ms   │
  │ D3 → Sat-3  ████████░░░░ ⏳ relay  │
  │ D4 → Sat-4  ██████░░░░░░ ⏳ relay  │
  │ ...                                 │
  └─────────────────────────────────────┘

STEP 5: MERKLE TREE
  ┌─────────────────────────────────────┐
  │          Root: 0xf7a2...            │
  │         /              \            │
  │    0x3b1c...        0x8d4e...       │
  │    /      \         /      \        │
  │ D1:0xa3  D2:0xb7  D3:0xc1  D4:0xd9 │
  │                                     │
  │ ✅ All chunk hashes verified        │
  └─────────────────────────────────────┘
```

### Download Flow (with Relay)

```
STEP 1: METADATA LOOKUP
  File: cat.jpg | Chunks: 9 | Erasure: k=6 m=3

STEP 2: SATELLITE VISIBILITY
  ┌─────────────────────────────────────┐
  │ 🟢 DIRECT   Sat-0 (D1), Sat-1 (D2)│
  │              Sat-2 (P1)             │
  │                                     │
  │ 🔵 RELAY    Sat-3 (D3) via Sat-1   │
  │              Sat-4 (D4) via Sat-1   │
  │              Sat-5 (D5) via Sat-2   │
  │                                     │
  │ 🔴 OFFLINE  (none)                  │
  │                                     │
  │ Reachable: 6/6  Need: 6  Status: ✅│
  └─────────────────────────────────────┘

STEP 3: CGR ROUTING
  ┌─────────────────────────────────────┐
  │ Relay path for D3 (on Sat-3):      │
  │                                     │
  │   Sat-3                             │
  │     │ ISL (cross-plane) 10ms        │
  │     ▼                               │
  │   Sat-1                             │
  │     │ Downlink 5ms                  │
  │     ▼                               │
  │   Ground                            │
  │                                     │
  │ Total: 15ms | Hops: 2              │
  └─────────────────────────────────────┘

STEP 4: CHUNK COLLECTION
  D1 ← Sat-0  DIRECT  ✅  3ms
  D2 ← Sat-1  DIRECT  ✅  4ms
  P1 ← Sat-2  DIRECT  ✅  5ms
  D3 ← Sat-3  RELAY   ✅  15ms (via Sat-1)
  D4 ← Sat-4  RELAY   ✅  18ms (via Sat-1)
  D5 ← Sat-5  RELAY   ✅  22ms (via Sat-2)

STEP 5: REED-SOLOMON DECODE
  Received: D1, D2, D3, D4, D5, P1 (6 of 9)
  Minimum needed: 6 ✅
  Decoding... ✅

STEP 6: INTEGRITY CHECK
  Merkle root: 0xf7a2... ✅ matches stored root
  File hash: 0xa3f2b7... ✅ matches original
```

### Failure Scenario

```
⚠️ SOLAR FLARE EVENT

STEP 1: IMPACT
  ┌─────────────────────────────────────┐
  │ 💥 Solar flare hit Orbital Plane 1  │
  │                                     │
  │ Sat-3  🟢 → 🔴 OFFLINE             │
  │ Sat-4  🟢 → 🔴 OFFLINE             │
  │                                     │
  │ ISL links lost: 4                   │
  │ Chunks affected: D3 (Sat-3)        │
  │                   D4 (Sat-4)        │
  │                   P3 (Sat-3)        │
  └─────────────────────────────────────┘

STEP 2: DAMAGE ASSESSMENT
  ┌─────────────────────────────────────┐
  │ File: cat.jpg                       │
  │ Total chunks: 9                     │
  │ Lost chunks: 3 (D3, D4, P3)        │
  │ Surviving chunks: 6                 │
  │ Minimum needed: 6                   │
  │                                     │
  │ Status: RECOVERABLE ✅              │
  │ (exactly at threshold!)             │
  └─────────────────────────────────────┘

STEP 3: REBALANCING
  Redistributing lost chunks to surviving satellites...
  Regenerating D3 from erasure coding → place on Sat-5
  Regenerating D4 from erasure coding → place on Sat-0
  Regenerating P3 from erasure coding → place on Sat-2
```

---

## 8. Color System

Keep it simple and consistent:

```
SATELLITE STATUS:
  🟢 #22c55e  — Online, directly visible to ground
  🔵 #3b82f6  — Online, reachable via relay only
  🟡 #eab308  — Degraded / high latency
  🔴 #ef4444  — Offline / failed

CHUNK TRANSFER:
  Cyan   #00f0ff  — Direct transfer (ground ↔ satellite)
  Violet #8b5cf6  — Relay transfer (satellite ↔ satellite)
  Gold   #fbbf24  — Store-and-forward (data being carried)

LINES:
  Cyan dashed    — ISL link (active)
  Gray dashed    — ISL link (possible but inactive)
  White solid    — Orbital path
  Green cone     — Ground station visibility range

BACKGROUND:
  #0a0a1a — Deep space black
```

---

## 9. Responsive Considerations

For hackathon demo, we're likely showing on:
- A laptop screen (1920x1080 or 1440x900)
- Possibly projected (1080p)

Design for **1920x1080 minimum**. The slide-in panel (Option D) works well because:
- Idle: 3D uses full 1920x1080 — great on projector
- Active: 3D gets ~1150px, panel gets ~770px — both readable

Don't try to support mobile. This is a hackathon demo, not a shipped product.

---

## 10. Implementation Estimate

### Option D (Storyteller) — Component Breakdown

| Component | Effort | Performance Cost |
|---|---|---|
| 3D Scene (Earth + satellites + orbits) | 3-4 hours | 2-3ms/frame |
| ISL link lines (dynamic) | 1 hour | 0.1ms/frame |
| Chunk transfer particles (pooled) | 1-2 hours | 0.2ms/frame |
| Slide-in Algorithm Panel | 1-2 hours | ~0ms (pure DOM) |
| Step-by-step content renderer | 2 hours | ~0ms (pure DOM) |
| Control bar (buttons + status dots) | 30 min | ~0ms (pure DOM) |
| 2D mini-map (Canvas) | 1-2 hours | ~0ms (separate canvas) |
| Visibility cone (3D) | 30 min | 0.1ms/frame |
| WebSocket event → panel sync | 1 hour | Negligible |
| CSS animations (slide, glow, pulse) | 1 hour | GPU-accelerated |
| **TOTAL** | **~12-15 hours** | **~3-4ms/frame** |

**Frame budget: 16.6ms at 60 FPS. Our usage: ~3-4ms. Plenty of headroom.**

---

## 11. Final Recommendation

```
LAYOUT:     Option D — Storyteller (full-screen 3D + slide-in algorithm panel)
3D SCENE:   Simple but polished (Earth sphere + glowing dots + lines)
ALGORITHM:  Step-by-step panel that slides in during operations
MINI-MAP:   2D Canvas overlay for clear topology view
PERFORMANCE: ~10-25 draw calls, ~3MB textures, ~3-4ms per frame
WILL IT LAG: No. Not even on a budget laptop.
```

The key insight: **the algorithm panel IS the demo**. The 3D scene draws the crowd in. The algorithm panel convinces the judges. They work together but never compete for space.

---

*Frontend design document for COSMEON FS-LITE, February 2026.*
*Designed for hackathon demo on 1080p screens, optimized for judge readability.*
