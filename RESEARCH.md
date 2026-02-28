# COSMEON FS-LITE — Comprehensive Research Document
### Orbital File System Simulation | Hackathon Project

---

## 1. Executive Summary

**COSMEON FS-LITE** is a lightweight distributed file system that simulates an orbital satellite network. Files are split into chunks, distributed across simulated "satellite nodes," and reconstructed on request. The system demonstrates core distributed systems concepts — chunking, replication, erasure coding, consistent hashing, integrity verification, and fault tolerance — wrapped in an innovative space-themed visualization.

**Why this wins a hackathon:**
- It's not just a CRUD app — it teaches and demonstrates real distributed systems concepts
- The orbital/space theme provides a natural visual metaphor (satellites = nodes, orbits = network topology, eclipses = node failures)
- 3D visualization of chunk transfers across orbital nodes is visually stunning and technically impressive
- Simulating delay-tolerant networking (an actual NASA research area) adds academic depth

**Core idea in one sentence:** "What if your file system worked like a satellite constellation — your data orbits the Earth, survives satellite failures, and reconstructs itself from space."

---

## 2. Core Concepts Deep Dive

### 2.1 What is a Distributed File System?

Imagine you have a large photo (10 MB). Instead of storing it on one computer, you:
1. **Split** it into smaller pieces (chunks) — say 10 pieces of 1 MB each
2. **Distribute** those pieces across multiple computers (nodes)
3. **Track** which piece is where (metadata)
4. When someone wants the photo, you **collect** pieces from the nodes and **reassemble** them

**Why?** Because if one computer dies, you don't lose the whole file. The other computers still have their pieces. This is the fundamental idea behind Google's GFS, Hadoop HDFS, Amazon S3, and every cloud storage system.

### 2.2 File Chunking

**What:** Breaking a file into fixed-size or variable-size blocks.

**Fixed-size chunking:** Split every N bytes (e.g., every 256 KB). Simple, fast, but wastes space if file doesn't divide evenly.

**Content-defined chunking (CDC):** Use a rolling hash (like Rabin fingerprint) to find natural "cut points" in the data. This is what IPFS and modern dedup systems use. Advantage: if you change one byte in a file, only the affected chunk changes, not all subsequent chunks.

```
File: [AAAA|BBBB|CCCC|DDDD]  ← 4 chunks of equal size
       ↓     ↓     ↓     ↓
     Node1  Node2  Node3  Node4
```

**For COSMEON:** Fixed-size chunking is simpler and sufficient for a hackathon. Use 256 KB or 1 MB chunks.

### 2.3 Content-Addressable Storage (CAS)

**What:** Instead of naming files by path (`/photos/cat.jpg`), you name them by their content's hash.

```
File content → SHA-256 hash → "bafy2bzace..." (this IS the address)
```

**Why it's powerful:**
- **Deduplication:** Two identical files automatically share storage (same content = same hash)
- **Integrity:** If someone tampers with data, the hash won't match
- **Immutability:** Content at a given address never changes (the address IS the content)

**IPFS uses this everywhere.** Every chunk gets a CID (Content Identifier) which is essentially `hash(content) + metadata about the hash algorithm used`.

### 2.4 Merkle DAG (Directed Acyclic Graph)

**What:** A tree structure where every node contains the hash of its children. Named after Ralph Merkle.

```
         Root Hash: H(H1+H2)
           /            \
      H1=hash(A)    H2=hash(B)
         |              |
      Chunk A        Chunk B
```

**Why it matters:**
- **Integrity verification:** Change ANY chunk, and all hashes up to the root change. You only need to check the root hash to verify the entire file.
- **Efficient sync:** Two systems can compare root hashes. If they differ, drill down to find which specific chunks differ.
- **This is how Git works.** Every commit is a Merkle tree of your files.

**For COSMEON:** Store file metadata as a Merkle DAG. The root hash = file ID. Each leaf = chunk hash. This gives you integrity verification "for free."

### 2.5 Consistent Hashing

**The problem:** You have N satellite nodes. A naive approach: `chunk goes to node = hash(chunk) % N`. But if a satellite goes offline (N changes), EVERY chunk gets remapped! Chaos.

**The solution — Consistent Hashing:**
1. Imagine a circle (ring) numbered 0 to 2^32
2. Hash each node name to a position on the ring
3. Hash each chunk to a position on the ring
4. Each chunk is stored on the **next node clockwise** from its position

```
        Node A (pos 100)
       /                \
  (ring)                (ring)
       \                /
        Node C (pos 700)----Node B (pos 400)

Chunk with hash 250 → goes to Node B (next clockwise after 250)
Chunk with hash 500 → goes to Node C (next clockwise after 500)
```

**When a node dies:** Only the chunks assigned to THAT node need remapping (to the next node clockwise). Everything else stays put. Only ~1/N of chunks move.

