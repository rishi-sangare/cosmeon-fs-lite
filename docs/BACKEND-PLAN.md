# COSMEON FS-LITE — Final Backend Plan

### Algorithms, Tech Stack, File Structure, Build Order & Frontend Integration

---

## 1. What We Are Building

A **simulation backend** that runs the full orbital file system pipeline: file upload triggers chunking, hashing, erasure coding, consistent hashing placement, Merkle tree construction, orbital position tracking, ISL topology computation, Contact Graph Routing, relay-assisted download, and DTN store-and-forward. The backend **pre-computes the entire simulation**, emits a timestamped event stream, and serves it to the frontend via WebSocket + REST.

```
Input:  A file (any type, any size up to 50MB)
Output: A time-ordered stream of events describing exactly what happened
        to every chunk, on every satellite, at every millisecond.

The frontend replays these events at any speed (0.01x to 10x).
The backend runs at full speed (~100-300ms for the entire simulation).
```

**Reference docs:**
- `RESEARCH.md` — Core algorithms, SQLite schema, consistent hashing, Merkle trees
- `UPGRADE-RESEARCH.md` — ISL relay, CGR routing, contact plan, store-and-forward
- `FRONTEND-FINAL.md` — Event types, WebSocket protocol, component expectations

---

## 2. The Algorithm Pipeline (End-to-End)

### 2.1 Upload Pipeline

```
User drops file
  │
  ├─ 1. CHUNK — Split into 256KB fixed-size chunks
  │     Emit: { type: "CHUNK", chunkIndex, size, timestamp }
  │
  ├─ 2. HASH — SHA-256 each chunk
  │     Emit: { type: "HASH", chunkIndex, hash, timestamp }
  │
  ├─ 3. ENCODE — Reed-Solomon erasure coding (k=4 data + m=2 parity)
  │     Input: k data chunks → Output: k+m total chunks
  │     Emit: { type: "ENCODE", dataChunks: k, parityChunks: m, timestamp }
  │
  ├─ 4. MERKLE — Build Merkle tree from all chunk hashes
  │     Leaf nodes = chunk hashes, root = file verification ID
  │     Emit: { type: "HASH", variant: "merkle_root", rootHash, timestamp }
  │
  ├─ 5. PLACE — Consistent hashing ring assigns chunks to satellites
  │     Ring uses virtual nodes (150 per satellite)
  │     Orbital-plane-aware: spread across planes (never > ceil(n/planes) per plane)
  │     Emit: { type: "PLACE", chunkIndex, targetSat, ringPosition, timestamp }
  │
  ├─ 6. ROUTE — CGR computes transfer path for each chunk
  │     Direct if ground can see satellite, relay via ISL otherwise
  │     Emit: { type: "ROUTE", chunkIndex, path: [...], hops, latencyMs, timestamp }
  │
  ├─ 7. XFER — Simulate transfer along computed path
  │     Each hop emits a separate event with progress
  │     Emit: { type: "XFER", chunkIndex, from, to, hopType, progress, timestamp }
  │
  ├─ 8. VERIFY — Hash verification at destination satellite
  │     Emit: { type: "VERIFY", chunkIndex, sat, hashMatch: true, timestamp }
  │
  └─ 9. DONE — Upload complete
        Emit: { type: "DONE", fileId, totalChunks, merkleRoot, durationMs, timestamp }
```

### 2.2 Download Pipeline

```
User requests file
  │
  ├─ 1. LOOKUP — Fetch metadata (chunk map, erasure params, Merkle root)
  │
  ├─ 2. CLASSIFY — For each chunk, determine reachability at current sim time:
  │     ├─ DIRECT: satellite visible to ground station
  │     ├─ RELAY: reachable via multi-hop ISL
  │     └─ UNREACHABLE: no current path, needs DTN wait
  │     Emit: { type: "ROUTE", method: "direct"|"relay"|"dtn_wait", ... }
  │
  ├─ 3. FETCH — Collect chunks (need k of k+m)
  │     Direct chunks: fast, single hop
  │     Relay chunks: CGR path, multi-hop ISL
  │     Emit: { type: "XFER", ... } for each hop
  │
  ├─ 4. DECODE — If any chunks missing, Reed-Solomon reconstruction
  │     Emit: { type: "ENCODE", variant: "decode", recoveredChunks, timestamp }
  │
  ├─ 5. VERIFY — Merkle tree verification of all chunks + final file hash
  │     Emit: { type: "VERIFY", ... }
  │
  └─ 6. DONE — Download complete
        Emit: { type: "DONE", variant: "download", stats: { direct, relay, dtn }, ... }
```

### 2.3 Failure Scenarios

```
SOLAR FLARE / SATELLITE CRASH:
  ├─ Mark satellite(s) as offline
  ├─ Remove their ISL links from topology
  ├─ Recompute contact plan for remaining constellation
  ├─ Emit: { type: "IMPACT", event: "solar_flare", affectedSats: [...] }
  ├─ Emit: { type: "DAMAGE", sat, chunksLost, chunksRecoverable }
  └─ If chunks were in transit → reroute or fail

CASCADE FAILURE:
  ├─ First sat goes down → ISL links drop
  ├─ Neighboring sat loses cross-plane link → rerouting
  ├─ If chunk was mid-relay → DTN buffer at last successful hop
  └─ Emit events for each step

ORBITAL SHIFT:
  ├─ Modify orbital parameters of one satellite
  ├─ Recompute contact plan
  ├─ Some ISLs break, new ones form
  └─ Show topology healing
```

---

## 3. Tech Stack

### 3.1 Runtime & Language

| Component | Choice | Why |
|---|---|---|
| **Runtime** | Node.js 22 LTS | Single language with frontend, async I/O for sim |
| **Language** | TypeScript 5.x | Type safety for complex algorithm code |
| **Build** | tsx (dev) + tsc (build) | Fast dev iteration, no Webpack needed for backend |
| **Package manager** | npm | Standard, no special setup |

### 3.2 Core Dependencies

```json
{
  "dependencies": {
    "express": "^4.21",
    "socket.io": "^4.8",
    "better-sqlite3": "^11",
    "multer": "^1.4",
    "reed-solomon-erasure": "^1.0",
    "uuid": "^10",
    "cors": "^2.8"
  },
  "devDependencies": {
    "typescript": "^5.7",
    "tsx": "^4.19",
    "@types/express": "^5",
    "@types/better-sqlite3": "^7",
    "@types/multer": "^1.4",
    "@types/uuid": "^10",
    "@types/cors": "^2.8",
    "vitest": "^3"
  }
}
```

