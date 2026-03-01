# COSMEON FS-LITE

**An Orbital File System — Watch Algorithms Work in Space**

COSMEON FS-LITE is a full-stack simulation of a satellite constellation file system. Files are split, erasure-coded, and distributed across 6 LEO satellites orbiting Earth. The frontend visualizes every algorithm step in real-time: chunking, hashing, Reed-Solomon encoding, consistent hashing placement, Contact Graph Routing, ISL relay, Merkle verification, and delay-tolerant networking.

![Mission Control](cosmeon-solar-flare.png)

---

## Quick Start

### Prerequisites

- **Node.js** >= 20.19 or >= 22.12 (tested with v22.22.0)
- **npm** >= 9

### 1. Install Dependencies

```bash
# Server
cd server
npm install

# Client
cd ../client
npm install
```

### 2. Start the Backend

```bash
cd server
npm run dev
```

The server starts on **http://localhost:4000** with REST API + WebSocket.

> **Port already in use?** If you get `EADDRINUSE` on port 4000, kill the stale process first:
>
> **Git Bash / MINGW64:**
> ```bash
> /c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -Command "Get-NetTCPConnection -LocalPort 4000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force }"
> ```
>
> **PowerShell:**
> ```powershell
> Get-NetTCPConnection -LocalPort 4000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
> ```
>
> **CMD:**
> ```cmd
> for /f "tokens=5" %a in ('netstat -ano ^| findstr :4000 ^| findstr LISTENING') do taskkill /F /PID %a
> ```

### 3. Start the Frontend

```bash
cd client
npm run dev
```

The client starts on **http://localhost:5173** and proxies API requests to the server.

### 4. Open the App

Navigate to **http://localhost:5173** in your browser.

1. Click a **scenario** in the bottom bar (start with "Golden Path")
2. Watch the algorithm log populate with color-coded events
3. Observe satellites in the 3D globe — they turn red on failure scenarios
4. Drag to rotate the globe, scroll to zoom
5. Use **ORBIT** slider to scrub satellite positions
6. Use **PLAYBACK** speed buttons to control event replay speed
7. Try "Solar Flare" or "Cascade" to see failure + recovery

---

## Architecture

```
COSMEON-FS-LITE/
├── server/          Express + Socket.io + SQLite backend
│   └── src/
│       ├── engine/      Chunking, hashing, erasure coding, Merkle trees
│       ├── orbital/     6-satellite constellation, orbital mechanics
│       ├── network/     ISL topology, CGR routing, relay, DTN buffer
│       ├── simulation/  Scenario runner + event pipeline
│       ├── db/          SQLite schema + queries
│       ├── api/         REST endpoints
│       └── ws/          WebSocket event streaming
├── client/          React + Three.js + Tailwind frontend
│   └── src/
│       ├── components/network/   3D globe, satellites, ISL links
│       ├── components/log/       Color-coded algorithm log
│       ├── pages/                Mission Control + Details
│       ├── engine/               EventPlayer (variable-speed replay)
│       ├── store/                Zustand global state
│       └── hooks/                Orbital time, event stream
└── shared/          TypeScript types shared between server & client
    └── types.ts     11 event types, satellite config, network types
```

## Core Algorithms

| Algorithm | What It Does | File |
|-----------|-------------|------|
| **Chunker** | Splits files into 256KB chunks | `server/src/engine/chunker.ts` |
| **SHA-256 Hasher** | Hashes each chunk for integrity | `server/src/engine/hasher.ts` |
| **Reed-Solomon** | Erasure coding (k=4, m=2) — survive 2 satellite losses | `server/src/engine/erasure.ts` |
| **Galois Field** | GF(2^8) arithmetic for Reed-Solomon | `server/src/engine/galois.ts` |
| **Consistent Hashing** | Distribute chunks across satellite ring | `server/src/engine/hash-ring.ts` |
| **Merkle Tree** | Verify data integrity with hash tree | `server/src/engine/merkle.ts` |
| **Orbital Mechanics** | 3D satellite positions over time | `server/src/orbital/orbit-math.ts` |
| **ISL Topology** | Dynamic inter-satellite link graph | `server/src/network/isl-topology.ts` |
| **Contact Graph Routing** | Time-dependent Dijkstra for space routing | `server/src/network/cgr-router.ts` |
| **Relay Manager** | Direct / relay / DTN path classification | `server/src/network/relay-manager.ts` |
| **DTN Buffer** | Store-and-forward with TTL + eviction | `server/src/network/dtn-buffer.ts` |

## Scenarios

| Scenario | Description |
|----------|------------|
| **Golden Path** | All satellites online — perfect upload + download |
| **Partial Eclipse** | 2 satellites lose power in Earth's shadow |
| **Solar Flare** | Radiation event knocks out 2 satellites — erasure coding saves the day |
| **Cascade Failure** | Hardware failure cascades across orbital planes |
| **Orbital Shift** | Satellite orbital correction changes ISL topology |
| **Data Mule** | Most satellites out of range — data must physically orbit to you |

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/upload` | Upload a file (multipart) |
| GET | `/api/download/:fileId` | Download reconstructed file |
| GET | `/api/files` | List all files |
| GET | `/api/files/:fileId` | File details + chunk locations |
| GET | `/api/nodes` | List all satellites |
| GET | `/api/scenarios` | List available scenarios |
| POST | `/api/scenario` | Run a scenario (multipart: scenarioId + optional file) |
| GET | `/api/topology?t=0` | ISL topology at time t |
| GET | `/api/contact-plan` | Full contact plan |
| GET | `/api/route?dest=sat-p0-0&t=0` | CGR route to satellite |
| POST | `/api/simulate/failure` | Take satellites offline |
| POST | `/api/simulate/recover` | Recover satellites |

## Tests

```bash
cd server
npm test
```

154 tests across 13 test files covering:
- Chunking, hashing, erasure coding, Merkle trees
- Consistent hashing placement
- Orbital mechanics + ISL topology
- Contact Graph Routing + relay + DTN
- Full simulation pipeline
- REST API smoke tests

## Tech Stack

**Backend:** Node.js, Express, Socket.io, SQLite (better-sqlite3), TypeScript, Vitest

**Frontend:** React 19, Vite, Three.js (React Three Fiber), Tailwind CSS 4, Zustand, TypeScript

**Shared:** TypeScript types for 11 event types and full data model

## Constellation

6 LEO satellites in 2 orbital planes (3 per plane):

- **Plane 0:** Alpha, Beta, Gamma — 53° inclination, 550km altitude
- **Plane 1:** Delta, Epsilon, Zeta — 53° inclination, 550km altitude, offset RAAN
- **Ground Station:** New Delhi (28.6°N, 77.2°E)

Each satellite completes an orbit in 90 minutes. Inter-satellite links operate up to 5,000 km (15,000 km within the same plane).
