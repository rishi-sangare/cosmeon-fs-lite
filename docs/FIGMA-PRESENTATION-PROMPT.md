# COSMEON FS-LITE — Figma Presentation Website Prompt

## Overall Brief

Design a **single-page presentation website** (1440x900 viewport) for **COSMEON FS-LITE** — an orbital satellite file storage system built for a hackathon. The site functions like a slideshow with **7 slides**, navigated by **left/right arrow buttons** fixed at the bottom center. This is a **judge-facing demo** — it must be visually stunning, scientifically clear, and tell a story that builds from problem to solution to proof.

---

## Theme & Visual Language

- **Color palette:** Deep space dark — background `#0B0E17` (near-black navy), accent glow `#00E5FF` (cyan/teal), secondary accent `#7C4DFF` (violet), success green `#00E676`, warning amber `#FFD740`, danger red `#FF5252`. All text white `#E0E0E0` or bright white `#FFFFFF`.
- **Typography:** Clean geometric sans-serif (Space Grotesk or Inter). Headings bold 36-48px. Body 16-18px. Monospace for code/data (JetBrains Mono or Fira Code).
- **Visual style:** Glassmorphism cards with subtle frosted borders (`rgba(255,255,255,0.08)` bg, `1px solid rgba(255,255,255,0.12)`). Subtle star-field particle background across all slides. Glowing neon lines for data flow paths. Satellite icons are minimal geometric shapes with cyan glow halos.
- **Animation direction notes:** Mark where motion occurs. Use `[ANIM]` tags. Frontend will implement these in Framer Motion / GSAP. Figma should show the keyframes or states.
- **Consistent elements on every slide:**
  - Top-left: COSMEON logo (stylized "C" orbit ring + text)
  - Top-right: Slide number indicator (e.g., `3 / 7`) with small dots
  - Bottom-center: `←` and `→` navigation arrows in pill-shaped glassmorphism buttons
  - Faint animated star-field background (show as a subtle dot pattern in Figma)

---

## Slide 1: The Problem (Hero / Title Slide)

**Purpose:** Hook the judges in 5 seconds. Establish the problem statement dramatically.

**Layout:**
- Full-bleed dark background with a large, semi-transparent Earth illustration (right 60% of slide, slightly cut off at edge)
- 3-4 small satellite icons orbiting the Earth with faint cyan orbit trails
- Left 40%: Text block, vertically centered

**Content:**
- **Eyebrow text** (small, uppercase, cyan, letterspaced): `HACKATHON PROJECT`
- **Main headline** (48px, bold, white): `What if your files lived in orbit?`
- **Sub-headline** (20px, `#9E9E9E`): `Traditional cloud storage has single points of failure. COSMEON scatters your data across satellites — and gets it back even when things go wrong.`
- **Three problem pills** (horizontal row of glassmorphism chips below the sub-headline):
  - `Single point of failure` (red tint)
  - `No space-grade redundancy` (amber tint)
  - `Ground-dependent` (amber tint)
- **Small bottom-left tag:** `Built with: TypeScript · Express · Reed-Solomon · Orbital Mechanics`

**[ANIM] notes:**
- Earth slowly rotates (CSS rotate, very slow ~60s per revolution)
- Satellites orbit along their trail paths (continuous loop)
- Headline fades up + slides in from left on slide enter
- Problem pills stagger-fade in one by one (0.2s delay each)

---

## Slide 2: The Algorithm Pipeline (Overview)

**Purpose:** Give judges the 30,000-foot view of the entire system in one glance before diving into details.

**Layout:**
- Horizontal pipeline diagram spanning full width, vertically centered
- 6 connected stages flowing left to right, connected by animated glowing cyan arrows
- Each stage is a glassmorphism card (120x140px) with an icon on top and label below

**Content — The 6 stages (left to right):**

| # | Icon | Label | Subtitle |
|---|------|-------|----------|
| 1 | Fingerprint icon | **Hash** | SHA-256 fingerprint |
| 2 | Scissors icon | **Split** | k=4 data shards |
| 3 | Shield+math icon | **Encode** | +2 parity (Reed-Solomon) |
| 4 | Tree/branch icon | **Merkle** | Integrity proof tree |
| 5 | Ring/circle icon | **Place** | Consistent hash ring |
| 6 | Rocket/uplink icon | **Upload** | Ground → Satellite |