### 3.3 Library Notes & Fallbacks

| Library | Purpose | Fallback if Broken |
|---|---|---|
| `reed-solomon-erasure` | RS erasure coding (native bindings) | `galois` (pure JS GF arithmetic) + manual RS matrix multiply |
| `better-sqlite3` | Sync SQLite access | `sql.js` (WASM-based SQLite, no native build needed) |
| `multer` | Multipart file upload parsing | `busboy` (lighter, stream-based) |
| `socket.io` | WebSocket + fallback polling | `ws` (raw WebSocket, no auto-reconnect) |
| `crypto` (built-in) | SHA-256 hashing | Always available, Node.js built-in |

**Erasure coding fallback plan:**
If `reed-solomon-erasure` has native build issues on Windows:
1. Try `@aspect-build/galois` for Galois field arithmetic
2. If all else fails, implement simple XOR parity (m=1 only, not full RS) — still demonstrates the concept
3. Document in code: `// FALLBACK: XOR parity. Full RS would use reed-solomon-erasure`

### 3.4 Database

SQLite via `better-sqlite3`. Single file: `data/cosmeon.db`.

**Full schema** (merged from RESEARCH.md Appendix A + UPGRADE-RESEARCH.md Section 8.3):

```sql
-- Satellite nodes
CREATE TABLE nodes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    orbital_plane INTEGER NOT NULL,
    orbital_phase REAL NOT NULL,         -- radians, initial position
    orbital_radius REAL NOT NULL,        -- km from Earth center (e.g. 6921 = 550km altitude)
    orbital_inclination REAL NOT NULL,   -- radians
    orbital_period REAL DEFAULT 5400,    -- seconds (90 min default)
    status TEXT DEFAULT 'online',        -- online, offline, degraded
    storage_capacity INTEGER DEFAULT 104857600,  -- 100MB default
    storage_used INTEGER DEFAULT 0
);

-- Uploaded files
CREATE TABLE files (
    id TEXT PRIMARY KEY,                 -- SHA-256 of original file
    name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    size INTEGER NOT NULL,
    chunk_size INTEGER DEFAULT 262144,   -- 256KB
    chunk_count INTEGER NOT NULL,
    merkle_root TEXT NOT NULL,
    erasure_k INTEGER NOT NULL,
    erasure_m INTEGER NOT NULL,
    status TEXT DEFAULT 'complete',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Individual chunks (data + parity)
CREATE TABLE chunks (
    id TEXT PRIMARY KEY,                 -- SHA-256 of chunk content
    file_id TEXT NOT NULL REFERENCES files(id),
    chunk_index INTEGER NOT NULL,
    size INTEGER NOT NULL,
    is_parity BOOLEAN DEFAULT FALSE,
    UNIQUE(file_id, chunk_index)
);

-- Where chunks are stored
CREATE TABLE chunk_locations (
    chunk_id TEXT NOT NULL REFERENCES chunks(id),
    node_id TEXT NOT NULL REFERENCES nodes(id),
    stored_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    verified_at DATETIME,
    PRIMARY KEY (chunk_id, node_id)
);

-- ISL link state (recomputed each sim tick)
CREATE TABLE isl_links (
    sat_a TEXT NOT NULL REFERENCES nodes(id),
    sat_b TEXT NOT NULL REFERENCES nodes(id),
    link_type TEXT NOT NULL,             -- 'intra_plane' or 'cross_plane'
    active BOOLEAN DEFAULT TRUE,
    distance_km REAL,
    latency_ms REAL,
    PRIMARY KEY (sat_a, sat_b)
);

-- Pre-computed contact windows
CREATE TABLE contact_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT NOT NULL,
    dest_id TEXT NOT NULL,
    t_start REAL NOT NULL,               -- simulation seconds
    t_end REAL NOT NULL,
    link_type TEXT NOT NULL,             -- 'ground_sat', 'intra_plane', 'cross_plane'
    data_rate_bps REAL DEFAULT 10000000
);

-- Relay operations in progress
CREATE TABLE relay_requests (
    id TEXT PRIMARY KEY,
    chunk_id TEXT NOT NULL,
    file_id TEXT NOT NULL,
    path TEXT NOT NULL,                  -- JSON array of node IDs
    current_hop INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',       -- pending, in_transit, delivered, failed
    initiated_at REAL,
    estimated_arrival REAL
);

-- DTN store-and-forward buffer
CREATE TABLE forward_buffer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id TEXT NOT NULL,
    chunk_id TEXT NOT NULL,
    destination TEXT NOT NULL,
    next_hop TEXT,
    buffered_at REAL NOT NULL,
    ttl REAL DEFAULT 3600,
    priority INTEGER DEFAULT 0
);

-- Indexes
CREATE INDEX idx_chunks_file ON chunks(file_id);
CREATE INDEX idx_locations_node ON chunk_locations(node_id);
CREATE INDEX idx_contact_source ON contact_plan(source_id, t_start);
CREATE INDEX idx_contact_dest ON contact_plan(dest_id, t_start);
CREATE INDEX idx_forward_node ON forward_buffer(node_id);
```

---

## 4. Backend File Structure

