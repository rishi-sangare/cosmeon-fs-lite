# COSMEON FS-LITE — Upgrade Research: Inter-Satellite Relay, Simulation Scope & Real-System Comparison

### What the Original Plan Misses, How Real Constellations Work, and What We Should Build

---

## 1. What the Current Plan is Missing

The original `RESEARCH.md` designs a solid distributed file system with chunking, erasure coding, consistent hashing, and Merkle trees. But after deep analysis, **three critical gaps** exist:

### Gap 1: No Satellite-to-Satellite Data Relay

The current download flow (Section 5.3 of RESEARCH.md) does this:

```
Ground Station → "Which nodes have my chunks?" → Fetch directly from each node
```

There is **no mechanism** for:
- A satellite relaying a chunk on behalf of another satellite
- Multi-hop routing (Ground → Sat-A → Sat-B → gets chunk from Sat-B)
- Path discovery through the constellation mesh

**Why this matters:** If you need 5 chunks (k=5) but only 3 satellites are overhead, the current system **fails or waits**. In a real constellation (Starlink, Iridium), Sat-A would ask Sat-B (via inter-satellite link) to forward the chunk, even though Sat-B can't see the ground station.

### Gap 2: Flat Network Model (No Real Topology)

The current plan treats all satellites as equally reachable or unreachable. There's no concept of:
- **Inter-satellite links (ISL)** — which satellites can talk to which
- **Link dynamics** — these connections change as satellites move
- **Hop cost** — reaching Sat-5 through Sat-1→Sat-3→Sat-5 takes longer than direct
- **Contact windows** — predictable periods when two satellites are in range

### Gap 3: No Routing Intelligence

The consistent hashing ring assigns chunks to nodes, but there's no routing layer that answers: "Given this chunk is on Sat-5 and Sat-5 is on the other side of Earth, HOW do we get the chunk back?"

Real systems solve this with **Contact Graph Routing (CGR)** — a time-aware shortest-path algorithm that exploits the predictability of orbits.

---

## 2. How Real Satellite Constellations Handle This

### 2.1 Inter-Satellite Link (ISL) Architecture

Every modern ISL-enabled constellation uses a **4-link configuration per satellite**:

```
                    Sat in front (same plane)
                         ↑
                         | Intra-plane ISL (permanent, stable)
                         |
Adjacent plane ←── [SATELLITE] ──→ Adjacent plane
(cross-plane ISL)        |         (cross-plane ISL)
                         |
                         | Intra-plane ISL (permanent, stable)
                         ↓
                    Sat behind (same plane)
```

| Link Type | Behavior | Distance | Stability |
|---|---|---|---|
| **Intra-plane** (fore/aft) | Permanent — satellites in same plane maintain constant relative distance | ~2,000-5,000 km | Always on |
| **Cross-plane** (left/right) | Semi-permanent — needs active tracking, may drop near poles | ~2,000-4,000 km | Mostly on, periodic handover |

This creates a **+Grid mesh topology** across the entire constellation:

```
Plane 0:    S0 ═══ S1 ═══ S2 ═══ S0  (ring, intra-plane)
             ║      ║      ║
Plane 1:    S3 ═══ S4 ═══ S5 ═══ S3  (ring, intra-plane)
             ║      ║      ║
Plane 2:    S6 ═══ S7 ═══ S8 ═══ S6  (ring, intra-plane)

═══ = intra-plane ISL (permanent)
 ║  = cross-plane ISL (semi-permanent)
```

### 2.2 Real Constellation Numbers

| Constellation | ISLs/Sat | Technology | Bandwidth/Link | Total ISL Throughput |
|---|---|---|---|---|
| **Starlink** | 4 | Laser (optical) | ~100 Gbps | 42+ PB/day across constellation |
| **Iridium NEXT** | 4 | RF (Ka-band) | Lower | Established mesh since 1990s |
| **OneWeb Gen 1** | 0 | None | N/A | Ground relay only (no ISL) |
| **Telesat Lightspeed** | 4 (planned) | Laser | TBD | Next-gen constellation |

**Key insight:** OneWeb with NO ISLs requires **many more ground stations** to avoid coverage gaps. ISLs dramatically reduce ground infrastructure needs.

### 2.3 Realistic Latency Numbers

| Link Type | One-Way Latency | Notes |
|---|---|---|
| Ground → LEO Satellite (directly overhead) | ~1.8 ms | Speed of light, ~550 km altitude |
| Ground → LEO Satellite (edge of coverage) | ~3.6 ms | Longer slant range |
| Satellite → Satellite (intra-plane ISL) | ~7-17 ms | 2,000-5,000 km, speed of light in vacuum |
| Satellite → Satellite (cross-plane ISL) | ~7-13 ms | 2,000-4,000 km |
| Per-hop processing/switching | ~0.1-0.5 ms | Onboard routing computation |
| **End-to-end user RTT (Starlink)** | **~32-48 ms** | Measured real-world median (2024) |

**Critical for simulation:** Light in vacuum (satellite laser links) travels at **c = 299,792 km/s**, while light in fiber optic travels at **~200,000 km/s** (~2/3 of c). This means for distances > ~3,000 km, **satellite relay is faster than terrestrial fiber**.

| Route | Fiber RTT | Satellite ISL RTT |
|---|---|---|
| New York → London | ~60 ms | ~50 ms |
| London → Singapore | ~170 ms | ~90 ms |
| New York → Tokyo | ~160 ms | ~90 ms |