**Virtual nodes:** Each physical node gets multiple positions on the ring for better balance.

**For COSMEON:** This maps perfectly to orbital mechanics — satellites have positions on an orbital ring!

### 2.6 CRUSH Algorithm (Ceph)

**What:** Controlled Replication Under Scalable Hashing. Used by Ceph, a production distributed storage system.

**How it differs from consistent hashing:** Instead of a simple ring, CRUSH uses a hierarchical "cluster map" that knows about physical topology (datacenters → racks → servers → disks). It uses a deterministic pseudo-random function so ANY node can compute where a chunk should go WITHOUT asking a central server.

**Key properties:**
- No central lookup table needed
- Handles topology awareness (don't put both replicas in the same rack)
- Deterministic — all nodes agree on placement without communication

**For COSMEON:** We can create a simplified CRUSH-like algorithm where the hierarchy is: `Constellation → Orbital Plane → Satellite`. This ensures replicas are placed on different orbital planes for maximum fault tolerance.

### 2.7 Erasure Coding (Reed-Solomon)

**The problem with replication:** To survive 2 node failures with replication, you need 3 copies of every chunk. That's 3x storage overhead (200% overhead).

**Erasure coding is smarter:**
- Take k data chunks and produce n total chunks (n > k), where ANY k of the n chunks can reconstruct the original data
- Example: k=4, n=6 (4 data chunks + 2 parity chunks). You can lose ANY 2 chunks and still recover everything.
- Storage overhead: only 50% (n/k = 1.5x) instead of 200% for 3-way replication

**How Reed-Solomon works (simplified):**
1. Treat your k data chunks as points on a polynomial of degree k-1
2. The polynomial is unique — only one polynomial of degree k-1 passes through k points
3. Generate extra points (parity) by evaluating the polynomial at additional positions
4. To recover: any k points (from data or parity) can reconstruct the polynomial via interpolation
5. Evaluate at original positions to get original data

```
Data chunks:    [D1] [D2] [D3] [D4]     ← original data
                  ↓ Reed-Solomon encode
All chunks:     [D1] [D2] [D3] [D4] [P1] [P2]  ← 4 data + 2 parity
                  
If D2 and P1 are lost:
Remaining:      [D1] [__] [D3] [D4] [__] [P2]
                  ↓ Any 4 of 6 suffice → reconstruct D2 and P1
```

**Real-world usage:** Amazon S3 uses erasure coding. Ceph supports it. MinIO uses it. It's the industry standard for cost-efficient fault tolerance.

**For COSMEON:** This is a MAJOR differentiator. Most hackathon projects use simple replication. Implementing erasure coding shows deep understanding. Use a library like `reed-solomon-erasure` (Rust/JS bindings available).

### 2.8 Fountain Codes (Rateless Erasure Codes)

**What:** Unlike Reed-Solomon where you decide upfront how many parity chunks to create, fountain codes can generate a potentially INFINITE stream of encoded chunks from the original data. The receiver can reconstruct the original from ANY subset of chunks equal in size to the original.

**Why this is perfect for satellites:** In satellite communication, you don't know how many packets will be lost. Fountain codes let you just keep transmitting encoded symbols until the receiver says "I have enough."

**Types:**
- **LT codes** — first practical fountain code (2002)
- **Raptor codes** — improved LT codes, linear encoding/decoding time, used in 3GPP mobile broadcast standards
- **RaptorQ** — state of the art, can recover from any k symbols with near-certainty

**For COSMEON:** Fountain codes are thematically PERFECT — "data flows like a fountain from satellite to ground station." This is a stretch goal but would be incredibly impressive.

### 2.9 Delay-Tolerant Networking (DTN)

**What:** A networking architecture designed for environments where continuous connectivity doesn't exist — exactly like satellite networks.

**Background:** Developed initially by NASA/DARPA for the Interplanetary Internet (IPN). Vint Cerf (co-inventor of TCP/IP) helped design it. Now formalized as the Bundle Protocol (RFC 9171, published 2022).

**How it works:**
- **Store-and-forward:** Instead of requiring an end-to-end path (like TCP), nodes store data and forward it when a connection becomes available
- **Bundle Protocol:** Data is grouped into "bundles" that contain enough metadata to be independently useful
- **Custody transfer:** A node can take "custody" of a bundle, accepting responsibility for delivery

**Why it matters for COSMEON:** Satellites in low Earth orbit (LEO) have intermittent connectivity:
- A satellite is visible from a ground station for only ~10 minutes per pass
- Satellites can communicate with each other only when in line-of-sight (inter-satellite links)
- This creates a "store-and-forward" network — exactly what DTN was designed for

**For COSMEON:** Simulate DTN behavior:
- Nodes (satellites) have "visibility windows" where they can communicate
- Chunks are stored locally and forwarded when a link becomes available
- This creates realistic transfer delays and makes the visualization much more interesting

### 2.10 CRDTs (Conflict-free Replicated Data Types)

**What:** Data structures that can be replicated across nodes and updated independently, with conflicts automatically resolving — no central coordinator needed.

**Types:**
- **G-Counter:** Grow-only counter (each node has its own counter, total = sum of all)
- **PN-Counter:** Increment/decrement counter
- **G-Set:** Grow-only set (add items, never remove)
- **OR-Set:** Observed-Remove set (can add AND remove)
- **LWW-Register:** Last-Writer-Wins register (timestamp-based conflict resolution)

**For COSMEON:** Use CRDTs for the metadata layer:
- Chunk location map as an OR-Set CRDT
- Node health status as a LWW-Register
- This means metadata stays consistent even when satellites can't communicate

---

## 3. State of the Art — What Exists Today

### 3.1 IPFS (InterPlanetary File System)

- **What:** Peer-to-peer distributed file system using content-addressing and Merkle DAGs
- **Architecture:** Content is addressed by CID (Content Identifier). Uses Kademlia DHT for peer discovery, Bitswap protocol for data exchange, libp2p for networking
- **Chunking:** Default 256 KB chunks, content-addressed via SHA-256
- **Data structure:** UnixFS — represents files/directories as Merkle DAGs
- **Routing:** Kademlia DHT (each node stores info about nearby nodes in hash space), Bitswap (direct peer-to-peer block exchange)
- **Relevance to COSMEON:** The naming ("InterPlanetary") is literally our theme. We can borrow CID concept and Merkle DAG structure.

### 3.2 Ceph

- **What:** Production-grade distributed storage providing object, block, and file storage
- **Architecture:** Uses CRUSH algorithm for data placement, OSDs (Object Storage Daemons) for storage, MON (Monitor) for cluster state
- **Key innovation:** CRUSH is deterministic — any node can compute where data should be stored without asking a central authority
- **Erasure coding:** Supports Reed-Solomon erasure coding as alternative to replication
- **Relevance to COSMEON:** CRUSH's hierarchical placement policy is perfect for orbital plane → satellite mapping

### 3.3 MinIO

- **What:** High-performance S3-compatible object storage
- **Key features:** Erasure coding built-in, simple deployment, S3 API compatible
- **Architecture:** Distributes data across drives/nodes with erasure coding, can tolerate up to half the drives failing
- **Relevance to COSMEON:** Its simplicity is a good reference for our API design

### 3.4 SeaweedFS

- **What:** Fast distributed storage system for blobs, objects, and files
- **Architecture:** Master server (metadata) + Volume servers (data). Inspired by Facebook's Haystack paper
- **Key features:** Very fast for small-to-medium files, automatic replication, erasure coding support
- **Relevance to COSMEON:** The master/volume architecture is simple and hackathon-friendly

### 3.5 JuiceFS

- **What:** POSIX-compatible distributed file system that uses object storage (S3, MinIO) as backend and Redis/MySQL for metadata
- **Architecture:** Separates metadata (Redis/TiKV) from data (any object store). Client-side chunking (64 MB default chunks, split into 4 MB blocks)
- **Relevance to COSMEON:** The separation of metadata and data storage is a clean pattern to follow

### 3.6 Comparison Table

| Feature | IPFS | Ceph | MinIO | SeaweedFS | JuiceFS |
|---------|------|------|-------|-----------|---------|
| Architecture | P2P decentralized | Distributed cluster | Distributed cluster | Master-Volume | Client + backends |
| Data Placement | Kademlia DHT | CRUSH algorithm | Erasure coding sets | Master assigns | Client computes |
| Fault Tolerance | Replication | Replication or EC | Erasure coding | Replication or EC | Backend-dependent |
| Metadata | DHT (distributed) | MON cluster | Distributed | Master server | Redis/MySQL |
| Complexity | High | Very High | Medium | Low-Medium | Medium |
| Best For | Decentralized web | Enterprise storage | S3-compatible | Fast blob storage | POSIX filesystem |

---

## 4. Innovation Opportunities — What's Unique We Can Do

### 4.1 Orbital Mechanics as Network Topology

Instead of static nodes, our "satellites" follow actual orbital paths:
- **LEO satellites** orbit at ~7.8 km/s, completing an orbit in ~90 minutes
- **Visibility windows:** A satellite is reachable from a ground station only when overhead (~10 min/pass)
- **Inter-satellite links:** Satellites in the same orbital plane can communicate; cross-plane communication depends on geometry

**Implementation:** Use simplified Keplerian orbital mechanics:
```
position(t) = {
  x: radius * cos(ω*t + phase),
  y: radius * sin(ω*t + phase) * cos(inclination),
  z: radius * sin(ω*t + phase) * sin(inclination)
}
```

This makes node availability TIME-DEPENDENT, which is uniquely interesting.

### 4.2 Predictive Chunk Routing

Because orbital paths are deterministic (unlike random node failures in regular distributed systems), we can PREDICT when nodes will be available:
- Route chunks through satellites that will be in range of the destination
- Pre-stage data on satellites approaching a ground station
- This is genuinely novel and mirrors real satellite data relay planning

### 4.3 Erasure Coding Across Orbital Planes

Distribute erasure-coded chunks across DIFFERENT orbital planes:
- If one orbital plane has an issue (solar event, debris), chunks on other planes survive
- This maps to Ceph's CRUSH rule of "don't put replicas in the same failure domain"

### 4.4 DTN-Inspired Store-and-Forward

Implement actual store-and-forward behavior:
- Upload a file → chunks are distributed to currently-visible satellites
- Satellites forward chunks to other satellites during their brief contact windows
- Eventually all chunks reach their assigned nodes
- Show the propagation wave in real-time visualization

### 4.5 Space Weather Events

Simulate space weather (solar flares, debris) that knock out satellites:
- Sudden node failures
- Demonstrate erasure coding recovering data
- Show auto-rebalancing moving chunks to surviving nodes

---

## 5. Recommended Architecture

### 5.1 System Overview

```
┌─────────────────────────────────────────────────────────┐
│                    COSMEON FS-LITE                       │
│                                                         │
│  ┌──────────┐   ┌──────────────┐   ┌────────────────┐  │
│  │  Web UI   │   │   API Server  │   │  Orbital Sim   │  │
│  │ (React +  │◄─►│  (Node.js +   │◄─►│  Engine        │  │
│  │  R3F 3D)  │   │   Express)    │   │  (time-based   │  │
│  └──────────┘   └──────┬───────┘   │   positions)    │  │
│       ▲                 │           └────────────────┘  │
│       │ WebSocket       │                               │
│       │ (real-time      │                               │
│       │  updates)       ▼                               │
│                  ┌──────────────┐                        │
│                  │ Chunk Engine  │                        │
│                  │ • Split       │                        │
│                  │ • Hash (SHA256)                        │
│                  │ • Erasure Code │                       │
│                  │ • Distribute   │                       │
│                  └──────┬───────┘                        │
│                         │                               │
│         ┌───────┬───────┼───────┬───────┐               │
│         ▼       ▼       ▼       ▼       ▼               │
│      ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐          │
│      │Sat-1│ │Sat-2│ │Sat-3│ │Sat-4│ │Sat-5│          │
│      │Node │ │Node │ │Node │ │Node │ │Node │          │
│      └─────┘ └─────┘ └─────┘ └─────┘ └─────┘          │
│      (folders on disk, each representing a satellite)   │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │              Metadata Store (SQLite)              │   │
│  │  • File registry (name, size, root hash)          │   │
│  │  • Chunk map (chunk_id → node_id, offset, hash)   │  │
│  │  • Node registry (id, orbital params, status)     │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### 5.2 Data Flow — Upload

```
User uploads file
       │
       ▼
1. Compute file hash (SHA-256) → file_id
       │
       ▼
2. Split into fixed-size chunks (256 KB)
       │
       ▼
3. Compute hash of each chunk → chunk_id
       │
       ▼
4. Build Merkle tree: leaf=chunk hashes, root=file verification hash
       │
       ▼
5. Apply erasure coding (k data + m parity chunks)
       │
       ▼
6. Use consistent hashing to assign chunks to satellite nodes
   (consider orbital plane diversity for fault tolerance)
       │
       ▼
7. Write chunks to node storage directories
       │
       ▼
8. Store metadata: {file_id, chunk_map, merkle_root, erasure_params}
       │
       ▼
9. Broadcast update via WebSocket → UI shows chunk placement animation
```

### 5.3 Data Flow — Download

```
User requests file by file_id
       │
       ▼
1. Look up metadata: get chunk_map, merkle_root, erasure_params
       │
       ▼
2. Identify which nodes hold chunks + check node availability
       │
       ▼
3. Collect chunks from available nodes
   (if some nodes are "out of orbit range", use erasure coding to reconstruct)
       │
       ▼
4. Verify each chunk hash against Merkle tree
       │
       ▼
5. If using erasure coding: decode k chunks → original data
       │
       ▼
6. Reassemble file from ordered chunks
       │
       ▼
7. Verify final file hash against stored file_id
       │
       ▼
8. Return file to user
```

### 5.4 Node Simulation

```
Satellite Node Structure:
  /storage/
    /nodes/
      /sat-alpha/        ← Orbital plane 1
        /chunks/
          abc123.chunk
          def456.chunk
      /sat-beta/         ← Orbital plane 1
        /chunks/
          ghi789.chunk
      /sat-gamma/        ← Orbital plane 2
        /chunks/
          abc123.chunk   ← replica on different plane
      /sat-delta/        ← Orbital plane 2
        /chunks/
          ...
```

Each "satellite" is a folder. The orbital simulation engine tracks each node's position, visibility, and health. A node being "down" means its folder is treated as inaccessible.

---

## 6. Tech Stack Recommendation

### 6.1 Backend: **Node.js + TypeScript**

**Why Node.js over Python/Go/Rust:**
- ✅ Single language (TypeScript) for frontend AND backend — fastest development in hackathon
- ✅ Excellent WebSocket support (Socket.io) for real-time updates
- ✅ npm has packages for SHA-256, Reed-Solomon, etc.
- ✅ Claude Code works exceptionally well with TypeScript
- ✅ Async I/O is perfect for simulating concurrent satellite operations
- ❌ Not the fastest for raw computation, but for a simulation this doesn't matter

**Key packages:**
- `express` — HTTP API server
- `socket.io` — WebSocket real-time communication
- `better-sqlite3` — Embedded SQLite for metadata (zero-config, fast)
- `reed-solomon-erasure` or `erasure-coding` — Erasure coding library
- `crypto` (built-in) — SHA-256 hashing
- `multer` — File upload handling
- `uuid` — Chunk/file ID generation

### 6.2 Frontend: **React + Vite + React Three Fiber**

**Why React Three Fiber for 3D:**
- ✅ React-based — use familiar React patterns for 3D scenes
- ✅ Three.js under the hood — industry standard 3D library
- ✅ Can render Earth, orbital paths, satellite models, chunk transfer animations
- ✅ `@react-three/drei` has pre-built helpers (OrbitControls, Stars, Text, etc.)
- ✅ Vite for blazing-fast dev server and builds

**Key packages:**
- `react` + `react-dom` — UI framework
- `@react-three/fiber` — React renderer for Three.js
- `@react-three/drei` — Helpers (Stars, Sphere, Line, Text, OrbitControls)
- `socket.io-client` — Real-time updates from backend
- `tailwindcss` — Utility-first CSS for dashboard panels
- `framer-motion` — Smooth animations for 2D UI elements
- `recharts` or `chart.js` — Charts for node health, storage usage

### 6.3 Database: **SQLite (via better-sqlite3)**

- Zero configuration — just a file
- Fast enough for hackathon scale
- SQL for familiar querying
- Tables: `files`, `chunks`, `nodes`, `chunk_locations`

### 6.4 Full Stack Diagram

```
┌─ Frontend (React + Vite) ──────────────────────┐
│                                                  │
│  ┌─ 3D Scene (React Three Fiber) ──────────┐    │
│  │  🌍 Earth model                          │    │
│  │  🛰️ Satellite nodes (animated orbits)   │    │
│  │  ── Orbital path lines                   │    │
│  │  ✨ Chunk transfer particle effects      │    │
│  │  📊 Node status overlays                 │    │
│  └──────────────────────────────────────────┘    │
│                                                  │
│  ┌─ Dashboard Panels (React + Tailwind) ───┐    │
│  │  📁 File upload/download                 │    │
│  │  📋 File list with Merkle root hashes    │    │
│  │  🗺️ Chunk distribution map              │    │
│  │  💔 Node failure controls                │    │
│  │  📈 Storage/health metrics               │    │
│  └──────────────────────────────────────────┘    │
│                                                  │
│  Socket.io client ◄──── WebSocket ────►          │
└──────────────────────────────────────────────────┘
                          │
                          ▼
┌─ Backend (Node.js + Express + TypeScript) ──────┐
│                                                  │
│  REST API: /upload, /download, /files, /nodes    │
│  WebSocket: real-time node status, chunk events  │
│  Chunk Engine: split, hash, erasure-code         │
│  Orbital Sim: compute positions, visibility      │
│  SQLite: metadata store                          │
│                                                  │
│  /storage/nodes/sat-*/chunks/*.chunk             │
└──────────────────────────────────────────────────┘
```

---

## 7. Visual/UI Strategy

### 7.1 3D Orbital View (Hero Feature)

The centerpiece is a 3D interactive scene:

- **Earth:** A textured sphere at center (use NASA Blue Marble texture — free)
- **Orbital rings:** Visible orbital planes as translucent rings
- **Satellites:** Small 3D models (or glowing dots) moving along orbits in real-time
- **Chunk transfers:** Particle trails showing data moving from ground station to satellite, or between satellites
- **Color coding:**
  - 🟢 Green = healthy node
  - 🟡 Yellow = degraded / high latency
  - 🔴 Red = offline / failed
  - 🔵 Blue = receiving chunks
  - 🟣 Purple = transmitting chunks

### 7.2 Dashboard Layout

```
┌─────────────────────────────────────────────────────────┐
│  COSMEON FS-LITE          [☀️ Solar Activity: Normal]    │
├──────────────────────┬──────────────────────────────────┤
│                      │  Node Status Panel               │
│                      │  ┌──────────────────────────┐    │
│   3D Orbital View    │  │ SAT-ALPHA  🟢  3 chunks  │    │
│   (React Three       │  │ SAT-BETA   🟢  5 chunks  │    │
│    Fiber scene)      │  │ SAT-GAMMA  🔴  OFFLINE   │    │
│                      │  │ SAT-DELTA  🟢  2 chunks  │    │
│   [rotate/zoom]      │  │ SAT-EPSILON 🟡  4 chunks │    │
│                      │  └──────────────────────────┘    │
│                      ├──────────────────────────────────┤
│                      │  Actions                         │
│                      │  [📤 Upload File]                │
│                      │  [📥 Download File]              │
│                      │  [💥 Simulate Failure]           │
│                      │  [🔄 Trigger Rebalance]          │
├──────────────────────┼──────────────────────────────────┤
│  File Registry       │  Chunk Distribution              │
│  ┌────────────────┐  │  ┌────────────────────────────┐  │
│  │ cat.jpg 2.1MB  │  │  │ ██████░░ SAT-A (75%)      │  │
│  │ root: 0xab3f.. │  │  │ ████░░░░ SAT-B (50%)      │  │
│  │ chunks: 9/9 ✅ │  │  │ ░░░░░░░░ SAT-C (OFFLINE)  │  │
│  │ EC: 6+3 RS     │  │  │ ██░░░░░░ SAT-D (25%)      │  │
│  └────────────────┘  │  └────────────────────────────┘  │
└──────────────────────┴──────────────────────────────────┘
```

### 7.3 Space Theme Design System

- **Background:** Deep space black (#0a0a1a) with subtle star field
- **Primary color:** Electric cyan (#00f0ff) — satellite paths, active elements
- **Secondary:** Violet (#8b5cf6) — data transfers, highlights
- **Accent:** Solar gold (#fbbf24) — warnings, solar events
- **Error:** Mars red (#ef4444) — failures, offline nodes
- **Font:** Mono/tech font (JetBrains Mono or Space Mono from Google Fonts)
- **Effects:** Subtle glow effects on active elements, scan-line overlay for retro-space feel

### 7.4 Animations to Implement

1. **Chunk upload:** Particles flow from "ground station" up to target satellites
2. **Chunk transfer:** Glowing particle trail between satellites
3. **Node failure:** Satellite turns red, briefly pulses, then dims
4. **Recovery:** Erasure-coded reconstruction shown as chunks converging from surviving nodes
5. **Orbit motion:** Continuous subtle rotation of satellites along their paths

---

## 8. Implementation Roadmap

### Phase 1: Core Engine (Day 1, Hours 1-4)

**Goal:** Files go in, chunks come out, metadata is tracked.

1. Project setup: `npm create vite@latest` + Express backend
2. File upload endpoint (`/api/upload`)
3. Chunking engine: split file into 256 KB chunks
4. SHA-256 hashing for each chunk + Merkle tree construction
5. SQLite schema: `files`, `chunks`, `nodes`, `chunk_locations`
6. Node simulation: 6 satellite folders on disk
7. Consistent hashing ring: distribute chunks across nodes
8. File download endpoint (`/api/download/:fileId`) — collect + reassemble
9. Basic integrity verification (hash check on download)

**Deliverable:** CLI-testable upload/download with chunk distribution.

### Phase 2: Fault Tolerance (Day 1, Hours 5-8)

**Goal:** System survives node failures.

1. Erasure coding: integrate Reed-Solomon library (k=4, m=2 default)
2. Node failure simulation: mark node as offline via API
3. Download with missing nodes: use erasure coding to reconstruct
4. Node health monitoring: heartbeat system
5. Basic rebalancing: when node comes back, redistribute

**Deliverable:** Demo where you kill 2 nodes and still download the file.

### Phase 3: 3D Visualization (Day 2, Hours 1-6)

**Goal:** Stunning visual demo.

1. React Three Fiber scene: Earth + orbital rings
2. Satellite models on animated orbits
3. WebSocket connection for real-time events
4. Chunk transfer animations (particle trails)
5. Node status indicators (color-coded)
6. Dashboard panels: file list, node status, storage metrics
7. Upload/download controls in UI
8. Node failure button with visual effect

**Deliverable:** Full working demo with 3D visualization.

### Phase 4: Polish & Innovation (Day 2, Hours 7-10)

**Goal:** Hackathon-winning features.

1. DTN simulation: visibility windows, store-and-forward
2. Space weather events (random failures)
3. Orbital position-aware routing
4. Performance metrics and logs panel
5. Presentation polish: COSMEON branding, loading animations
6. Demo script preparation

**Deliverable:** Production-quality demo ready for judging.

---

## 9. What Makes This a Winner

### 9.1 Technical Depth

| What Judges See | What It Demonstrates |
|---|---|
| File chunking | Understanding of distributed storage fundamentals |
| Erasure coding | Advanced error correction theory (Reed-Solomon) |
| Consistent hashing | Distributed systems placement algorithms |
| Merkle trees | Cryptographic integrity verification |
| DTN simulation | Knowledge of NASA research / network architecture |
| Auto-rebalancing | Self-healing system design |

### 9.2 Visual Impact

Most hackathon projects are either:
- Technically deep but ugly (CLI-only, boring dashboards)
- Beautiful but shallow (pretty UI with CRUD backend)

**COSMEON is both.** A stunning 3D visualization backed by real distributed systems algorithms. The 3D orbital view is an instant crowd-gatherer.

### 9.3 Story & Theme

"Your data orbits Earth" is a compelling narrative:
- Easy to explain to non-technical judges
- Natural metaphors (satellite failure = node failure, orbit = hash ring)
- Ties into real-world space tech trends (Starlink, satellite internet)

### 9.4 Demo Script (2-Minute Pitch)

1. **Open:** "What if your file system worked like a satellite constellation?"
2. **Show:** 3D view with 6 satellites orbiting Earth
3. **Upload:** Drop a file → watch chunks fly to satellites with particle effects
4. **Explain:** "Each chunk is erasure-coded — we only need 4 of 6 pieces to reconstruct"
5. **Break it:** Click "Solar Flare" → 2 satellites go red and offline
6. **Download:** Request the file → system reconstructs from remaining 4 satellites
7. **Verify:** Show Merkle tree verification — every chunk's integrity confirmed
8. **Recover:** Bring satellites back → auto-rebalancing redistributes chunks
9. **Close:** "COSMEON FS-LITE — because your data deserves to be in orbit"

### 9.5 Differentiators from Other Projects

| Typical Hackathon Project | COSMEON FS-LITE |
|---|---|
| Static nodes | Orbiting nodes with time-based availability |
| Simple replication | Reed-Solomon erasure coding |
| Basic hash check | Full Merkle tree verification |
| 2D dashboard | Interactive 3D orbital visualization |
| Random assignment | Consistent hashing with orbital-plane awareness |
| Instant transfer | DTN-inspired store-and-forward with visibility windows |

---

## 10. References & Papers

### Academic Papers

1. **Karger, D. et al.** (1997). "Consistent Hashing and Random Trees." *ACM STOC*. — The foundational paper on consistent hashing.

2. **Weil, S. et al.** (2006). "CRUSH: Controlled, Scalable, Decentralized Placement of Replicated Data." *SC '06*. — The CRUSH algorithm used in Ceph.

3. **Reed, I.S. & Solomon, G.** (1960). "Polynomial Codes Over Certain Finite Fields." *Journal of SIAM*. — Original Reed-Solomon paper.

4. **Benet, J.** (2014). "IPFS - Content Addressed, Versioned, P2P File System." *arXiv:1407.3561*. — The IPFS whitepaper.

5. **Fall, K.** (2003). "A Delay-Tolerant Network Architecture for Challenged Internets." *ACM SIGCOMM*. — The foundational DTN paper.

6. **Luby, M.** (2002). "LT Codes." *IEEE FOCS*. — First practical fountain code.

7. **Shokrollahi, A.** (2006). "Raptor Codes." *IEEE Transactions on Information Theory*. — Efficient fountain codes.

8. **Shapiro, M. et al.** (2011). "Conflict-free Replicated Data Types." *SSS 2011*. — The CRDT paper.

9. **DeCandia, G. et al.** (2007). "Dynamo: Amazon's Highly Available Key-value Store." *ACM SOSP*. — Uses consistent hashing, virtual nodes.

10. **Ghemawat, S. et al.** (2003). "The Google File System." *ACM SOSP*. — Foundational distributed FS paper.

### RFCs & Standards

- **RFC 9171** (2022) — Bundle Protocol Version 7 (BPv7) for DTN
- **RFC 9172** (2022) — Bundle Protocol Security (BPSec)
- **RFC 5050** (2007) — Bundle Protocol Specification (original)
- **RFC 4838** (2007) — Delay-Tolerant Networking Architecture
- **RFC 5053** — Raptor Forward Error Correction Scheme
- **RFC 6330** — RaptorQ Forward Error Correction Scheme

### Open-Source References

- **IPFS:** https://github.com/ipfs — Reference implementation
- **Ceph:** https://github.com/ceph/ceph — Production distributed storage
- **MinIO:** https://github.com/minio/minio — S3-compatible object storage
- **SeaweedFS:** https://github.com/seaweedfs/seaweedfs — Fast distributed storage
- **JuiceFS:** https://github.com/juicedata/juicefs — POSIX-compatible distributed FS
- **reed-solomon-erasure:** https://github.com/nicktindall/cyclic-redundancy-check — RS implementation

### Visualization Resources

- **React Three Fiber:** https://docs.pmnd.rs/react-three-fiber — React renderer for Three.js
- **drei:** https://github.com/pmndrs/drei — Useful helpers for R3F
- **NASA Blue Marble textures:** https://visibleearth.nasa.gov/collection/1484/blue-marble — Free Earth textures
- **Three.js examples:** https://threejs.org/examples/ — Inspiration for 3D effects
- **satellite.js:** https://github.com/shashwatak/satellite-js — SGP4/SDP4 satellite propagation in JS

### Space/DTN Resources

- **NASA DTN:** https://www.nasa.gov/directorates/heo/scan/engineering/technology/disruption_tolerant_networking
- **ION (Interplanetary Overlay Network):** https://sourceforge.net/projects/ion-dtn/ — NASA's DTN implementation
- **CCSDS:** https://public.ccsds.org — Space communication standards

---

## Appendix A: SQLite Schema

```sql
CREATE TABLE nodes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    orbital_plane INTEGER,
    orbital_phase REAL,       -- radians, initial position
    orbital_radius REAL,      -- km from Earth center
    orbital_period REAL,      -- seconds per orbit
    status TEXT DEFAULT 'online',  -- online, offline, degraded
    storage_capacity INTEGER, -- bytes
    storage_used INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE files (
    id TEXT PRIMARY KEY,       -- SHA-256 of original file
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    chunk_size INTEGER NOT NULL,
    chunk_count INTEGER NOT NULL,
    merkle_root TEXT NOT NULL,
    erasure_k INTEGER,         -- data chunks
    erasure_m INTEGER,         -- parity chunks
    status TEXT DEFAULT 'complete',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE chunks (
    id TEXT PRIMARY KEY,       -- SHA-256 of chunk content
    file_id TEXT NOT NULL REFERENCES files(id),
    chunk_index INTEGER NOT NULL,
    size INTEGER NOT NULL,
    is_parity BOOLEAN DEFAULT FALSE,
    UNIQUE(file_id, chunk_index)
);

CREATE TABLE chunk_locations (
    chunk_id TEXT NOT NULL REFERENCES chunks(id),
    node_id TEXT NOT NULL REFERENCES nodes(id),
    stored_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    verified_at DATETIME,
    PRIMARY KEY (chunk_id, node_id)
);
```

## Appendix B: Key Algorithm Pseudocode

### Consistent Hashing Ring

```typescript
class ConsistentHashRing {
    private ring: Map<number, string> = new Map(); // position → nodeId
    private sortedPositions: number[] = [];
    private virtualNodes = 150; // per physical node

    addNode(nodeId: string) {
        for (let i = 0; i < this.virtualNodes; i++) {
            const position = hash(`${nodeId}:${i}`) % RING_SIZE;
            this.ring.set(position, nodeId);
            this.sortedPositions.push(position);
        }
        this.sortedPositions.sort((a, b) => a - b);
    }

    getNode(key: string): string {
        const position = hash(key) % RING_SIZE;
        // Find first node position >= key position (clockwise)
        for (const pos of this.sortedPositions) {
            if (pos >= position) return this.ring.get(pos)!;
        }
        return this.ring.get(this.sortedPositions[0])!; // wrap around
    }

    getNodes(key: string, count: number): string[] {
        // Return `count` distinct nodes for replication/EC
        const nodes: Set<string> = new Set();
        const position = hash(key) % RING_SIZE;
        let idx = this.sortedPositions.findIndex(p => p >= position);
        while (nodes.size < count) {
            const nodeId = this.ring.get(this.sortedPositions[idx % this.sortedPositions.length])!;
            nodes.add(nodeId);
            idx++;
        }
        return [...nodes];
    }
}
```

### Merkle Tree Construction

```typescript
function buildMerkleTree(chunks: Buffer[]): MerkleNode {
    // Leaf nodes = hash of each chunk
    let level: string[] = chunks.map(c => sha256(c));
    
    while (level.length > 1) {
        const nextLevel: string[] = [];
        for (let i = 0; i < level.length; i += 2) {
            if (i + 1 < level.length) {
                nextLevel.push(sha256(level[i] + level[i + 1]));
            } else {
                nextLevel.push(level[i]); // odd node promoted
            }
        }
        level = nextLevel;
    }
    
    return level[0]; // root hash
}
```

---

*Research compiled for COSMEON FS-LITE hackathon project, February 2026.*
*All technologies referenced are free and open-source.*