```
server/
├── src/
│   ├── index.ts                    # Entry point: Express + Socket.io setup
│   ├── config.ts                   # Constants, defaults, scenario configs
│   │
│   ├── api/
│   │   ├── routes.ts               # Express router: all REST endpoints
│   │   ├── upload.handler.ts       # POST /api/upload — multer + pipeline
│   │   ├── download.handler.ts     # GET /api/download/:fileId
│   │   ├── files.handler.ts        # GET /api/files — list all files
│   │   ├── nodes.handler.ts        # GET /api/nodes — satellite status
│   │   ├── scenario.handler.ts     # POST /api/scenario — load preset
│   │   └── simulation.handler.ts   # POST /api/simulate — trigger events
│   │
│   ├── engine/
│   │   ├── chunker.ts              # Split file into fixed-size chunks
│   │   ├── hasher.ts               # SHA-256 hashing (file + chunks)
│   │   ├── erasure.ts              # Reed-Solomon encode/decode wrapper
│   │   ├── merkle.ts               # Merkle tree build + verify
│   │   ├── hash-ring.ts            # Consistent hashing ring with virtual nodes
│   │   └── placement.ts            # Orbital-plane-aware chunk placement
│   │
│   ├── orbital/
│   │   ├── satellite.ts            # Satellite class: position(t), velocity(t)
│   │   ├── ground-station.ts       # Ground station: fixed position, visibility cone
│   │   ├── constellation.ts        # Constellation manager: all satellites + ground
│   │   ├── orbit-math.ts           # Keplerian orbit math (sin/cos, distance3D)
│   │   └── visibility.ts           # Line-of-sight check, elevation angle
│   │
│   ├── network/
│   │   ├── isl-topology.ts         # ISL link computation (intra + cross plane)
│   │   ├── contact-plan.ts         # Pre-compute all contact windows
│   │   ├── cgr-router.ts           # Contact Graph Routing (time-Dijkstra)
│   │   ├── relay-manager.ts        # Relay-assisted chunk fetching
│   │   └── dtn-buffer.ts           # Store-and-forward buffer manager
│   │
│   ├── simulation/
│   │   ├── event-emitter.ts        # Typed event bus (CosmeonEvent)
│   │   ├── simulator.ts            # Main simulation loop: runs full pipeline
│   │   ├── scenarios.ts            # 6 preset scenarios with configs
│   │   └── clock.ts                # Simulation clock (orbital time tracking)
│   │
│   ├── db/
│   │   ├── database.ts             # SQLite init, migrations, connection
│   │   ├── queries.ts              # Prepared statements for all operations
│   │   └── seed.ts                 # Seed default constellation (6 sats, 2 planes)
│   │
│   ├── ws/
│   │   └── socket-handler.ts       # Socket.io event handlers + room management
│   │
│   └── types/
│       ├── events.ts               # CosmeonEvent union type (all event shapes)
│       ├── satellite.ts            # Satellite, Orbit, Position interfaces
│       ├── network.ts              # Contact, Route, ISLLink interfaces
│       └── file.ts                 # FileMetadata, ChunkInfo, etc.
│
├── data/
│   ├── cosmeon.db                  # SQLite database (gitignored)
│   └── storage/
│       └── nodes/
│           ├── sat-p0-0/chunks/    # Plane 0, Satellite 0
│           ├── sat-p0-1/chunks/    # Plane 0, Satellite 1
│           ├── sat-p0-2/chunks/    # Plane 0, Satellite 2
│           ├── sat-p1-0/chunks/    # Plane 1, Satellite 0
│           ├── sat-p1-1/chunks/    # Plane 1, Satellite 1
│           └── sat-p1-2/chunks/    # Plane 1, Satellite 2
│
├── tests/
│   ├── chunker.test.ts
│   ├── erasure.test.ts
│   ├── merkle.test.ts
│   ├── hash-ring.test.ts
│   ├── cgr-router.test.ts
│   ├── contact-plan.test.ts
│   └── simulator.test.ts
│
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## 5. API Design

### 5.1 REST Endpoints

```
POST   /api/upload              Upload file, run full simulation pipeline
  Body: multipart/form-data { file }
  Response: { fileId, events: CosmeonEvent[], stats }

GET    /api/download/:fileId    Download reconstructed file
  Query: ?scenario=solar_flare  (optional: apply failure before download)
  Response: file binary stream + X-Download-Stats header

GET    /api/files               List all uploaded files
  Response: [{ id, name, size, chunkCount, merkleRoot, createdAt }]

GET    /api/files/:fileId       Get file details + chunk map
  Response: { file, chunks: [{ id, index, isParity, location }] }

GET    /api/nodes               Get all satellite states
  Response: [{ id, name, plane, status, storageUsed, position }]

GET    /api/nodes/:nodeId       Get single satellite detail
  Response: { node, chunks: [...], islLinks: [...] }

POST   /api/scenario            Load a scenario preset
  Body: { scenario: "golden_path" | "solar_flare" | "cascade_failure" | ... }
  Response: { constellation, events: CosmeonEvent[] }

POST   /api/simulate/failure    Trigger satellite failure
  Body: { nodeIds: ["sat-p0-2"], reason: "solar_flare" }
  Response: { affectedChunks, rerouted, events }

POST   /api/simulate/recover    Bring satellite back online
  Body: { nodeIds: ["sat-p0-2"] }
  Response: { rebalancedChunks, events }

GET    /api/topology            Get current ISL topology + contact plan
  Query: ?t=300  (simulation time in seconds)
  Response: { links: [...], contacts: [...], visibleSats: [...] }

GET    /api/contact-plan        Get full pre-computed contact plan
  Response: [{ source, dest, tStart, tEnd, linkType, dataRate }]
```

### 5.2 WebSocket Events (Socket.io)

```typescript
// Server → Client (real-time event stream)
socket.emit('cosmeon:event', event: CosmeonEvent)
socket.emit('cosmeon:batch', events: CosmeonEvent[])     // bulk replay
socket.emit('cosmeon:topology', topology: TopologyState)  // ISL update
socket.emit('cosmeon:positions', positions: SatPosition[])// orbit tick

// Client → Server
socket.on('simulation:start', { scenarioId })
socket.on('simulation:pause')
socket.on('simulation:resume')
socket.on('simulation:seek', { timeSeconds })
socket.on('simulation:speed', { speed: number })          // 0.01 - 10
socket.on('upload:file', { fileName, fileData })
socket.on('download:request', { fileId })
socket.on('failure:trigger', { nodeIds, reason })
socket.on('failure:recover', { nodeIds })
```

### 5.3 Event Type Definition

```typescript
// Shared type used by both backend and frontend (in shared/ or types/)
type CosmeonEvent =
  | { type: 'CHUNK';   ts: number; chunkIndex: number; totalChunks: number; sizeBytes: number }
  | { type: 'HASH';    ts: number; chunkIndex: number; hash: string; variant?: 'merkle_root' }
  | { type: 'ENCODE';  ts: number; k: number; m: number; variant?: 'decode'; recoveredIndices?: number[] }
  | { type: 'PLACE';   ts: number; chunkIndex: number; targetSat: string; ringPosition: number; plane: number }
  | { type: 'ROUTE';   ts: number; chunkIndex: number; path: string[]; hops: number; method: 'direct' | 'relay' | 'dtn_wait'; latencyMs: number }
  | { type: 'XFER';    ts: number; chunkIndex: number; from: string; to: string; hopType: 'ground_sat' | 'intra_plane' | 'cross_plane'; progress: number; totalHops: number; currentHop: number }
  | { type: 'VERIFY';  ts: number; chunkIndex: number; node: string; hashMatch: boolean }
  | { type: 'IMPACT';  ts: number; event: string; affectedSats: string[]; description: string }
  | { type: 'DAMAGE';  ts: number; sat: string; chunksLost: number; chunksRecoverable: number }
  | { type: 'DTN';     ts: number; chunkIndex: number; carrier: string; eta: number; method: 'store_forward' | 'data_mule' }
  | { type: 'DONE';    ts: number; fileId: string; totalChunks: number; merkleRoot: string; durationMs: number; variant?: 'upload' | 'download'; stats?: DownloadStats };