### 2.4 The Seam Problem

In polar orbit constellations (like Iridium), orbital planes are distributed over 180 degrees. At the boundary between the last ascending plane and first descending plane, adjacent satellites move in **opposite directions** at combined ~15 km/s. This makes cross-plane ISLs impossible at the "seam."

```
Ascending planes →  ←  Descending planes
 Plane 1  Plane 2  |  Plane 3  Plane 4
   ↑        ↑      |    ↓        ↓
   S1       S3   SEAM   S5       S7
   ↑        ↑      |    ↓        ↓
   S2       S4     |    S6       S8

Cross-plane ISL works here ──→  ✗ ← ISL IMPOSSIBLE across seam
```

**For COSMEON:** Starlink avoids this by using ~53° inclination (not polar) for most shells. We can either simulate the seam as an additional failure mode, or use non-polar orbits like Starlink. The seam is a great visual demo moment — "this region of space has no cross-links!"

---

## 3. Contact Graph Routing (CGR) — The Core Algorithm We Need

### 3.1 Why CGR?

Since satellite orbits are **deterministic**, we can pre-compute exactly when every pair of satellites will be in communication range. This is called a **Contact Plan** — and it's the key data structure that makes everything work.

Unlike terrestrial networks where routers discover topology dynamically (OSPF, BGP), satellite networks **predict** topology from orbital mechanics.

### 3.2 The Contact Plan

A contact plan is a list of all future communication windows:

```
Contact Plan (pre-computed from orbital parameters):
┌────────┬────────┬─────────┬───────────┬───────────┐
│ Source  │ Dest   │ t_start │ t_end     │ data_rate │
├────────┼────────┼─────────┼───────────┼───────────┤
│ Sat-0  │ Sat-1  │ 0s      │ 5400s     │ 10 Mbps   │  ← same plane, always connected
│ Sat-0  │ Sat-3  │ 120s    │ 890s      │ 5 Mbps    │  ← cross-plane window
│ Sat-1  │ Sat-4  │ 300s    │ 1100s     │ 5 Mbps    │  ← cross-plane window
│ Ground │ Sat-0  │ 0s      │ 600s      │ 20 Mbps   │  ← overhead pass
│ Ground │ Sat-2  │ 1800s   │ 2400s     │ 20 Mbps   │  ← next pass
│ ...    │ ...    │ ...     │ ...       │ ...       │
└────────┴────────┴─────────┴───────────┴───────────┘
```

### 3.3 Computing the Contact Plan from Orbits

```
For each pair of satellites (or ground + satellite):
  Scan time in small steps (e.g., every 30 seconds)
  At each step:
    Compute 3D positions from orbital parameters
    Compute distance between the pair
    If distance < max_ISL_range → they can communicate
  Record start/end of each contact window
```

For a COSMEON simulation with 6-12 satellites, this is trivially fast — a few hundred pair computations at most.

### 3.4 Time-Dependent Dijkstra (CGR Routing)

Standard Dijkstra finds shortest paths on a static graph. CGR adapts it for **time-varying** graphs where the question isn't "shortest distance" but **"earliest arrival time"**:

```
Standard Dijkstra:
  dist[node] = minimum DISTANCE to reach node

CGR (Time-Dependent Dijkstra):
  dist[node] = earliest TIME we can deliver data to node
```

**Algorithm:**

```
CGR_ROUTE(source, destination, t_now, contact_plan):

  arrival_time[all nodes] = INFINITY
  arrival_time[source] = t_now
  priority_queue = [(t_now, source)]
  previous[all nodes] = null

  while priority_queue is not empty:
    (t_arrival, current_node) = pop minimum from queue

    if current_node == destination:
      return reconstruct_path(previous, destination)

    for each contact FROM current_node in contact_plan:
      neighbor = contact.destination

      // Can we use this contact?
      // We must have arrived before it ends
      if t_arrival > contact.t_end:
        skip  // missed this window

      // When can we depart? (either now or when contact opens)
      t_depart = max(t_arrival, contact.t_start)

      // Propagation delay
      t_arrive_at_neighbor = t_depart + (distance / speed_of_light)

      if t_arrive_at_neighbor < arrival_time[neighbor]:
        arrival_time[neighbor] = t_arrive_at_neighbor
        previous[neighbor] = (current_node, t_depart)
        push (t_arrive_at_neighbor, neighbor) to queue

  return NO_PATH_FOUND
```

**What this gives us:** For any chunk on any satellite, at any point in time, we can compute the fastest multi-hop relay path to the ground station.

### 3.5 Snapshot-Based Routing (Simpler Alternative)

If full CGR feels heavy, there's a simpler approach:

```
1. Divide simulation time into snapshots (e.g., every 60 seconds)
2. For each snapshot:
   a. Compute which satellite pairs are in range → build adjacency graph
   b. Run standard Dijkstra on this static graph
   c. Cache the routing table for this snapshot
3. When routing at time t:
   a. Look up snapshot = floor(t / 60)
   b. Use cached routing table
```

**Tradeoff:** Less accurate (routes may be stale within a snapshot) but much simpler to implement. For a hackathon, snapshots every 30-60 seconds are good enough.

---

## 4. The Relay Download Scenario — Solved

### 4.1 The Problem Restated