- Below the pipeline: a single-line summary in a subtle bordered box:
  `"Your file → 6 shards across 6 satellites → lose any 2, still recover everything"`

- Small annotation under stage 3 in green: `"Any 4 of 6 = full recovery"`

**[ANIM] notes:**
- On slide enter, stages appear one-by-one left to right (stagger 0.15s)
- Glowing arrow "pulse" travels left to right through the pipeline after all stages appear (like data flowing)
- Summary line fades in last

---

## Slide 3: Erasure Coding (The Core Magic)

**Purpose:** This is the most impressive algorithm. Explain it visually so a judge gets it in 15 seconds.

**Layout:**
- Split into two halves. Left half: "ENCODE" flow. Right half: "DECODE" flow.
- Divider: vertical dashed line with a label `"satellite failure"` and a lightning bolt icon

**Left half — ENCODE:**
- Top: A file icon labeled `"2 MB Photo"` with fileId hash shown in small mono text
- Arrow down into 4 equal horizontal bars stacked vertically, colored with a gradient (blue shades):
  - `D0 — 512 KB` (bytes 0-524K)
  - `D1 — 512 KB` (bytes 524K-1048K)
  - `D2 — 512 KB` (bytes 1048K-1572K)
  - `D3 — 512 KB` (bytes 1572K-2097K)
- A bracket labeled `"Reed-Solomon GF(2^8)"` wrapping D0-D3 with arrows pointing to 2 more bars below in violet/purple:
  - `P0 — parity` (computed)
  - `P1 — parity` (computed)
- Small annotation: `"6 shards total → 1 per satellite"`

**Right half — DECODE (recovery scenario):**
- Same 6 bars but D1 and P1 have a red `✕` overlay and are grayed out with strikethrough label `"LOST"` and a small satellite-offline icon
- The remaining 4 bars (D0, D2, D3, P0) are highlighted green with checkmarks
- Arrow down from the 4 green bars into a `"Matrix Inversion"` box (small Vandermonde matrix shown as a 4x4 grid of numbers)
- Arrow down into a reconstructed file icon with a green `✓` and label `"Bit-perfect recovery"`
- Bold annotation at bottom: **`"Lost 2 of 6 shards. Zero data loss."`**

**[ANIM] notes:**
- Left side animates first: file splits into 4 bars (slide down), then parity bars compute (fade in with a brief shimmer/glow)
- Then the "failure lightning" strikes on the divider
- Right side: two bars get red X (shake animation), remaining 4 glow green, matrix appears, file reconstructs with a satisfying green pulse

---

## Slide 4: The Constellation & Satellite Network

**Purpose:** Show the physical infrastructure — where the satellites are, how they connect, and the contact windows.

**Layout:**
- Center: A top-down orbital diagram showing Earth (circle, ~200px diameter, dark blue with subtle continent outlines) with 2 orbital rings
- 6 satellite dots on the rings (3 per plane), labeled with their IDs
- ISL links drawn as lines between satellites (cyan for intra-plane, violet dashed for cross-plane)
- Ground station marked as a small antenna icon on Earth's surface labeled `"New Delhi"`
- A dashed cone from the ground station upward showing its 3,500 km visibility range

**Right sidebar — Stats panel (glassmorphism card, 300px wide):**
```
CONSTELLATION
  Altitude:     550 km (LEO)
  Orbital Period: 90 min
  Speed:        7.6 km/s (27,360 km/h)
  Planes:       2
  Sats/Plane:   3

LINKS
  Intra-plane:  15,000 km range  ~10ms
  Cross-plane:  5,000 km range   ~15ms
  Ground-Sat:   3,500 km range   ~5ms
```

**Bottom strip — Contact window timeline:**
- A horizontal timeline bar (0 to 5400 seconds) with colored segments showing when each satellite is visible from ground:
  - `sat-p0-0`: bar at t=900-1470 (cyan)
  - `sat-p1-2`: bar at t=930-1410 (lighter cyan)
  - `sat-p0-2`: bar at t=2700-3270 (cyan)
  - `sat-p1-1`: bar at t=2730-3210 (lighter cyan)
  - `sat-p0-1`: bar at t=4500-5070 (cyan)
  - `sat-p1-0`: bar at t=4530-5010 (lighter cyan)