```

---

## 6. Core Algorithm Implementations

### 6.1 Chunker (`engine/chunker.ts`)

```typescript
const CHUNK_SIZE = 256 * 1024; // 256KB

function chunkFile(buffer: Buffer): { chunks: Buffer[]; events: CosmeonEvent[] } {
  const chunks: Buffer[] = [];
  const events: CosmeonEvent[] = [];
  const totalChunks = Math.ceil(buffer.length / CHUNK_SIZE);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, buffer.length);
    chunks.push(buffer.subarray(start, end));
    events.push({ type: 'CHUNK', ts: Date.now(), chunkIndex: i, totalChunks, sizeBytes: end - start });
  }

  return { chunks, events };
}
```

### 6.2 Erasure Coding (`engine/erasure.ts`)

```typescript
// Wraps reed-solomon-erasure or falls back to XOR parity
import ReedSolomon from 'reed-solomon-erasure';

class ErasureCoder {
  private k: number;  // data shards
  private m: number;  // parity shards
  private rs: ReedSolomon;

  constructor(k = 4, m = 2) {
    this.k = k;
    this.m = m;
    this.rs = new ReedSolomon(k, m);
  }

  encode(dataChunks: Buffer[]): { allShards: Buffer[]; parityShards: Buffer[] } {
    // Pad to k chunks if fewer (pad with zeros)
    const padded = this.padToK(dataChunks);
    const shardSize = Math.max(...padded.map(c => c.length));

    // Normalize all shards to same size
    const shards = padded.map(c => {
      const buf = Buffer.alloc(shardSize);
      c.copy(buf);
      return buf;
    });

    // Add empty parity shards
    for (let i = 0; i < this.m; i++) {
      shards.push(Buffer.alloc(shardSize));
    }

    // Encode (fills parity shards in-place)
    this.rs.encode(shards);

    return {
      allShards: shards,
      parityShards: shards.slice(this.k)
    };
  }

  decode(shards: (Buffer | null)[]): Buffer[] {
    // shards array: index i = null means shard i is missing
    this.rs.reconstruct(shards);
    return shards.slice(0, this.k) as Buffer[];
  }

  private padToK(chunks: Buffer[]): Buffer[] {
    if (chunks.length >= this.k) return chunks.slice(0, this.k);
    // Pad with empty buffers
    const padded = [...chunks];
    while (padded.length < this.k) padded.push(Buffer.alloc(0));
    return padded;
  }
}
```

### 6.3 Consistent Hashing (`engine/hash-ring.ts`)

```typescript
// From RESEARCH.md Appendix B, enhanced with orbital-plane awareness
class ConsistentHashRing {
  private ring: Map<number, string> = new Map();
  private sorted: number[] = [];
  private vnodes = 150;
  private nodeMetadata: Map<string, { plane: number }> = new Map();

  addNode(nodeId: string, plane: number) {
    this.nodeMetadata.set(nodeId, { plane });
    for (let i = 0; i < this.vnodes; i++) {
      const pos = this.hash(`${nodeId}:${i}`);
      this.ring.set(pos, nodeId);
      this.sorted.push(pos);
    }
    this.sorted.sort((a, b) => a - b);
  }

  removeNode(nodeId: string) {
    this.sorted = this.sorted.filter(pos => this.ring.get(pos) !== nodeId);
    for (const [pos, nid] of this.ring) {
      if (nid === nodeId) this.ring.delete(pos);
    }
    this.nodeMetadata.delete(nodeId);
  }

  // Get n nodes for a chunk, spreading across orbital planes
  getNodes(key: string, count: number): string[] {
    const nodes: string[] = [];
    const usedPlanes = new Set<number>();
    const pos = this.hash(key);
    let idx = this.findCeiling(pos);

    // First pass: prefer plane diversity
    const seen = new Set<string>();
    let scanned = 0;
    while (nodes.length < count && scanned < this.sorted.length) {
      const nodeId = this.ring.get(this.sorted[idx % this.sorted.length])!;
      if (!seen.has(nodeId)) {
        seen.add(nodeId);
        const plane = this.nodeMetadata.get(nodeId)!.plane;
        if (!usedPlanes.has(plane) || nodes.length >= count - 1) {
          nodes.push(nodeId);
          usedPlanes.add(plane);
        }
      }
      idx++;
      scanned++;
    }

    // Fill remaining if plane diversity wasn't enough
    if (nodes.length < count) {
      for (const nid of seen) {
        if (!nodes.includes(nid)) {
          nodes.push(nid);
          if (nodes.length >= count) break;
        }
      }
    }

    return nodes;
  }

  private hash(key: string): number {
    const crypto = require('crypto');
    const h = crypto.createHash('sha256').update(key).digest();
    return h.readUInt32BE(0);
  }

  private findCeiling(pos: number): number {
    let lo = 0, hi = this.sorted.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.sorted[mid] < pos) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}
```

### 6.4 Merkle Tree (`engine/merkle.ts`)

```typescript
// From RESEARCH.md Appendix B
import { createHash } from 'crypto';

interface MerkleNode {
  hash: string;
  left?: MerkleNode;
  right?: MerkleNode;
  chunkIndex?: number;  // leaf only
}

function buildMerkleTree(chunkHashes: string[]): MerkleNode {
  let level: MerkleNode[] = chunkHashes.map((hash, i) => ({
    hash,
    chunkIndex: i,
  }));

  while (level.length > 1) {
    const next: MerkleNode[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) {
        const combined = sha256(level[i].hash + level[i + 1].hash);
        next.push({ hash: combined, left: level[i], right: level[i + 1] });
      } else {
        next.push(level[i]); // odd node promoted
      }
    }
    level = next;
  }

  return level[0];
}

function verifyChunk(tree: MerkleNode, chunkIndex: number, chunkHash: string): boolean {
  // Walk tree to find leaf, verify hash matches
  const leaf = findLeaf(tree, chunkIndex);
  return leaf !== null && leaf.hash === chunkHash;
}