```
File was erasure-coded with k=4, m=2 (need any 4 of 6 chunks)
Chunks are distributed across 6 satellites

Current time: only Sat-0, Sat-1, Sat-2 are visible to ground station
Sat-0 has: chunk D1
Sat-1 has: chunk D3
Sat-2 has: chunk P2

That's only 3 chunks. We need 4. File reconstruction FAILS.

But Sat-1 can see Sat-4 (cross-plane ISL)
And Sat-4 has: chunk D4
```

### 4.2 The Solution — Relay-Assisted Download

```
RELAY_DOWNLOAD(file_id, ground_station, t_now):

  metadata = lookup_file(file_id)
  k = metadata.erasure_k  // need this many chunks
  chunk_locations = metadata.chunk_map  // {chunk_id: satellite_id}

  collected_chunks = []

  // Phase 1: Direct fetch from visible satellites
  for each (chunk_id, sat_id) in chunk_locations:
    if is_visible(ground_station, sat_id, t_now):
      chunk = direct_download(sat_id, chunk_id)
      collected_chunks.append(chunk)

  if len(collected_chunks) >= k:
    return erasure_decode(collected_chunks)  // DONE!

  // Phase 2: Relay fetch through ISL mesh
  needed = k - len(collected_chunks)
  missing_chunks = chunks NOT yet collected

  for each (chunk_id, sat_id) in missing_chunks:
    // Find multi-hop path from ground to sat_id
    path = CGR_ROUTE(ground_station, sat_id, t_now, contact_plan)

    if path exists:
      // Request chunk via relay chain
      relay_request(path, chunk_id)
      // Chunk travels: Sat_target → Sat_relay → ... → Ground
      chunk = await_relay_response(chunk_id)
      collected_chunks.append(chunk)

      if len(collected_chunks) >= k:
        return erasure_decode(collected_chunks)  // DONE!

  // Phase 3: Store-and-wait (DTN fallback)
  if len(collected_chunks) < k:
    // Not enough chunks reachable even via relay
    // Schedule future download when more satellites orbit into view
    next_contact = find_next_contact(ground, missing_sat, contact_plan)
    return SCHEDULE_RETRY(next_contact.t_start)
```

### 4.3 Visual Flow

```
Time t=0: Ground station requests file download

Step 1 — Direct fetch:
  Ground ←── Sat-0 (D1)     ✅ direct, 1.8ms
  Ground ←── Sat-1 (D3)     ✅ direct, 2.1ms
  Ground ←── Sat-2 (P2)     ✅ direct, 3.0ms
  Status: 3/4 chunks collected

Step 2 — Relay fetch:
  Ground ←── Sat-1 ←── Sat-4 (D4)
              relay     has chunk
              2.1ms  +  8ms ISL  = 10.1ms total
  Status: 4/4 chunks collected ✅

Step 3 — Erasure decode:
  Reconstruct original file from D1, D3, D4, P2
  Verify against Merkle root ✅

RESULT: File downloaded successfully despite only 3 of 6
        satellites being directly visible!
```

---

## 5. Simulation Scope — What Should We Actually Build?

### 5.1 Three Possible Levels

```
┌─────────────────────────────────────────────────────────────┐
│ LEVEL 1: Ground ↔ Storage Boxes                            │
│                                                             │
│ Satellites are just folders. Always reachable.              │
│ No orbital mechanics, no visibility, no relay.              │
│ Basically: regular distributed storage with a space skin.   │
│                                                             │
│ Verdict: BORING. Won't impress judges.                      │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ LEVEL 2: Ground ↔ Satellite (direct only)                   │
│                                                             │
│ Satellites orbit. Visibility windows exist.                 │
│ If satellite isn't overhead → its chunks are unreachable.   │
│ Only strategy: erasure coding + wait for orbit.             │
│                                                             │
│ Adds: time-dependent availability, orbital animation        │
│ Missing: no relay, no ISL, feels incomplete                 │
│                                                             │
│ Verdict: DECENT. Shows orbital mechanics concept.           │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ LEVEL 3: Ground ↔ Satellite ↔ Satellite (full relay)       │
│                                                             │
│ Satellites have ISL connections forming a mesh.             │
│ Ground can reach ANY satellite through multi-hop relay.     │
│ Contact Graph Routing computes optimal paths.               │
│ Store-and-forward when no path exists.                      │
│                                                             │
│ Adds: ISL topology, relay routing, hop-by-hop animation,   │
│       realistic latency, DTN store-and-forward              │
│                                                             │
│ Verdict: INCREDIBLE. This is Starlink-level simulation.     │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Recommendation: Level 3 with Simplifications

Build Level 3 but use these simplifications to keep it hackathon-feasible:

| Full Complexity | Our Simplification |
|---|---|
| SGP4 orbital propagation | Simple Keplerian circular orbits (sin/cos) |
| Realistic RF link budget | Binary: in-range (< threshold km) = connected, else not |
| Variable data rates per distance | Fixed data rate when connected |
| Full Bundle Protocol (RFC 9171) | Simple store-and-forward with TTL |
| K-shortest paths with load balancing | Single shortest path via Dijkstra |
| 4 ISL terminals with beam steering | Same-plane always connected, cross-plane if distance < threshold |
| Thousands of satellites | 6-12 satellites in 2-3 orbital planes |
| Real antenna patterns | Omnidirectional (if in range, link works) |

### 5.3 ISL Model for COSMEON

**Rule set (simple but realistic):**

```
INTRA-PLANE ISL:
  Satellites in the same orbital plane, adjacent to each other
  → ALWAYS connected (permanent link)
  → These form rings within each plane