- Small label: `"Ground can only talk to a satellite when it flies overhead (~10 min per pass)"`

**[ANIM] notes:**
- Earth fades in, then orbital rings draw themselves (like a pen stroke), then satellites appear along the rings
- ISL links animate as connecting lines (stagger by type: intra first, then cross)
- Ground station pulses a radar-sweep animation within its visibility cone
- Contact window bars slide in left-to-right on the timeline

---

## Slide 5: Routing — When Things Go Wrong

**Purpose:** The dramatic slide. Show what happens during a satellite failure and how CGR relay routing saves the download.

**Layout:**
- Top section (60% height): Network diagram showing the 6 satellites + ground station (same layout as slide 4 but simplified, no Earth — just nodes and links as a graph)
- Bottom section (40% height): Two side-by-side result panels

**Top — Network diagram with failure scenario (Partial Eclipse):**
- All 6 satellites shown as circular nodes in a 2x3 grid arrangement with ISL links between them
- `sat-p0-2` and `sat-p1-1` shown with a RED glow ring and `OFFLINE` label and a small eclipse icon
- Ground station node at bottom-center
- **Animated route path:** A glowing cyan "packet" travels the relay path:
  `Ground-0 → sat-p1-2 → sat-p1-1` (the relay route around the offline node)
- The direct path to sat-p1-1 is shown as a red dashed line with an `✕`
- The relay path is a bright green/cyan animated line
- Label on the relay path: `"2 hops, 15ms"`

**Bottom-left panel — "Direct Download (Golden Path)":**
- Glassmorphism card with green header bar
- Small table or list:
  ```
  6/6 shards via direct link
  Latency: 5ms per shard
  Method: ground → satellite
  ```
- Status: `ALL DIRECT` in green badge

**Bottom-right panel — "Relay Recovery (Partial Eclipse)":**
- Glassmorphism card with amber/cyan header bar
- Small table or list:
  ```
  4 shards direct (5ms)
  2 shards relayed via sat-p1-2 (15ms)
  Route: ground-0 → sat-p1-2 → sat-p1-1
  Breakdown: 5ms (ground-sat) + 10ms (intra-plane ISL)
  ```
- Status: `RELAY RECOVERED` in cyan badge

**[ANIM] notes:**
- Network appears, then two satellites flash red and go "offline" (color change + shake)
- Direct path draws as red dashed line, gets an X
- Relay path draws in cyan, then an animated "data packet" dot travels along it
- Bottom panels slide up from below with the results

---

## Slide 6: Live Test Results (The Proof)

**Purpose:** Show judges real data from all 6 tested scenarios. This is the "it actually works" slide.

**Layout:**
- Full-width data table as the centerpiece, styled as a dark glassmorphism table with colored accents
- Each row is a scenario with color-coded status

**Table content:**

| Scenario | Event | Offline | tNow | Direct | Relayed | Max Latency | Status |
|----------|-------|---------|------|--------|---------|-------------|--------|
| Golden Path | — | 0 | 0 | 6 | 0 | 5ms | `PASS` (green) |
| Partial Eclipse | Eclipse @ t=1200 | 2 | 1210 | 4 | 2 | 15ms | `PASS` (green) |
| Solar Flare | Flare @ t=800 | 2 | 810 | 4 | 2 | 90,015ms | `CORRECT` (cyan) |
| Solar Flare (t=950) | (inside window) | 2 | 950 | 4 | 2 | 15ms | `PASS` (green) |
| Cascade Failure | Hardware @ t=600,900 | 2 | 910 | 6 | 0 | 5ms | `PASS` (green) |
| Data Mule | Geometry @ t=0 | 3 | 10 | 4 | 2 | 920,005ms | `CORRECT` (cyan) |

- Below the table, a callout box with an explanation:
  > **"Why 90,000ms?"** The solar flare happens at t=800, but the ground station can't see any satellite until t=900. The 90-second wait is real orbital physics — the satellite hasn't orbited into view yet. When we query at t=950 (satellite overhead), latency drops to 15ms. This isn't a bug — it's how space works.

- At the very bottom, a green success banner:
  `"154 unit tests passing · All latencies mathematically verified against orbital mechanics"`