function sha256(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}
```

### 6.5 Orbital Math (`orbital/orbit-math.ts`)

```typescript
// Simplified Keplerian orbit (from RESEARCH.md Section 4.1)
interface Position3D { x: number; y: number; z: number; }

function satellitePosition(
  t: number,            // simulation time in seconds
  phase: number,        // initial phase (radians)
  inclination: number,  // orbital inclination (radians)
  radius: number,       // orbital radius (km from Earth center)
  period: number        // orbital period (seconds)
): Position3D {
  const omega = (2 * Math.PI) / period;  // angular velocity
  const angle = omega * t + phase;

  return {
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle) * Math.cos(inclination),
    z: radius * Math.sin(angle) * Math.sin(inclination),
  };
}

function distance3D(a: Position3D, b: Position3D): number {
  return Math.sqrt(
    (a.x - b.x) ** 2 +
    (a.y - b.y) ** 2 +
    (a.z - b.z) ** 2
  );
}

function isVisible(
  groundPos: Position3D,
  satPos: Position3D,
  maxRange: number
): boolean {
  return distance3D(groundPos, satPos) <= maxRange;
}
```

### 6.6 CGR Router (`network/cgr-router.ts`)

Full implementation in UPGRADE-RESEARCH.md Section 8.4. Uses a MinHeap priority queue for time-dependent Dijkstra. Key function signature:

```typescript
function cgrRoute(
  source: string,
  destination: string,
  tNow: number,
  contacts: Contact[]
): Route | null
```

Returns `{ path, totalLatency, hopCount }` or `null` if unreachable.

### 6.7 Contact Plan Builder (`network/contact-plan.ts`)

Full implementation in UPGRADE-RESEARCH.md Section 8.4. Scans all satellite pairs + ground station at 30-second intervals over the simulation duration. Produces the list of `Contact` entries stored in the `contact_plan` table.

---

## 7. Caching Strategy

### 7.1 What to Cache

| Data | Cache Location | TTL | Invalidation |
|---|---|---|---|
| **Contact plan** | In-memory array | Entire simulation | Recompute on constellation change or scenario load |
| **Satellite positions** | Compute on demand | N/A (pure function of time) | Never cached — `position(t)` is cheap math |
| **ISL topology** | In-memory adjacency map | 30 seconds | Recompute when positions change significantly |
| **CGR routes** | LRU cache (Map) | 60 seconds | Invalidate on topology change or satellite failure |
| **Chunk hashes** | SQLite (permanent) | Forever | Never changes (content-addressed) |
| **File metadata** | SQLite + in-memory Map | Session | Invalidate on file delete |
| **Event stream** | In-memory array per file | Session | Clear on new upload/scenario |

### 7.2 Relay Cache (ISL Nodes)

From UPGRADE-RESEARCH.md Section 6.2: when a satellite relays a chunk, it caches a copy. Implemented as:

```typescript
// In relay-manager.ts
class RelayCache {
  private cache: Map<string, { data: Buffer; cachedAt: number }> = new Map();
  private maxSize = 10;  // per satellite

  store(chunkId: string, data: Buffer, t: number) {
    if (this.cache.size >= this.maxSize) {
      // LRU eviction: remove oldest
      const oldest = [...this.cache.entries()].sort((a, b) => a[1].cachedAt - b[1].cachedAt)[0];
      this.cache.delete(oldest[0]);
    }
    this.cache.set(chunkId, { data, cachedAt: t });
  }

  get(chunkId: string): Buffer | null {
    return this.cache.get(chunkId)?.data ?? null;
  }
}
```

### 7.3 Pre-computation Strategy

On scenario load or constellation change:
1. Compute contact plan for full simulation duration (5400s = 1 orbit) — ~50ms
2. Build ISL topology snapshot at t=0 — ~5ms
3. Pre-seed CGR route cache for ground→each satellite — ~20ms

Total startup: < 100ms. Negligible.

---

## 8. Frontend-Backend Connection

### 8.1 Architecture

```
Frontend (React/Vite)          Backend (Express/Socket.io)
────────────────────           ──────────────────────────

  EventPlayer class            Simulator runs full pipeline
  (replays events at           at full speed (~100-300ms)
   any speed 0.01x-10x)

  Zustand store ◄──────────── REST: /api/upload returns { events[] }

  R3F 3D scene ◄──────────── WebSocket: cosmeon:event (real-time)

  Log panel ◄────────────── WebSocket: cosmeon:batch (bulk replay)

  Controls ────────────────► WebSocket: simulation:* commands

  File upload ─────────────► REST: POST /api/upload (multipart)
  File download ───────────► REST: GET /api/download/:fileId
```

### 8.2 Connection Flow

```
1. Frontend loads → connects Socket.io to ws://localhost:3001
2. User selects scenario → POST /api/scenario { scenario: "golden_path" }
   Backend returns: { constellation config, pre-computed contact plan }
3. Frontend initializes 3D scene with satellite positions
4. User uploads file → POST /api/upload (multipart form data)
   Backend:
     a. Runs full pipeline (chunk→hash→encode→place→route→xfer→verify)
     b. Collects all CosmeonEvent[] with timestamps
     c. Returns { fileId, events[], stats }
5. Frontend loads events into EventPlayer
6. EventPlayer.tick() on each frame → emits events at current playback speed
7. Each event updates Zustand store → React components re-render
   - PLACE events → satellite dots change color
   - XFER events → transfer particles spawn
   - ROUTE events → path lines draw
   - VERIFY events → check marks appear
   - IMPACT events → satellites flash red
8. User can pause, seek, step, change speed at any time
```

### 8.3 Shared Types

Create a `shared/` directory at the project root (not inside server/ or client/):

```
cosmeon-fs-lite/
├── shared/
│   └── types.ts        # CosmeonEvent, ConstellationConfig, etc.
├── server/
│   └── ...             # imports from ../shared/types
└── client/
    └── ...             # imports from ../shared/types
```

Both `server/tsconfig.json` and `client/tsconfig.json` reference `shared/` via path aliases.

---

## 9. Scenario Presets

Six scenarios, each configuring the constellation + injecting failure events at specific times:

```typescript
// From FRONTEND-FINAL.md Section 5