CROSS-PLANE ISL:
  Satellites in different orbital planes
  → Connected IF distance < 3,000 km
  → These appear and disappear as satellites move
  → Each satellite maintains at most 2 cross-plane links
    (to nearest satellite in each adjacent plane)

GROUND-TO-SATELLITE:
  → Connected IF satellite elevation angle > 10° from ground station
  → Simplified: visible IF distance < visibility_threshold
  → ~10 minute windows per pass (realistic for LEO)
```

This gives us the +Grid topology that Starlink uses, with dynamic cross-plane links.

---

## 6. Comparison with Real Distributed File Systems

### 6.1 Feature-by-Feature Gap Analysis

| Feature | Ceph | IPFS | MinIO | COSMEON (Current) | COSMEON (Upgraded) |
|---|---|---|---|---|---|
| **Data placement** | CRUSH (topology-aware hierarchy) | Kademlia DHT | Erasure coding sets | Consistent hashing (flat ring) | Consistent hashing + orbital-plane awareness |
| **Chunk retrieval** | Client → any replica OSD directly | Bitswap: broadcast want-list to peers | Direct from erasure set | Direct from assigned satellite | **Multi-hop relay via ISL mesh** |
| **When node unreachable** | Failover to replica, re-replicate | DHT lookup for alternate providers | Erasure reconstruct from remaining | Erasure coding (if enough chunks) | **Relay through ISL + erasure coding + DTN wait** |
| **Routing** | Client computes placement (no routing) | libp2p + DHT routing | Direct | None (flat access) | **Contact Graph Routing (time-aware Dijkstra)** |
| **Topology model** | Hierarchical: DC → rack → server → disk | Flat peer-to-peer overlay | Flat erasure groups | Flat (all satellites equal) | **Hierarchical: constellation → plane → satellite + ISL mesh** |
| **Time awareness** | None (static topology assumed) | None | None | Visibility windows (mentioned) | **Full: contact plan, time-varying links, orbital predictions** |
| **Failure handling** | Monitor detects → remap PG → re-replicate | Peer disconnects → find new provider | Healing via erasure parity | Mark offline → erasure decode | **Relay reroute + erasure decode + DTN store-and-wait** |
| **Metadata** | MON cluster (Paxos consensus) | Distributed (DHT) | Distributed | SQLite (centralized) | SQLite (fine for simulation) |

### 6.2 What to Borrow (Not Overkill)

**From Ceph — Topology-Aware Placement:**
CRUSH's key insight: don't put replicas in the same failure domain. For COSMEON, this means:

```
PLACEMENT RULE:
  When distributing 6 erasure-coded chunks across satellites:
  - Spread across at least 2 different orbital planes
  - Prefer satellites in different ISL clusters
  - Never put more than ceil(n/planes) chunks in one plane

  This ensures a single orbital-plane event (debris, solar)
  can't destroy more than m chunks.
```

**From IPFS Bitswap — Want-List Discovery:**
When the ground station needs a chunk, it can broadcast a "want" message to visible satellites. Those satellites check if they have it OR can relay from a neighbor that does:

```
Ground → broadcasts WANT(chunk_D4) to Sat-0, Sat-1, Sat-2
  Sat-0: "I don't have D4"
  Sat-1: "I don't have D4, but my ISL neighbor Sat-4 does"
  Sat-1 fetches D4 from Sat-4 via ISL
  Sat-1 → Ground: "Here's chunk D4" (relayed)
```

**From CDN Tiered Caching — Cache at Relay Nodes:**
When a satellite relays a chunk, it can **cache a copy**. Next time someone needs that chunk through the same relay path, it's already there:

```
First request:  Ground ← Sat-1 ← Sat-4 (D4)
                          Sat-1 caches D4

Second request: Ground ← Sat-1 (D4 from cache!)
                          No ISL hop needed
```

This is especially useful during rebalancing after a failure — relay nodes naturally accumulate popular chunks.

### 6.3 What NOT to Borrow (Would Be Overkill)

| Feature | Why Skip |
|---|---|
| Kademlia DHT | Our constellation is known/fixed — no need for peer discovery |
| CRUSH full rule engine | Simple orbital-plane diversity rule is enough |
| Raft/Paxos consensus | Single SQLite metadata store is fine for simulation |
| Full Bundle Protocol (BPv7) | Just simulate store-and-forward concept, no need for full RFC |
| libp2p networking stack | We're simulating, not building real network transport |
| Bitswap tit-for-tat incentives | No adversarial peers in our simulation |
| Network coding (XOR of chunks) | Cool but adds complexity without core value for demo |

---

## 7. Store-and-Forward (DTN) — The Fallback Strategy

When even relay can't reach a satellite (no multi-hop path exists at this moment), we fall back to DTN-style store-and-forward:

### 7.1 How It Works

```
Scenario: Ground needs chunk from Sat-5
          No path exists right now (Sat-5 is behind Earth)
          But in 23 minutes, Sat-5's orbital plane rotates
          into view of Sat-3, which is visible to ground