**[ANIM] notes:**
- Table rows stagger-appear top to bottom (0.1s each)
- Status badges pop in with a subtle scale animation
- The "90,000ms" cell briefly flashes amber before settling, drawing the eye, then the explanation callout fades in to explain it
- Green banner slides up last

---

## Slide 7: Architecture & Tech Stack (Closing Slide)

**Purpose:** Leave judges with the full technical picture. Show this is a real, tested, well-engineered system.

**Layout:**
- Left half (55%): Architecture diagram
- Right half (45%): Tech stack + key numbers

**Left — Architecture diagram:**
A vertical flow diagram with 3 layers, connected by arrows:

```
┌─────────────────────────────────┐
│         CLIENT (React)          │  ← "Phase 5: Coming Soon" tag
│   3D Globe · Event Player       │
└──────────────┬──────────────────┘
               │ WebSocket + REST
┌──────────────▼──────────────────┐
│       SERVER (Express)          │
│  ┌────────┐ ┌────────┐ ┌─────┐ │
│  │Pipeline│ │Orbital │ │ CGR │ │
│  │Engine  │ │Physics │ │Route│ │
│  └────────┘ └────────┘ └─────┘ │
│  ┌────────┐ ┌────────┐ ┌─────┐ │
│  │Erasure │ │Contact │ │ DTN │ │
│  │Coding  │ │Planner │ │Relay│ │
│  └────────┘ └────────┘ └─────┘ │
└──────────────┬──────────────────┘
               │ SQLite (WAL)
┌──────────────▼──────────────────┐
│        DATA LAYER               │
│   Files · Chunks · Nodes        │
│   Locations · Merkle Roots      │
└─────────────────────────────────┘
```

Each module box should have a small icon and be colored by category (cyan for data, violet for network, green for verification).

**Right — Tech stack list + numbers:**

**Tech Stack** (vertical list with icons):
- TypeScript (end-to-end)
- Express + Socket.io
- SQLite (better-sqlite3, WAL mode)
- Reed-Solomon GF(2^8) — pure JS
- Vitest (testing)
- React + Three.js (frontend planned)

**By The Numbers** (large stat cards, 2x2 grid):
- `154` — unit tests, all passing
- `6` — satellites in 2 orbital planes
- `k=4, m=2` — erasure coding (lose 2, recover all)
- `15ms` — relay latency when contact is active

**Bottom:** Team name / hackathon name, and a subtle call to action:
`"COSMEON FS-LITE — Fault-tolerant file storage for the final frontier"`

**[ANIM] notes:**
- Architecture layers build top to bottom (stagger)
- Module boxes inside each layer pop in with stagger
- Stat numbers count up from 0 to their final value (counter animation)
- Closing tagline fades in with a gentle glow

---

## Navigation & Interaction Notes

- **Arrow buttons** (`←` `→`): Always visible at bottom center, glassmorphism pill shapes. Disable left on slide 1, disable right on slide 7 (reduce opacity to 30%).
- **Keyboard support:** Left/Right arrow keys also navigate.
- **Slide transitions:** Horizontal slide (current slide exits left, new slide enters from right). Duration 400ms, ease-out curve.
- **Progress dots:** 7 small dots in a row between the arrow buttons. Current slide's dot is cyan and larger. Clickable for direct navigation.
- **No scrolling within slides** — everything fits in one viewport (1440x900).

---

## Figma File Structure

Organize as:
```
COSMEON Presentation
├── Components
│   ├── Navigation (arrows, dots)
│   ├── Glassmorphism Card (variants: default, green, amber, red)
│   ├── Status Badge (PASS, CORRECT, FAIL)
│   ├── Satellite Node (online, offline variants)
│   ├── Data Flow Arrow (static, animated states)
│   └── Stat Card
├── Slides
│   ├── 01 — Hero / Problem
│   ├── 02 — Algorithm Pipeline
│   ├── 03 — Erasure Coding
│   ├── 04 — Constellation & Network
│   ├── 05 — Routing & Recovery
│   ├── 06 — Test Results
│   └── 07 — Architecture & Stack
└── Prototype
    └── Slide-to-slide navigation wired up with smart animate
```

Use **Auto Layout** on all cards and panels. Use **Component Variants** for satellite states (online/offline) and badge types. Wire the prototype so clicking `→` goes to next slide with a "Smart Animate" horizontal push transition (400ms ease-out).