const SCENARIOS = {
  golden_path: {
    // No failures. Shows the full pipeline working perfectly.
    // 6 sats, 2 planes, all online, all ISLs active.
    failures: [],
    description: "Perfect conditions — all satellites online, all links active"
  },

  partial_eclipse: {
    // 2 satellites go offline at t=1200s (20 min)
    failures: [
      { type: 'IMPACT', ts: 1200, event: 'eclipse', affectedSats: ['sat-p0-2', 'sat-p1-1'] }
    ],
    description: "2 satellites lose power in Earth's shadow"
  },

  solar_flare: {
    // Sudden radiation event knocks out 2 satellites + their ISLs
    failures: [
      { type: 'IMPACT', ts: 800, event: 'solar_flare', affectedSats: ['sat-p0-1', 'sat-p1-2'] }
    ],
    description: "Solar flare disables 2 satellites — erasure coding saves the day"
  },

  cascade_failure: {
    // Progressive failure: sat1 at t=600, then sat2 (its neighbor) at t=900
    failures: [
      { type: 'IMPACT', ts: 600, event: 'hardware', affectedSats: ['sat-p0-2'] },
      { type: 'IMPACT', ts: 900, event: 'cascade', affectedSats: ['sat-p1-0'] }
    ],
    description: "Cascading hardware failure across orbital planes"
  },

  orbital_shift: {
    // One satellite drifts to new orbit, ISL links reorganize
    modifications: [
      { ts: 400, sat: 'sat-p0-1', newPhase: 1.2 }  // phase shift
    ],
    description: "Satellite orbital correction changes ISL topology"
  },

  data_mule: {
    // All relay paths blocked. Must wait for physical orbit to deliver.
    // Start with only 2 sats visible, file needs 4 chunks.
    // Sat carrying chunk must orbit into ground station range.
    failures: [
      { type: 'IMPACT', ts: 0, event: 'geometry', affectedSats: ['sat-p0-1', 'sat-p0-2', 'sat-p1-2'] }
    ],
    description: "Most satellites out of range — data must physically orbit to you"
  }
};
```

---

## 10. Default Constellation

```typescript
// 6 satellites in 2 orbital planes, 3 per plane
// From RESEARCH.md Section 5.4 + UPGRADE-RESEARCH.md ISL model

const DEFAULT_CONSTELLATION = {
  planes: [
    { id: 0, raan: 0, inclination: 53 * (Math.PI / 180), altitude: 550 },       // ~Starlink shell
    { id: 1, raan: Math.PI / 3, inclination: 53 * (Math.PI / 180), altitude: 550 }
  ],
  satellites: [
    // Plane 0 (3 sats, evenly spaced 120 degrees apart)
    { id: 'sat-p0-0', name: 'Alpha',   plane: 0, phase: 0 },
    { id: 'sat-p0-1', name: 'Beta',    plane: 0, phase: 2 * Math.PI / 3 },
    { id: 'sat-p0-2', name: 'Gamma',   plane: 0, phase: 4 * Math.PI / 3 },
    // Plane 1 (3 sats, offset by 60 degrees from plane 0)
    { id: 'sat-p1-0', name: 'Delta',   plane: 1, phase: Math.PI / 3 },
    { id: 'sat-p1-1', name: 'Epsilon', plane: 1, phase: Math.PI },
    { id: 'sat-p1-2', name: 'Zeta',    plane: 1, phase: 5 * Math.PI / 3 },
  ],
  orbitalRadius: 6921,      // km (Earth radius 6371 + 550km altitude)
  orbitalPeriod: 5400,       // seconds (90 minutes)
  islMaxRange: 3000,         // km for cross-plane ISL
  islIntraMultiplier: 1.5,   // intra-plane ISL range = 3000 * 1.5 = 4500 km
  groundStation: {
    lat: 28.6139,            // New Delhi (or wherever you want)
    lon: 77.2090,
    elevationMin: 10,        // degrees
    maxRange: 2000           // km simplified visibility range
  },
  erasure: { k: 4, m: 2 }
};
```

---

## 11. Build Order — Step-by-Step Implementation Plan

### Philosophy: Backend-First, Then Frontend, Then Connect

**Why backend first:**
- The algorithms ARE the product. Frontend without algorithms = empty visualization
- Backend can be tested independently (REST API + unit tests)
- Event format must be stable before frontend consumes it
- Frontend can use mock data while backend isn't ready (but backend can't be mocked)

### Phase 0: Project Setup (30 min)

```
Step 0.1: Initialize monorepo structure
  mkdir cosmeon-fs-lite && cd cosmeon-fs-lite
  mkdir server client shared

Step 0.2: Server setup
  cd server && npm init -y
  npm i express socket.io better-sqlite3 multer cors uuid
  npm i -D typescript tsx @types/express @types/better-sqlite3 @types/multer @types/cors @types/uuid vitest
  Create tsconfig.json (target: ES2022, module: NodeNext)

Step 0.3: Client setup
  cd client && npm create vite@latest . -- --template react-ts
  npm i @react-three/fiber @react-three/drei three socket.io-client zustand tailwindcss recharts
  npm i -D @types/three

Step 0.4: Shared types
  Create shared/types.ts with CosmeonEvent union type

Step 0.5: Git init + .gitignore
  git init
  Add: node_modules/, data/cosmeon.db, data/storage/, dist/
```

### Phase 1: Core Engine — No Network, No Orbits (3-4 hours)

Build the chunk pipeline that works with "static satellites" (always reachable).

```
Step 1.1: Database setup (db/database.ts, db/seed.ts)
  - Create SQLite tables (full schema from Section 3.4)
  - Seed 6 satellites with orbital params
  - Test: database creates, seed runs

Step 1.2: Chunker (engine/chunker.ts)
  - Split Buffer into 256KB chunks
  - Return chunks + CHUNK events
  - Test: 1MB file → 4 chunks, 300KB file → 2 chunks

Step 1.3: Hasher (engine/hasher.ts)
  - SHA-256 for file + each chunk
  - Return hashes + HASH events
  - Test: deterministic hashes, same content = same hash

Step 1.4: Merkle tree (engine/merkle.ts)
  - Build tree from chunk hashes
  - Return root hash + tree structure
  - Verify function: given chunk index + hash, verify against tree
  - Test: tamper one chunk → verification fails

Step 1.5: Erasure coding (engine/erasure.ts)
  - Wrap reed-solomon-erasure (or XOR fallback)
  - encode(k data chunks) → k+m shards
  - decode(shards with nulls) → original k chunks
  - Test: encode 4 chunks, null any 2, decode succeeds