Strategy — STORE AND WAIT:
  t=0min:    Ground sends request, no path to Sat-5
             System predicts: path available at t=23min
             UI shows: "Chunk D4: awaiting orbital contact (ETA: 23 min)"

  t=23min:   Sat-5 comes into ISL range of Sat-3
             Sat-5 → Sat-3 → Ground (2-hop relay)
             Chunk delivered!
```

### 7.2 Data Mules — Satellites as Physical Carriers

A satellite physically **carries** data as it orbits:

```
t=0min:    Sat-5 has chunk D4, is over Pacific Ocean
           Ground station is in India
           No ISL path exists

t=12min:   Sat-5 orbits to position over Indian Ocean
           Now Sat-5 is directly visible to ground station!
           Direct download: Ground ← Sat-5 (D4)
```

The satellite literally **carried the data** from Pacific to Indian Ocean by orbiting. This is a data mule — movement creates connectivity.

**For visualization:** Show the satellite carrying the chunk (glowing) as it orbits, with a countdown to when it'll be in range. This is visually compelling and educationally powerful.

---

## 8. Upgraded Architecture — What Changes

### 8.1 New Components Needed

```
┌─────────────────────────────────────────────────────────────┐
│                  COSMEON FS-LITE (UPGRADED)                   │
│                                                              │
│  EXISTING (from RESEARCH.md):          NEW (from this doc):  │
│  ✅ Chunk Engine                       🆕 ISL Topology Engine│
│  ✅ Consistent Hashing                 🆕 Contact Plan Builder│
│  ✅ Erasure Coding (Reed-Solomon)      🆕 CGR Router          │
│  ✅ Merkle Tree Verification           🆕 Relay Manager       │
│  ✅ Orbital Simulation Engine          🆕 Store-and-Forward   │
│  ✅ SQLite Metadata                       Buffer             │
│  ✅ WebSocket Real-time Updates        🆕 Visibility Graph    │
│  ✅ 3D Visualization                   🆕 Relay Animation     │
│                                           System             │
└─────────────────────────────────────────────────────────────┘
```

### 8.2 New Data Flow — Download with Relay

```
User requests file
       │
       ▼
1. Look up metadata (chunk map, erasure params)
       │
       ▼
2. Build current visibility graph
   (which satellites can ground see? which satellites can see each other?)
       │
       ▼
3. Classify chunks by reachability:
   ┌─ DIRECT: satellite is visible to ground
   ├─ RELAY: satellite reachable via multi-hop ISL
   └─ UNREACHABLE: no current path (need to wait)
       │
       ▼
4. Do we have enough reachable chunks (direct + relay) >= k?
   ├─ YES → Proceed to fetch
   └─ NO → Schedule DTN store-and-wait, show ETA in UI
       │
       ▼
5. Fetch direct chunks (parallel, fast)
       │
       ▼
6. Fetch relay chunks:
   a. Compute CGR path for each relay chunk
   b. Send relay requests along computed paths
   c. Chunks hop: target_sat → relay_sat → ... → ground
   d. Each hop adds latency (show in UI)
       │
       ▼
7. Erasure decode if any chunks missing
       │
       ▼
8. Merkle tree verification
       │
       ▼
9. Return file to user
```

### 8.3 New SQLite Tables

```sql
-- Add to existing schema from RESEARCH.md

-- ISL link state (dynamic, updated by orbital sim)
CREATE TABLE isl_links (
    sat_a TEXT NOT NULL REFERENCES nodes(id),
    sat_b TEXT NOT NULL REFERENCES nodes(id),
    link_type TEXT NOT NULL,  -- 'intra_plane' or 'cross_plane'
    active BOOLEAN DEFAULT TRUE,
    distance_km REAL,
    latency_ms REAL,
    bandwidth_mbps REAL DEFAULT 10,
    last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (sat_a, sat_b)
);

-- Contact plan (pre-computed schedule)
CREATE TABLE contact_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT NOT NULL REFERENCES nodes(id),
    dest_id TEXT NOT NULL REFERENCES nodes(id),
    t_start REAL NOT NULL,      -- simulation time (seconds)
    t_end REAL NOT NULL,
    link_type TEXT NOT NULL,     -- 'ground_sat', 'intra_plane', 'cross_plane'
    data_rate_bps REAL DEFAULT 1000000
);

-- Relay requests (active chunk relay operations)
CREATE TABLE relay_requests (
    id TEXT PRIMARY KEY,
    chunk_id TEXT NOT NULL REFERENCES chunks(id),
    file_id TEXT NOT NULL REFERENCES files(id),
    path TEXT NOT NULL,          -- JSON: ["sat-0", "sat-3", "sat-5"]
    current_hop INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending', -- pending, in_transit, delivered, failed
    initiated_at REAL,
    estimated_arrival REAL,
    actual_arrival REAL
);

-- Store-and-forward buffer (chunks waiting for contact window)
CREATE TABLE forward_buffer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id TEXT NOT NULL REFERENCES nodes(id),
    chunk_id TEXT NOT NULL,
    destination TEXT NOT NULL,    -- final destination node
    next_hop TEXT,                -- next relay node
    buffered_at REAL NOT NULL,
    ttl REAL DEFAULT 3600,       -- seconds before expiry
    priority INTEGER DEFAULT 0
);

-- Index for fast contact lookups
CREATE INDEX idx_contact_source_time ON contact_plan(source_id, t_start);
CREATE INDEX idx_contact_dest_time ON contact_plan(dest_id, t_start);
```

### 8.4 Key Algorithm Pseudocode

#### Contact Plan Builder

```typescript
function buildContactPlan(
  satellites: Satellite[],
  groundStation: GroundStation,
  simDuration: number,      // seconds
  scanStep: number = 30     // seconds
): Contact[] {
  const contacts: Contact[] = [];
  const maxISLRange = 3000;       // km
  const maxGroundRange = 2000;    // km (elevation > ~10°)

  // Satellite-to-Satellite contacts
  for (let i = 0; i < satellites.length; i++) {
    for (let j = i + 1; j < satellites.length; j++) {
      let inContact = false;
      let contactStart = 0;

      for (let t = 0; t <= simDuration; t += scanStep) {
        const dist = distance3D(
          satellites[i].positionAt(t),
          satellites[j].positionAt(t)
        );
        const samePlane = satellites[i].orbitalPlane === satellites[j].orbitalPlane;
        const range = samePlane ? maxISLRange * 1.5 : maxISLRange;

        if (dist <= range && !inContact) {
          inContact = true;
          contactStart = t;
        } else if ((dist > range || t >= simDuration) && inContact) {
          inContact = false;
          if (t - contactStart >= 10) {
            contacts.push({
              source: satellites[i].id,
              dest: satellites[j].id,
              tStart: contactStart,
              tEnd: t,
              type: samePlane ? 'intra_plane' : 'cross_plane',
              dataRate: samePlane ? 10_000_000 : 5_000_000
            });
            // Bidirectional
            contacts.push({
              source: satellites[j].id,
              dest: satellites[i].id,
              tStart: contactStart,
              tEnd: t,
              type: samePlane ? 'intra_plane' : 'cross_plane',
              dataRate: samePlane ? 10_000_000 : 5_000_000
            });
          }
        }
      }
    }
  }

  // Ground-to-Satellite contacts
  for (const sat of satellites) {
    let inContact = false;
    let contactStart = 0;

    for (let t = 0; t <= simDuration; t += scanStep) {
      const dist = distance3D(groundStation.position, sat.positionAt(t));
      if (dist <= maxGroundRange && !inContact) {
        inContact = true;
        contactStart = t;
      } else if ((dist > maxGroundRange || t >= simDuration) && inContact) {
        inContact = false;
        if (t - contactStart >= 10) {
          contacts.push({
            source: 'ground',
            dest: sat.id,
            tStart: contactStart,
            tEnd: t,
            type: 'ground_sat',
            dataRate: 20_000_000
          });
          contacts.push({
            source: sat.id,
            dest: 'ground',
            tStart: contactStart,
            tEnd: t,
            type: 'ground_sat',
            dataRate: 20_000_000
          });
        }
      }
    }
  }

  return contacts.sort((a, b) => a.tStart - b.tStart);
}
```

#### CGR Router (Time-Dependent Dijkstra)

```typescript
interface Route {
  path: { nodeId: string; arrivalTime: number }[];
  totalLatency: number;
  hopCount: number;
}

function cgrRoute(
  source: string,
  destination: string,
  tNow: number,
  contacts: Contact[],
  nodeIds: string[]
): Route | null {
  // Index contacts by source
  const contactIndex = new Map<string, Contact[]>();
  for (const c of contacts) {
    if (!contactIndex.has(c.source)) contactIndex.set(c.source, []);
    contactIndex.get(c.source)!.push(c);
  }

  // Time-dependent Dijkstra
  const arrivalTime = new Map<string, number>();
  const previous = new Map<string, { node: string; departTime: number }>();
  const visited = new Set<string>();

  for (const id of nodeIds) arrivalTime.set(id, Infinity);
  arrivalTime.set(source, tNow);

  // Priority queue: [arrival_time, node_id]
  const pq = new MinHeap<[number, string]>();
  pq.push([tNow, source]);

  while (!pq.isEmpty()) {
    const [tArr, current] = pq.pop()!;

    if (visited.has(current)) continue;
    visited.add(current);

    if (current === destination) break;

    // Explore contacts from current node
    for (const contact of contactIndex.get(current) ?? []) {
      const neighbor = contact.dest;
      if (visited.has(neighbor)) continue;
      if (tArr > contact.tEnd) continue;  // missed this window

      const tDepart = Math.max(tArr, contact.tStart);
      const propagationDelay = estimateDelay(contact);
      const tArriveNeighbor = tDepart + propagationDelay;

      if (tArriveNeighbor < (arrivalTime.get(neighbor) ?? Infinity)) {
        arrivalTime.set(neighbor, tArriveNeighbor);
        previous.set(neighbor, { node: current, departTime: tDepart });
        pq.push([tArriveNeighbor, neighbor]);
      }
    }
  }

  // Reconstruct path
  if (arrivalTime.get(destination) === Infinity) return null;

  const path: { nodeId: string; arrivalTime: number }[] = [];
  let node = destination;
  while (node !== source) {
    path.push({ nodeId: node, arrivalTime: arrivalTime.get(node)! });
    node = previous.get(node)!.node;
  }
  path.push({ nodeId: source, arrivalTime: tNow });
  path.reverse();

  return {
    path,
    totalLatency: arrivalTime.get(destination)! - tNow,
    hopCount: path.length - 1
  };
}