Step 1.6: Consistent hashing ring (engine/hash-ring.ts)
  - Add 6 nodes with orbital planes
  - getNodes(chunkKey, count=6) → 6 unique satellites
  - Test: plane diversity, node removal → minimal rehashing

Step 1.7: Upload pipeline integration
  - Wire: chunk → hash → encode → merkle → place
  - Store chunks to disk (data/storage/nodes/sat-*/chunks/)
  - Store metadata to SQLite
  - Return full event stream
  - Test: upload file → all chunks on disk → download reconstructs

Step 1.8: Express server + upload endpoint
  - POST /api/upload with multer
  - Returns { fileId, events[], stats }
  - GET /api/download/:fileId → reconstruct + return file
  - GET /api/files → list files
  - Test: curl upload → curl download → diff = identical
```

**Milestone: End of Phase 1**
At this point you can upload a file via API, it gets chunked, erasure-coded, hashed, Merkle-treed, and distributed to satellite folders. You can download it back. Events are emitted but not yet streamed to frontend.

### Phase 2: Orbital Mechanics + ISL Topology (2-3 hours)

Add time-dependent positions and network topology.

```
Step 2.1: Orbital math (orbital/orbit-math.ts)
  - satellitePosition(t, phase, inclination, radius, period) → {x,y,z}
  - distance3D(a, b) → km
  - Test: satellite at t=0 and t=period → same position

Step 2.2: Satellite class (orbital/satellite.ts)
  - Wraps orbital params + positionAt(t)
  - Status management (online/offline/degraded)

Step 2.3: Ground station (orbital/ground-station.ts)
  - Fixed position (lat/lon → x,y,z)
  - isVisible(satellite, t) based on distance

Step 2.4: Constellation manager (orbital/constellation.ts)
  - Holds all satellites + ground station
  - positionsAt(t) → all positions
  - visibleSatellites(t) → which sats ground can see

Step 2.5: ISL topology (network/isl-topology.ts)
  - computeTopology(t) → adjacency list of active ISL links
  - Intra-plane: always connected (adjacent in same plane)
  - Cross-plane: connected if distance < 3000km
  - Returns: ISLLink[] with latency estimates

Step 2.6: Contact plan builder (network/contact-plan.ts)
  - Scan simulation duration at 30s steps
  - Build Contact[] array for all pairs
  - Store in SQLite contact_plan table
  - Test: verify same-plane sats have continuous contacts

Step 2.7: Wire topology to existing pipeline
  - Upload now uses ISL topology to determine transfer paths
  - If satellite not visible → needs relay (placeholder for Phase 3)
  - Add /api/topology and /api/contact-plan endpoints
```

**Milestone: End of Phase 2**
Satellites have positions that change over time. ISL links appear and disappear. Contact plan is pre-computed. API returns topology data. But routing still uses simple direct transfer.

### Phase 3: CGR Routing + Relay + DTN (2-3 hours)

The flagship algorithms.

```
Step 3.1: Min-heap utility (or use a package)
  - Simple binary heap for priority queue
  - Test: push/pop ordering

Step 3.2: CGR router (network/cgr-router.ts)
  - Time-dependent Dijkstra from UPGRADE-RESEARCH.md
  - cgrRoute(source, dest, tNow, contacts) → Route | null
  - Test: known topology → correct shortest path
  - Test: missed contact window → no route

Step 3.3: Relay manager (network/relay-manager.ts)
  - fetchChunksWithRelay() from UPGRADE-RESEARCH.md
  - Phase 1: direct fetch from visible sats
  - Phase 2: relay fetch via CGR paths
  - Phase 3: DTN schedule if unreachable
  - Returns: chunks + ROUTE/XFER/DTN events

Step 3.4: DTN buffer (network/dtn-buffer.ts)
  - Store chunk at intermediate satellite
  - Track TTL
  - Deliver when contact window opens
  - Emit DTN events

Step 3.5: Wire to download pipeline
  - GET /api/download now uses relay-assisted fetch
  - Returns download stats (direct/relay/dtn counts)
  - Events show full relay paths

Step 3.6: Failure simulation
  - POST /api/simulate/failure → mark sats offline, recompute topology
  - POST /api/simulate/recover → bring back, rebalance
  - Events: IMPACT, DAMAGE
```

**Milestone: End of Phase 3**
Full backend is complete. Upload distributes chunks. Download uses relay + DTN. Failures are simulated. All events are generated with correct timestamps.

### Phase 4: WebSocket + Scenarios (1-2 hours)

Connect real-time streaming and scenario presets.

```
Step 4.1: Socket.io integration (ws/socket-handler.ts)
  - Server-side: emit events on upload/download/failure
  - Client commands: start, pause, seek, speed

Step 4.2: Scenario system (simulation/scenarios.ts)
  - 6 preset scenarios with configs
  - POST /api/scenario loads constellation + injects failures
  - Returns full event stream for scenario

Step 4.3: Event replay system (simulation/simulator.ts)
  - Simulator.run(scenario) → CosmeonEvent[]
  - Timestamps are relative to simulation start
  - Entire sim runs in <300ms, events streamed to client
```

**Milestone: End of Phase 4**
Backend is fully feature-complete. All scenarios work. WebSocket streams events. REST API serves everything the frontend needs.

### Phase 5: Frontend (4-6 hours, can start after Phase 1)

Frontend development can begin after Phase 1 using mock events. Full integration after Phase 4.

```
Step 5.1: Basic shell (React + Vite + Tailwind + Zustand)
  - App layout: 55% left (3D) + 45% right (log)
  - Zustand store for events, satellites, speed
  - Socket.io connection

Step 5.2: EventPlayer class
  - Loads events from REST response
  - tick(delta) advances playback
  - Speed control, pause, step, seek

Step 5.3: 3D Scene (R3F)
  - Wireframe Earth sphere
  - Satellite InstancedMesh (6 dots)
  - Orbital path lines (drei Line)
  - OrbitControls for camera

Step 5.4: Transfer particles
  - Pooled instanced particles (max 20)
  - Lerp along XFER paths
  - Color by hop type

Step 5.5: ISL links visualization
  - Lines between connected satellites
  - Pulse on data transfer
  - Disappear on failure

Step 5.6: Algorithm log panel
  - Styled cards per event type (from FRONTEND-FINAL.md Section 7)
  - Auto-scroll, color-coded borders
  - Mini path diagrams for ROUTE events