function estimateDelay(contact: Contact): number {
  // Simplified: fixed delay based on link type
  switch (contact.type) {
    case 'ground_sat': return 0.005;   // 5ms
    case 'intra_plane': return 0.010;  // 10ms
    case 'cross_plane': return 0.015;  // 15ms
    default: return 0.020;
  }
}
```

#### Relay-Assisted Chunk Fetcher

```typescript
async function fetchChunksWithRelay(
  fileMetadata: FileMetadata,
  groundStation: string,
  tNow: number,
  contacts: Contact[],
  nodeIds: string[]
): Promise<{ chunks: Buffer[]; stats: DownloadStats }> {

  const k = fileMetadata.erasure_k;
  const chunkLocations = fileMetadata.chunkMap;
  const stats: DownloadStats = {
    directChunks: 0,
    relayedChunks: 0,
    dtnWaitChunks: 0,
    totalLatency: 0,
    hopsUsed: []
  };

  // Classify chunks by reachability
  const direct: ChunkRequest[] = [];
  const relay: ChunkRequest[] = [];
  const unreachable: ChunkRequest[] = [];

  for (const [chunkId, satId] of Object.entries(chunkLocations)) {
    if (isDirectlyVisible(groundStation, satId, tNow)) {
      direct.push({ chunkId, satId, method: 'direct' });
    } else {
      const route = cgrRoute(groundStation, satId, tNow, contacts, nodeIds);
      if (route) {
        relay.push({ chunkId, satId, method: 'relay', route });
      } else {
        unreachable.push({ chunkId, satId, method: 'dtn_wait' });
      }
    }
  }

  const reachableCount = direct.length + relay.length;

  if (reachableCount < k) {
    // Not enough chunks reachable — schedule DTN wait
    const eta = estimateNextContact(groundStation, unreachable, contacts, tNow);
    return {
      chunks: [],
      stats: { ...stats, dtnWaitChunks: unreachable.length, eta }
    };
  }

  // Fetch what we need: prefer direct, then relay
  const toFetch = [...direct, ...relay].slice(0, k);
  const chunks: Buffer[] = [];

  for (const req of toFetch) {
    if (req.method === 'direct') {
      chunks.push(await directFetch(req.satId, req.chunkId));
      stats.directChunks++;
    } else {
      chunks.push(await relayFetch(req.route!, req.chunkId));
      stats.relayedChunks++;
      stats.hopsUsed.push(req.route!.hopCount);
    }
  }

  // Emit events for visualization
  emitDownloadComplete({
    fileId: fileMetadata.id,
    stats,
    message: `Downloaded: ${stats.directChunks} direct + ${stats.relayedChunks} relayed`
  });

  return { chunks, stats };
}
```

---

## 9. Frontend Visualization Upgrades

### 9.1 New Visual Elements

```
CURRENT 3D SCENE:
  ✅ Earth
  ✅ Orbital rings
  ✅ Satellite dots (moving)
  ✅ Chunk transfer particles (ground ↔ satellite)
  ✅ Node status colors (green/red)

NEW ADDITIONS:
  🆕 ISL connection lines between satellites
     - Cyan dashed lines = active ISL link
     - Lines appear/disappear as satellites move in/out of range
     - Pulse effect when data traverses the link

  🆕 Ground station visibility cone
     - Translucent cone projecting upward from ground station
     - Satellites inside cone = directly reachable
     - Satellites outside = need relay

  🆕 Relay path visualization
     - When chunk is relayed: glowing particle trail along the FULL path
     - Different color per hop (e.g., cyan → violet → gold)
     - Hop counter badge on the particle: "2 hops", "3 hops"

  🆕 Store-and-forward indicator
     - Satellite carrying a buffered chunk glows orange
     - Trail behind it shows it's physically carrying data
     - Countdown timer: "Delivering in 12 min"

  🆕 Contact timeline panel (2D overlay)
     - Horizontal timeline showing upcoming contact windows
     - Visual: Gantt-chart style bars per satellite pair
     - Highlights current active contacts
```

### 9.2 Updated Dashboard Layout

```
┌──────────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE v2        [☀️ Solar Activity: Moderate]      │
├─────────────────────┬────────────────────────────────────────┤
│                     │  Network Topology                      │
│                     │  ┌──────────────────────────────────┐  │
│   3D Orbital View   │  │ ISL Links Active: 8/12           │  │
│                     │  │ Direct Satellites: 3/6            │  │
│   [Shows ISL lines  │  │ Relay-Reachable: 2/6             │  │
│    + visibility     │  │ Unreachable: 1/6                  │  │
│    cone + relay     │  │                                    │  │
│    particles]       │  │ Avg Relay Latency: 25ms           │  │
│                     │  │ Max Hops Used: 3                   │  │
│                     │  └──────────────────────────────────┘  │
│                     ├────────────────────────────────────────┤
│                     │  Actions                               │
│                     │  [📤 Upload File]                      │
│                     │  [📥 Download File]                    │
│                     │  [💥 Simulate Failure]                 │
│                     │  [🌍 Rotate Earth (change visibility)] │
│                     │  [⏩ Fast Forward Time]                │
├─────────────────────┼────────────────────────────────────────┤
│  Contact Timeline   │  Download Details                      │
│  ┌───────────────┐  │  ┌──────────────────────────────────┐  │
│  │ t=0   5m  10m │  │  │ cat.jpg — Downloading...          │  │
│  │ S0-S3 ████    │  │  │                                    │  │
│  │ S1-S4    ████ │  │  │ D1 ← Sat-0  DIRECT  ✅ 3ms       │  │
│  │ GS-S0 ██     │  │  │ D3 ← Sat-1  DIRECT  ✅ 4ms       │  │
│  │ GS-S2     ███│  │  │ P2 ← Sat-2  DIRECT  ✅ 5ms       │  │
│  │ S2-S5  █████ │  │  │ D4 ← Sat-4  RELAY   ⏳ via Sat-1 │  │
│  └───────────────┘  │  │      [Sat-4]→[Sat-1]→[Ground]     │  │
│                     │  │      Hops: 2 | ETA: 15ms           │  │
│                     │  └──────────────────────────────────┘  │
└─────────────────────┴────────────────────────────────────────┘
```

### 9.3 Key Demo Moments (Upgraded Demo Script)

```
1. UPLOAD: Drop file → chunks fly to 6 satellites
   "Each chunk is erasure-coded: 4 data + 2 parity"

2. SHOW ISL MESH: Highlight the inter-satellite laser links
   "Each satellite has 4 laser links forming a mesh network"

3. ROTATE EARTH: Spin so only 3 satellites face ground station
   "Now we can only see 3 of 6 satellites directly"

4. DOWNLOAD: Request the file
   "We need 4 chunks but only see 3 satellites..."
   → Show 3 direct downloads (fast, green particles)
   → Show 1 relay download (particle goes Sat-4 → Sat-1 → Ground)
   "The 4th chunk was RELAYED through the satellite mesh!"

5. SOLAR FLARE: Kill 2 satellites
   "Solar flare knocks out 2 satellites and their ISL links"
   → Mesh topology updates, some ISL lines disappear
   → Remaining 4 chunks still sufficient (erasure coding)
   → But routing paths change — show rerouting animation

6. DTN WAIT: Kill one more satellite so only 3 chunks reachable
   "Now we're short. But look — satellite carrying our chunk
    is orbiting toward us..."
   → Show satellite with glowing chunk orbiting toward ground station
   → Countdown timer: "Data arriving in 8 minutes"
   → Satellite enters visibility cone → chunk downloads
   "The satellite physically CARRIED our data into range!"

7. RECOVERY: Bring satellites back → auto-rebalance
   "System heals itself — redistributing chunks for resilience"
```

---

## 10. Implementation Priority for Hackathon

### Must-Have (Core Demo)

| Component | Effort | Impact |
|---|---|---|
| ISL topology engine (which sats can see which) | 2 hours | Enables everything |
| Contact plan builder (pre-compute windows) | 1 hour | Required for routing |
| CGR router (time-dependent Dijkstra) | 2 hours | The "wow" algorithm |
| Relay-assisted download flow | 2 hours | The key demo moment |
| ISL lines in 3D scene | 1 hour | Visual payoff |
| Relay particle animation | 1 hour | Makes relay visible |

### Nice-to-Have (Polish)

| Component | Effort | Impact |
|---|---|---|
| Visibility cone from ground station | 1 hour | Helps explain the problem |
| Contact timeline panel (Gantt chart) | 2 hours | Shows time-varying nature |
| Store-and-forward buffer visualization | 1 hour | DTN demo moment |
| Data mule animation (satellite carrying data) | 1 hour | Visually compelling |
| Relay hop counter badges | 30 min | Educational detail |
| Earth rotation control (change visibility) | 30 min | Interactive demo |

### Skip (Overkill for Hackathon)

| Feature | Why Skip |
|---|---|
| Full Bundle Protocol implementation | Simulate the concept, don't implement the RFC |
| Realistic antenna gain patterns | Binary in-range/out-of-range is fine |
| K-shortest paths with load balancing | Single best path is sufficient |
| Custody transfer protocol | Fire-and-forget with retry is enough |
| Variable data rates based on distance | Fixed rates per link type |
| Seam problem simulation | Cool but adds complexity without core value |
| Network coding (XOR of chunks) | Interesting optimization but not essential |

---

## 11. Summary — The Upgrade in One Picture

```
BEFORE (RESEARCH.md):
  Ground ←→ Sat (direct only)
  Sat is offline? Use erasure coding or wait.

  Ground ──── Sat-0 (D1) ✅
  Ground ──── Sat-1 (D3) ✅
  Ground ──── Sat-2 (P2) ✅
  Ground ──✗─ Sat-4 (D4) ❌ can't reach → FAIL or WAIT

AFTER (this document):
  Ground ←→ Sat (direct) + Sat ←→ Sat (ISL relay) + DTN wait
  Can't reach directly? Relay through the mesh. No path at all? Wait intelligently.

  Ground ──── Sat-0 (D1) ✅ direct
  Ground ──── Sat-1 (D3) ✅ direct
  Ground ──── Sat-2 (P2) ✅ direct
  Ground ──── Sat-1 ═══ Sat-4 (D4) ✅ relayed via ISL!

  Erasure coding protects against lost chunks.
  ISL relay protects against unreachable satellites.
  DTN store-and-forward protects against temporary disconnection.

  THREE LAYERS OF FAULT TOLERANCE.
```

---

*Upgrade research compiled for COSMEON FS-LITE, February 2026.*
*Based on analysis of Starlink, Iridium, Ceph, IPFS, NASA DTN, and Contact Graph Routing.*