Step 5.7: Controls bar
  - Playback speed slider (0.01x - 10x)
  - Scenario selector dropdown
  - Upload button
  - Failure trigger button

Step 5.8: Page 2 (Details)
  - Contact timeline (Gantt chart)
  - Chunk location table
  - Satellite status table

Step 5.9: Polish
  - Space theme colors (from FRONTEND-FINAL.md Section 12)
  - JetBrains Mono font
  - Glow effects, animations
```

### Phase 6: Integration + Demo Prep (1-2 hours)

```
Step 6.1: End-to-end test all 6 scenarios
Step 6.2: Performance check (60 FPS, <300ms simulation)
Step 6.3: Demo script rehearsal
Step 6.4: Edge cases (empty file, huge file, all sats down)
```

---

## 12. Implementation Priority Matrix

| Priority | Component | Phase | Can Start After | Effort |
|---|---|---|---|---|
| P0 | Chunker + Hasher | 1 | Setup | 1h |
| P0 | Erasure coding | 1 | Setup | 1.5h |
| P0 | Merkle tree | 1 | Setup | 1h |
| P0 | Consistent hashing | 1 | Setup | 1h |
| P0 | SQLite + schema | 1 | Setup | 0.5h |
| P0 | Upload API endpoint | 1 | All P0 above | 1h |
| P0 | Download API endpoint | 1 | Upload | 0.5h |
| P1 | Orbital math | 2 | Phase 1 | 1h |
| P1 | ISL topology | 2 | Orbital math | 1h |
| P1 | Contact plan builder | 2 | ISL topology | 1h |
| P1 | CGR router | 3 | Contact plan | 1.5h |
| P1 | Relay manager | 3 | CGR router | 1.5h |
| P1 | DTN buffer | 3 | Relay manager | 1h |
| P2 | WebSocket streaming | 4 | Phase 3 | 1h |
| P2 | Scenario system | 4 | WebSocket | 1h |
| P2 | Failure simulation | 3 | ISL topology | 1h |
| P3 | Frontend 3D scene | 5 | Phase 1 (mock data) | 2h |
| P3 | Frontend log panel | 5 | Phase 1 (mock data) | 2h |
| P3 | Frontend integration | 5 | Phase 4 | 1h |
| P3 | Frontend polish | 6 | Phase 5 | 2h |

---

## 13. What Can Be Built in Parallel

```
After Phase 0 (setup), two people can split work:

Person A (Backend):                  Person B (Frontend):
  Phase 1: Core engine                 Step 5.1: React shell + layout
  Phase 2: Orbital + ISL               Step 5.2: EventPlayer (mock events)
  Phase 3: CGR + Relay                 Step 5.3: 3D scene (static sats)
  Phase 4: WebSocket + Scenarios       Step 5.4-5.6: Particles + ISL + Log

  ──── CONNECT (1-2 hours) ────

  Wire Socket.io + REST
  Test all 6 scenarios end-to-end
  Polish + demo prep
```

**Solo developer approach:** Build Phase 1 → minimal 3D scene (Step 5.3) → Phase 2-3 → full frontend. This ensures you always have something to demo.

---

## 14. Risk Mitigation & Fallbacks

| Risk | Mitigation | Fallback |
|---|---|---|
| `reed-solomon-erasure` won't build on Windows | Try `npm install --build-from-source`, check for prebuilt binaries | XOR parity (m=1), or simple replication (3 copies) |
| `better-sqlite3` native build fails | Install Windows build tools: `npm install -g windows-build-tools` | Use `sql.js` (pure WASM, no native deps) |
| CGR router too complex / buggy | Start with snapshot routing (simpler, from UPGRADE-RESEARCH.md 3.5) | Static Dijkstra on current topology snapshot, recompute every 60s |
| 3D performance issues | Wireframe Earth (no textures), InstancedMesh for sats | Fallback to 2D canvas (circles + lines) |
| File too large for simulation | Limit to 50MB, use smaller chunk size for large files | Simulate with first 10 chunks only, extrapolate stats |
| WebSocket connection drops | Socket.io auto-reconnect with exponential backoff | Polling REST endpoint as fallback (`GET /api/events?since=ts`) |
| Time pressure (hackathon) | Build Phase 1-3 = fully functional backend | Skip DTN, skip scenario system, use only golden_path |

---

## 15. Testing Strategy

### Unit Tests (vitest)

```
engine/chunker.test.ts     — Chunk sizes, edge cases (0 bytes, 1 byte, exact 256KB)
engine/erasure.test.ts     — Encode/decode, survive m erasures, fail at m+1
engine/merkle.test.ts      — Root hash deterministic, tamper detection
engine/hash-ring.test.ts   — Node distribution, plane diversity, remove/add
network/cgr-router.test.ts — Known routes, missed windows, no-path scenarios
network/contact-plan.test.ts — Same-plane contacts continuous, cross-plane windows
```

### Integration Tests

```
Upload → Download roundtrip: original file = reconstructed file
Upload → Kill 2 sats → Download via erasure coding: file recovered
Upload → Kill 2 sats → Download via relay: relay path used, file recovered
Upload → Kill 4 sats → Download: fails gracefully (not enough chunks)
Scenario load → events generated → events match expected timeline
```

### Quick Smoke Test

```bash
# Upload
curl -F "file=@test.jpg" http://localhost:3001/api/upload

# List files
curl http://localhost:3001/api/files

# Download
curl http://localhost:3001/api/download/<fileId> -o output.jpg

# Compare
diff test.jpg output.jpg  # should be identical
```

---

## 16. Performance Budget

| Metric | Target | Acceptable |
|---|---|---|
| Upload pipeline (1MB file) | < 200ms | < 500ms |
| Download pipeline (1MB, all direct) | < 100ms | < 300ms |
| Download pipeline (1MB, with relay) | < 300ms | < 500ms |
| Contact plan computation (6 sats, 5400s) | < 50ms | < 200ms |
| CGR route computation (single query) | < 5ms | < 20ms |
| ISL topology update | < 5ms | < 20ms |
| WebSocket event emission | < 1ms per event | < 5ms |
| SQLite query (any single query) | < 2ms | < 10ms |
| Total memory usage | < 100MB | < 200MB |

---

*Final backend plan for COSMEON FS-LITE, February 2026.*
*References: RESEARCH.md (core algorithms), UPGRADE-RESEARCH.md (ISL/CGR/DTN), FRONTEND-FINAL.md (event protocol).*
