# COSMEON FS-LITE — Code Walkthrough

**Purpose:** This document explains **what each part of the codebase is responsible for** and **when it is used**. It is written at a high level (file/module role, not line-by-line logic) and assumes you are not deeply familiar with TypeScript, Express, React, or WebSockets — so those patterns are briefly explained where relevant.

**Order:** Backend first (all server modules and their roles), then frontend (client modules and their roles). Extra depth is given to: **Engine** (chunking, hashing, erasure coding, Merkle, placement), **Orbital + Network** (orbits, ISL, contact plan, CGR, relay, DTN), and **Simulation** (scenario runner, event pipeline).

---

## 0. Quick orientation: patterns used

- **Express** — A Node.js library for HTTP servers. You define **routes** (e.g. “when someone does GET /api/health, run this function and send back JSON”). The server runs in a single process and handles many requests.
- **REST API** — The backend exposes URLs like `/api/upload`, `/api/files`, `/api/scenario`. The client (or any tool) sends HTTP requests (GET, POST) and gets JSON or binary responses.
- **WebSocket (Socket.io)** — A persistent two-way connection between browser and server. The server can push messages to the client without the client asking first. Used here to send **event batches** and **position updates** when you run a scenario.
- **React** — A library for building the UI. The screen is made of **components** (functions that return a piece of the page). **State** (data that can change) lives in **hooks** or a **store**; when state changes, React re-renders the affected parts.
- **Zustand** — A small state library. The app has one **store** (`useCosmeonStore`) that holds things like “list of events,” “current orbital time,” “which satellites are offline.” Components read from and write to this store.
- **TypeScript** — JavaScript with types. Types live in `shared/types.ts` and are used by both server and client so they agree on the shape of events, configs, and API payloads.

---

## 1. Shared layer

### `shared/types.ts`

**Role:** Single source of truth for **data shapes** used by both server and client.

**What’s in it:**

- **Event types** — Each thing that can happen in the pipeline is one type: `ChunkEvent`, `HashEvent`, `EncodeEvent`, `PlaceEvent`, `RouteEvent`, `XferEvent`, `VerifyEvent`, `ImpactEvent`, `DamageEvent`, `DtnEvent`, `DoneEvent`. They all extend a union `CosmeonEvent`. The server creates these; the client displays them.
- **Config and domain types** — `Position3D`, `OrbitalParams`, `SatelliteConfig`, `GroundStationConfig`, `ConstellationConfig`, `Contact`, `ISLLink`, `Route`, `FileMetadata`, `ChunkInfo`, `MerkleNode`, `ScenarioConfig`, `ScenarioFailure`, etc.

**When it’s used:** Anywhere the server or client needs to create or read events, configs, or API payloads. Import from `shared/types.js` (or the path your build uses).

---

## 2. Backend — configuration and entry

### `server/config.ts`

**Role:** Central place for **constants** (chunk size, erasure k/m, orbital parameters, ISL ranges, latencies, server port, paths, and the default 6-satellite constellation). No logic — just values that the rest of the server imports.

**When it’s used:** By engine, orbital, network, simulation, db, and api when they need numeric or config values.

---

### `server/index.ts`

**Role:** **Server entry point.** Starts the HTTP server and WebSocket server.

**What it does:**

1. Creates an **Express** app, enables CORS and JSON, and mounts all API routes under `/api`.
2. Creates an HTTP server from the Express app and attaches **Socket.io** to it.
3. Calls `setupSocketHandlers(io)` so that WebSocket events (e.g. `simulation:start`, `topology:request`) are handled.
4. Listens on the configured port (default 4000).

**When it’s used:** When you run `npm run dev` in the server folder. Everything else (engine, orbital, network, simulation, db, api, ws) is used because this file imports and wires them.

---

## 3. Backend — Engine (chunking, hashing, erasure coding, Merkle, placement)

The engine is responsible for **turning a file into protected shards and assigning them to satellites**, and for **reading them back and reconstructing the file**. It does not know about orbits or routing; that’s the network layer.

### `server/src/engine/galois.ts`

**Role:** **Galois field GF(2^8) arithmetic** — the math needed for Reed–Solomon erasure coding. Provides multiply, divide, add, subtract, power, inverse, and matrix helpers (Vandermonde, multiply, invert) over this field.

**When it’s used:** Only by `erasure.ts` to build the encoding matrix and to encode/decode shards. You don’t call this from anywhere else.

---

### `server/src/engine/chunker.ts`

**Role:** **Split a file into fixed-size chunks.** Uses `CHUNK_SIZE` (256 KB) from config. Returns the list of chunk buffers and a list of `ChunkEvent` (one per chunk: index, totalChunks, sizeBytes). Last chunk can be smaller.

**When it’s used:** By `pipeline.ts` during **upload**. The pipeline calls `chunkFile(buffer, baseTs)` and then hashes and encodes those chunks.

---

### `server/src/engine/hasher.ts`

**Role:** **SHA-256 hashing.** Exposes `sha256(data)`, `hashFile(buffer)` (content ID for the whole file), and `hashChunks(chunks, baseTs)` which returns hashes and `HashEvent`s for each chunk.

**When it’s used:** By `pipeline.ts` (for file ID, chunk hashes, and shard hashes) and by `merkle.ts` (to build the tree). Used for integrity checks on upload and download.

---

### `server/src/engine/erasure.ts`

**Role:** **Reed–Solomon erasure coding** (k data shards, m parity shards, n = k+m total). Builds an encoding matrix using the Galois module. **Encode:** k data buffers → n buffers (first k unchanged, last m parity). **Decode:** any k of the n shards → reconstruct the k data shards. Also has `encodeWithEvent` / `decodeWithEvent` that return an `EncodeEvent` for the log.

**When it’s used:** By `pipeline.ts` on upload (after splitting the file into k data shards) and on download (when some shards are missing and we need to reconstruct from k available).

---

### `server/src/engine/merkle.ts`

**Role:** **Merkle tree** from a list of chunk/shard hashes. Builds the tree, returns root hash, and can verify that a given chunk hash is in the tree at a given index. `buildMerkleWithEvent` returns the tree, root hash, and a `HashEvent` with `variant: 'merkle_root'`.

**When it’s used:** By `pipeline.ts` on upload: after all shard hashes are computed, it builds the Merkle tree and stores the root as the file’s verification ID. Download can use the same structure to verify chunks (the pipeline uses hashes directly for verification).

---

### `server/src/engine/hash-ring.ts`

**Role:** **Consistent hashing ring** for distributing keys (chunk IDs) across satellite nodes. Each satellite is added with a plane index; the ring uses virtual nodes per satellite for balance. You can ask “which node is responsible for this key?” or “give me N distinct nodes for this key, preferring different planes.” Used to decide **which satellite stores which shard**.

**When it’s used:** By `placement.ts` only. Placement creates a ring, adds all online satellites, then uses the ring to assign each shard to a node (with plane diversity).

---

### `server/src/engine/placement.ts`

**Role:** **Chunk placement.** Given a fileId, k, m, and the list of satellites, it builds a hash ring from online satellites and assigns each of the (k+m) shards to a satellite. Returns a map (chunkIndex → nodeId) and a list of `PlaceEvent`s (chunkIndex, targetSat, ringPosition, plane, isParity). Strategy: one deterministic, plane-diverse ordering per file, then round-robin over shards.

**When it’s used:** By `pipeline.ts` during upload, after erasure encoding and Merkle, to decide where each shard is stored and to emit place events.

---

### `server/src/engine/pipeline.ts`

**Role:** **Orchestrates the full upload and download flows** and produces the event stream that the UI shows.

**Upload:** File buffer + name + satellites + db queries + storage root → (1) file hash as fileId, (2) chunk with chunker, (3) hash chunks, (4) split into k data shards and run erasure encode, (5) hash all shards (with fileId:index for uniqueness), (6) build Merkle tree and root, (7) place shards via placement, (8) emit XFER events (ground → satellite) and VERIFY events, (9) write chunk files to disk and insert file/chunk/location rows in DB, (10) emit DONE. Returns fileId, merkleRoot, counts, and all events.

**Download:** FileId + queries + storage root → (1) load file metadata and chunk locations from DB, (2) for each chunk, if node is online read file from disk and verify hash, emit VERIFY and XFER (satellite → ground), (3) if we have at least k shards, run erasure decode if needed, (4) concatenate data shards and trim to original size, (5) verify file hash, (6) emit DONE. Returns buffer and events.

**When it’s used:** By the **API** (routes) for POST `/api/upload` and GET `/api/download/:fileId`, and by the **simulator** when it runs a scenario that includes upload and download. The pipeline does not do routing or relay; the simulator uses the relay manager for download planning and then still calls `downloadFile` for the actual read/verify/decode.

---

## 4. Backend — Orbital (positions, visibility, constellation)

### `server/src/orbital/orbit-math.ts`

**Role:** **Orbital math** in a simplified model. `satellitePosition(t, phase, inclination, radius, period, raanOffset)` returns 3D position (x,y,z in km) at time t for a circular orbit. `groundStationPosition(lat, lon)` returns 3D position of the ground station. `distance3D`, `isVisible(ground, sat, maxRange)`, `propagationDelay`, and `planeRaanOffset` are helpers used by contact plan and visibility checks.

**When it’s used:** By `satellite.ts` and `ground-station.ts` for positions; by `contact-plan.ts` and `isl-topology.ts` for distances and visibility.

---

### `server/src/orbital/satellite.ts`

**Role:** **Satellite object.** Wraps a `SatelliteConfig` (id, name, plane, phase, inclination, radius, period, status). Exposes `positionAt(t)`, `isOnline()`, `goOffline()`, `goOnline()`. Uses orbit-math for position.

**When it’s used:** By `constellation.ts` (which holds an array of satellites) and by contact-plan, isl-topology, and relay-manager whenever they need positions or online status.

---

### `server/src/orbital/ground-station.ts`

**Role:** **Ground station object.** Fixed lat/lon, max range. Exposes `getPosition()`, `canSee(satellite, t)`, and `visibleSatellites(satellites, t)` using orbit-math visibility.

**When it’s used:** By `constellation.ts` and by **relay-manager** to decide if a chunk can be fetched **direct** (satellite visible from ground) or needs relay/DTN.

---

### `server/src/orbital/constellation.ts`

**Role:** **Constellation manager.** Holds the list of `Satellite` instances and one `GroundStation`. Exposes `positionsAt(t)`, `visibleSatellites(t)`, `onlineSatellites()`, `getSatellite(id)`, `failSatellites(ids)`, `recoverSatellites(ids)`. Used to get a consistent view of “all sats + ground” for contact plan, topology, and simulation.

**When it’s used:** By the **simulator** (creates one constellation per run), by **API** (cached constellation for topology and routes), and by **WebSocket handler** (positions and topology at time t).

---

## 5. Backend — Network (contact plan, ISL, CGR, relay, DTN)

### `server/src/network/contact-plan.ts`

**Role:** **Build the contact plan** — the list of time windows when each pair of nodes can communicate. Scans time from 0 to sim duration in steps; for each satellite pair (and ground–satellite pair) computes distance at each step; when distance is within range, records a contact (source, dest, tStart, tEnd, linkType, dataRate). Produces **Contact** objects used by CGR and relay.

**When it’s used:** By the **simulator** once per run (and by the API when building cached contacts). CGR and relay-manager consume this list to decide routes and direct/relay/DTN.

---

### `server/src/network/isl-topology.ts`

**Role:** **ISL topology at a given time t.** Given satellites, t, and range constants, returns the list of **ISLLink** (satA, satB, linkType, active, distanceKm, latencyMs). Intra-plane: adjacent sats in the same plane (ring); cross-plane: closest sat in another plane within range. Also provides `buildAdjacencyList(links)` for a map node → neighbors (used if something needs graph structure). Only online satellites are considered.

**When it’s used:** By the **API** GET `/api/topology?t=...` and by the **WebSocket** on `topology:request` so the client can draw links in the 3D view at the current orbital time.

---

### `server/src/network/min-heap.ts`

**Role:** **Min-heap (priority queue).** Used by CGR to always expand the node with the smallest “arrival time” next. Generic: you give it a key function (default: first element of a tuple).

**When it’s used:** Only by `cgr-router.ts` in the time-dependent Dijkstra loop.

---

### `server/src/network/cgr-router.ts`

**Role:** **Contact Graph Routing (CGR)** — time-dependent shortest path. Given source, destination, current time, and the contact plan, it finds the **earliest-arrival path** from source to destination. Uses a min-heap and considers only contacts that are valid at the time we could use them (arrival ≤ contact end). Returns a **Route** (path with nodeId and arrivalTime per step, totalLatencyMs, hopCount) or null if unreachable. Also exposes `reachableNodes(source, tNow, contacts)` to get routes to all reachable nodes.

**When it’s used:** By **relay-manager** to decide if a chunk on a non-visible satellite can be reached via **relay**; if CGR returns a route, the chunk is fetched via relay; otherwise it’s classified as DTN (store-and-forward).

---

### `server/src/network/relay-manager.ts`

**Role:** **Plan how to fetch each chunk** on download: **direct**, **relay**, or **dtn_wait**. For each chunk location it checks: (1) if the satellite is online and visible from ground → direct; (2) else if online, run CGR from ground to that satellite → if route exists, relay; (3) else unreachable → dtn_wait. It then builds a fetch order (direct first, then relay by latency), and **generates the ROUTE, XFER, and DTN events** that the UI shows. It does not read or write chunk data; it only produces the plan and events.

**When it’s used:** By the **simulator** during the download phase: it gets chunk locations from the DB, calls `planChunkFetch(...)`, pushes the returned events into the simulation event stream, then the simulator still calls `downloadFile` to actually read chunks from disk and produce verify/decode/DONE events.

---

### `server/src/network/dtn-buffer.ts`

**Role:** **DTN store-and-forward buffer.** Holds chunks that couldn’t be delivered yet (keyed by chunkId). Supports store, remove, getByNode, expireAt (TTL), and `checkDeliverable(contacts, tNow)` which finds buffered chunks that now have an active contact to destination and returns them plus DTN events. Capacity limit per node with eviction by priority and age.

**When it’s used:** In the current codebase the **simulator does not use the DTN buffer** for actual delivery; relay-manager only emits DTN events for “unreachable” chunks. The buffer is available for a future extension where the sim would advance time and flush deliverable chunks. So its **role** is defined (store-and-forward) but the **event pipeline** currently only uses relay-manager’s classification and events.

---

## 6. Backend — Simulation (scenario runner, event pipeline)

### `server/src/simulation/scenarios.ts`

**Role:** **Scenario presets.** A fixed object mapping scenario id to **ScenarioConfig** (id, name, description, failures[], modifications[]). Each failure has ts, event type, affectedSats, description. Modifications can change phase or status. Exports `getScenario(id)` and `listScenarios()`.

**When it’s used:** By the **API** (scenario list and scenario apply/run) and by the **WebSocket** when the client sends `simulation:start` with a scenarioId. The simulator loads the config from here.

---

### `server/src/simulation/simulator.ts`

**Role:** **Run one full scenario** and produce a single time-ordered event stream.

**Steps:** (1) Create constellation and DB, seed constellation, build contact plan. (2) If a file buffer (and name) is provided, call **uploadFile** and append all upload events. (3) For each failure in the scenario, emit IMPACT, call constellation.failSatellites and update node status in DB, then emit DAMAGE per affected sat. (4) Apply any modifications (e.g. status changes). (5) If there is a fileId, get chunk locations from DB, compute a base timestamp after existing events, call **planChunkFetch** (relay-manager) and append its events, then call **downloadFile** and append its events. (6) Return events, fileId, scenarioId, duration, and simple stats (total, upload, impact, download event counts).

**When it’s used:** By the **API** POST `/api/scenario` (with optional file) and by the **WebSocket** on `simulation:start`. The client receives the full event array and replays it in the EventPlayer.

---

## 7. Backend — Database and API

### `server/src/db/database.ts`

**Role:** **SQLite database** setup and schema. Creates tables: nodes, files, chunks, chunk_locations, isl_links, contact_plan, relay_requests, forward_buffer, plus indexes. Exposes `getDatabase(path?)`, `closeDatabase()`, `resetDatabase()` for tests. Uses WAL and foreign keys.

**When it’s used:** By **queries**, **seed**, **API**, and **simulator** whenever they need the DB instance.

---

### `server/src/db/queries.ts`

**Role:** **All prepared SQL** in one place. Inserts/gets/updates for nodes, files, chunks, chunk_locations; contact plan; ISL links; relay requests; forward buffer; and helpers like `insertFileWithChunks`, `seedNodes`. The rest of the server never writes raw SQL; they use these functions.

**When it’s used:** By **pipeline** (insert file/chunks/locations, get file, get chunk locations, get node, update node status), **simulator** (same plus getChunksByNode for damage), **seed** (seedNodes), and **API** (all read/write for files, nodes, scenario apply).

---

### `server/src/db/seed.ts`

**Role:** **Seed the default constellation** into the DB (nodes) and create per-satellite storage directories under `STORAGE_ROOT`. Idempotent (if nodes exist, does nothing).

**When it’s used:** On first use of the API (ensureInit in routes) and at the start of each **simulator** run so the DB and disk layout exist.

---

### `server/src/api/routes.ts`

**Role:** **REST API.** Express router mounted at `/api`. Ensures DB and constellation (and cached contact plan) are initialized on first request.

**Endpoints (high level):**

- **GET /health** — Health check.
- **POST /upload** — Multer for file; calls pipeline.uploadFile; returns fileId, merkleRoot, counts, events.
- **GET /download/:fileId** — Resets nodes to online, calls pipeline.downloadFile; sends file buffer with headers.
- **GET /download/:fileId/simulate** — Same but returns JSON with events only.
- **GET /files**, **GET /files/:fileId** — List files; file details + chunks + locations.
- **GET /nodes**, **GET /nodes/:nodeId** — List nodes; node + chunks on that node.
- **POST /simulate/failure** — Body: nodeIds (and optional reason); marks those nodes offline in DB.
- **POST /simulate/recover** — Body: nodeIds; marks those nodes online.
- **GET /scenarios** — List scenario configs.
- **POST /scenario/apply** — Body: scenarioId; applies that scenario’s failures (mark sats offline in DB); no file, no event stream.
- **POST /scenario** — Body: scenarioId, optional file (multipart); runs **runSimulation** and returns events, fileId, stats, duration, constellation snapshot.
- **GET /topology?t=** — Constellation positions at t, ISL links, visible sats (uses isl-topology + constellation).
- **GET /contact-plan** — Returns cached contact list.
- **GET /route?source=&dest=&t=** — CGR route from source to dest at t.

**When it’s used:** The client (or any HTTP client) calls these URLs. Upload and scenario (with file) are the main ones that produce the event stream the UI replays.

---

### `server/src/ws/socket-handler.ts`

**Role:** **WebSocket (Socket.io) handlers.** On connection, sends scenario list. Listens for:

- **simulation:start** — scenarioId + optional fileData/fileName; runs **runSimulation**, then emits **cosmeon:constellation** (positions at 0, ground), **cosmeon:batch** (events, scenarioId, fileId, stats, durationMs).
- **simulation:tick** — t; emits **cosmeon:positions** (all positions at t).
- **topology:request** — t; emits **cosmeon:topology** (t, links, visibleSats).
- **failure:trigger** — nodeIds; fails those sats in the in-memory constellation, emits IMPACT and updated topology.
- **failure:recover** — nodeIds; recovers those sats, emits event.

**When it’s used:** When the frontend uses the Socket.io client to run a scenario or request positions/topology. The client can receive the full event batch and feed it to the EventPlayer.

---

## 8. Frontend — Entry, routing, and global state

### `client/src/main.tsx`

**Role:** **App entry.** Renders the root React component inside StrictMode and **BrowserRouter** (so routes work). The root component is **App**.

**When it’s used:** When the client app boots (e.g. when you open the app in the browser).

---

### `client/src/App.tsx`

**Role:** **Top-level layout and routes.** Calls **useEventStream** and **useOrbitalTime** (so the event player and orbital clock run for the whole app). Renders two routes: `/` → **MissionControl**, `/details` → **DetailsPage**.

**When it’s used:** As the single page “app” after main.tsx. Any navigation to `/` or `/details` swaps the page component.

---

### `client/src/store/useCosmeonStore.ts`

**Role:** **Global state (Zustand).** Holds: orbital time and playing/speed; playback speed and paused; satellite list and status; hovered/selected sat; per-sat chunk counts; events list; active transfers (for particles); active scenario and file id; uploaded files list; animation playing; file drawer open; and setters for all of the above. The **event pipeline** (EventPlayer) and **UI** read/write this store so the log, 3D view, and controls stay in sync.

**When it’s used:** By hooks (useEventStream, useOrbitalTime), by BottomBar (scenarios, upload, playback), by LiveLog (events), by NetworkView and its children (satellites, transfers, orbital time), and by Details page. Single source of truth for “what the user sees.”

---

## 9. Frontend — Event playback and hooks

### `client/src/engine/EventPlayer.ts`

**Role:** **Replay engine for events.** Holds a queue of `CosmeonEvent[]`, a playback time, speed, and paused flag. **load(events)** replaces the queue and resets. **tick(deltaSec)** advances playback time by `deltaSec * speed`, and for every event whose `ts` is ≤ current playback time it calls an **onEvent** callback and advances the index. So the backend can produce events with arbitrary timestamps; the frontend replays them in wall-clock time at a chosen speed. Also supports **step()** (one event), **reset()**, **clear()**, and **onComplete** when all events have been played.

**When it’s used:** By **useEventStream**: it creates one EventPlayer, wires its onEvent to a handler that pushes events into the store and starts/updates/ends transfers and updates sat status (IMPACT). The same hook runs a requestAnimationFrame loop and calls `player.tick(delta)` each frame, with speed/pause from the store. So “when” an event is used is “when its timestamp is reached during replay.”

---

### `client/src/hooks/useEventStream.ts`

**Role:** **Owns the EventPlayer and wires it to the store.** Creates the player, sets its onComplete to “play next in queue” (for enqueued batches). On each animation frame it reads playback speed and paused from the store, updates the player, and calls **tick(delta)**. The **onEvent** handler: adds the event to the store; for XFER events starts/updates/ends **transfers** (so TransferParticles can show movement); for PLACE increments **satChunks**; for IMPACT marks sats **offline**. Exposes **enqueueAnimation(events, onDone)** so components can feed a new batch (e.g. after upload or scenario run) and optionally run a callback when that batch finishes.

**When it’s used:** Called once from **App**, so it runs for the whole session. BottomBar (and any code that has event batches) uses **enqueueAnimation** to feed events to the player.

---

### `client/src/hooks/useOrbitalTime.ts`

**Role:** **Orbital clock.** Every frame, if “orbital playing” is true, increases **orbitalTime** by `delta * orbitalSpeed`. So orbital time is separate from event playback: you can scrub the orbit (e.g. for the 3D view) while events play at a different rate.

**When it’s used:** Called once from **App**. The 3D view (and any component that needs “current time in the orbit”) reads **orbitalTime** from the store.

---

## 10. Frontend — Pages and main components

### `client/src/pages/MissionControl.tsx`

**Role:** **Main demo page.** Composes: **Header** (time slider, playback controls), **NetworkView** (3D), **FileDrawer**, **SatellitePanel**, **LiveLog** (algorithm log), **BottomBar** (scenarios, upload, status). Wraps in **FileDropZone** for drag-and-drop upload. Layout: header, then flex row (3D + log), then bottom bar.

**When it’s used:** When the user is on `/` (home).

---

### `client/src/pages/DetailsPage.tsx`

**Role:** **Details view.** Shows tables/summaries (e.g. satellite status, routing decisions, chunk placement). Reads from the same store (events, satellites, etc.) so it reflects the same run.

**When it’s used:** When the user navigates to `/details`.

---

### `client/src/components/Header.tsx`

**Role:** **Top bar:** orbital time slider, play/pause/speed for orbit, and playback speed/pause/step for the **event** replay. Reads/writes orbital and playback state in the store.

**When it’s used:** Rendered by MissionControl at the top.

---

### `client/src/components/BottomBar.tsx`

**Role:** **Bottom bar:** Upload button (and file input), “Files” if there are uploads, **scenario buttons** (Golden Path, Eclipse, Solar Flare, etc.). Clicking a scenario calls **POST /api/scenario/apply** with that scenarioId to set which satellites are offline, then updates the store (sat status, active scenario). **Upload** builds FormData, POSTs to **/api/upload**, then **enqueueAnimation(data.events)** so the upload event stream is replayed. Shows event count and loading/playing state.

**When it’s used:** Rendered by MissionControl at the bottom. This is where “run a scenario” (apply failures) and “upload a file” (and thus see upload events) are triggered.

---

### `client/src/components/log/LiveLog.tsx`

**Role:** **Algorithm log panel.** Reads **events** from the store. Can show either **PipelineFlow** (grouped/visual flow) or a raw list of **LogCard** per event. Auto-scrolls to bottom as events are added.

**When it’s used:** Rendered in the right column of MissionControl. Events appear here as the EventPlayer advances and pushes them into the store.

---

### `client/src/components/network/NetworkView.tsx`

**Role:** **3D canvas (React Three Fiber).** Renders: **EarthGlobe** / **WireframeEarth**, **OrbitalPaths**, **SatelliteMeshes**, **SatelliteLabels**, **ISLLinks**, **GroundStationMarker**, **TransferParticles**, **UplinkBeam**, **SatelliteTooltip**, **OrbitControls**. Uses orbital time and satellite/transfer state from the store so orbits, links, and particles update when time or events change.

**When it’s used:** Rendered in the left column of MissionControl. This is the “globe + sats + links + transfers” view.

---

### Other client components (brief)

- **EarthGlobe**, **WireframeEarth** — Earth mesh.
- **OrbitalPaths** — Orbit rings (uses orbital time and constellation config for positions).
- **Satellites.tsx** — Satellite meshes and labels; positions from store (updated by topology/positions from server or from local orbital math).
- **ISLLinks** — Lines between satellites when links exist (from store or topology).
- **GroundStation** — Ground marker position.
- **TransferParticles** — Animated particles for each active transfer (from store.transfers).
- **UplinkBeam** — Visual for uplink when relevant.
- **SatelliteTooltip** — Hover/click tooltip for a sat.
- **FileDropZone**, **FileDrawer**, **FileCard** — Upload UI and file list.
- **SatellitePanel** — Side panel for satellite info.
- **PipelineFlow**, **LogCard**, **PhaseGroup**, **PipelineStage**, **PipelineConnector** — Structured or raw display of the event log.

---

## 11. How it ties together (one flow)

**Scenario run with file (e.g. via WebSocket):**

1. Client sends **simulation:start** with scenarioId and optional file.
2. **socket-handler** gets the scenario from **scenarios.ts**, calls **runSimulation** in **simulator.ts**.
3. **Simulator** creates constellation, builds **contact plan** (contact-plan), runs **uploadFile** (pipeline) if file provided → **chunker → hasher → erasure → merkle → placement** → disk + DB, upload events.
4. Simulator applies **failures** from scenario → **constellation.failSatellites**, DB node status, IMPACT/DAMAGE events.
5. Simulator gets chunk locations, calls **planChunkFetch** (relay-manager) → **CGR** (cgr-router) for each non-visible sat → ROUTE/XFER/DTN events; then **downloadFile** (pipeline) → verify/decode/DONE events.
6. Server emits **cosmeon:batch** with full event array.
7. Client receives batch and (depending on integration) feeds events to **EventPlayer** via **enqueueAnimation**.
8. **EventPlayer** runs each frame (**useEventStream**), and for each event whose ts is due, calls the handler → **addEvent** (store), **startTransfer**/update/end for XFER, **incrementSatChunks** for PLACE, **updateSatStatus** for IMPACT.
9. **LiveLog** shows the new events from the store; **TransferParticles** and **Satellites** react to transfers and sat status; **Header** controls playback speed and pause.

**REST variant:** POST **/api/scenario** with scenarioId and file does the same run on the server and returns JSON with events; the client would then call **enqueueAnimation(events)** to replay them. **BottomBar** currently uses **/api/scenario/apply** (failures only) and **/api/upload** (upload events only); full scenario-with-download events can be wired by calling POST **/api/scenario** with a file and then enqueueing the returned events.

---

## 12. File → responsibility quick reference

| File | Responsibility | Used when |
|------|----------------|-----------|
| **shared/types.ts** | Event and config type definitions | Server + client need same shapes |
| **server/config.ts** | Constants and default constellation | Any server module needs config |
| **server/index.ts** | Start HTTP + WebSocket server | `npm run dev` (server) |
| **engine/galois.ts** | GF(2^8) math for Reed–Solomon | erasure.ts |
| **engine/chunker.ts** | Split file into 256KB chunks | pipeline upload |
| **engine/hasher.ts** | SHA-256, file/chunk hashes | pipeline, merkle |
| **engine/erasure.ts** | Encode/decode k+m shards | pipeline upload/download |
| **engine/merkle.ts** | Merkle tree, root, verify | pipeline upload |
| **engine/hash-ring.ts** | Consistent hashing ring | placement.ts |
| **engine/placement.ts** | Assign shards to satellites | pipeline upload |
| **engine/pipeline.ts** | Full upload and download flows | API upload/download, simulator |
| **orbital/orbit-math.ts** | Positions, distance, visibility | satellite, ground, contact, ISL |
| **orbital/satellite.ts** | Satellite state and positionAt(t) | constellation, contact, ISL, relay |
| **orbital/ground-station.ts** | Ground position and visibility | constellation, relay |
| **orbital/constellation.ts** | All sats + ground, fail/recover | simulator, API, ws |
| **network/contact-plan.ts** | Build contact windows | simulator, API (cached) |
| **network/isl-topology.ts** | Links at time t, adjacency | API topology, ws |
| **network/min-heap.ts** | Priority queue | cgr-router |
| **network/cgr-router.ts** | Earliest-arrival route | relay-manager |
| **network/relay-manager.ts** | Direct/relay/DTN plan + events | simulator download phase |
| **network/dtn-buffer.ts** | Store-and-forward buffer | Reserved for future use |
| **simulation/scenarios.ts** | Scenario definitions | API, ws, simulator |
| **simulation/simulator.ts** | Run scenario, produce events | API POST /scenario, ws simulation:start |
| **db/database.ts** | SQLite schema and connection | queries, seed, api, simulator |
| **db/queries.ts** | All SQL operations | pipeline, simulator, seed, api |
| **db/seed.ts** | Seed nodes and dirs | First API use, simulator |
| **api/routes.ts** | REST endpoints | Every HTTP request to /api/* |
| **ws/socket-handler.ts** | WebSocket handlers | simulation:start, tick, topology, failure |
| **client/main.tsx** | Mount React app | App load |
| **client/App.tsx** | Routes + useEventStream + useOrbitalTime | After main |
| **client/store/useCosmeonStore.ts** | Global UI state | All components and hooks |
| **client/engine/EventPlayer.ts** | Replay events by timestamp | useEventStream |
| **client/hooks/useEventStream.ts** | Player loop + event → store/transfers | App; enqueueAnimation from BottomBar etc. |
| **client/hooks/useOrbitalTime.ts** | Advance orbital time | App |
| **client/pages/MissionControl.tsx** | Main page layout | Route / |
| **client/pages/DetailsPage.tsx** | Details tables | Route /details |
| **client/components/Header.tsx** | Time + playback controls | MissionControl |
| **client/components/BottomBar.tsx** | Scenarios, upload, status | MissionControl |
| **client/components/log/LiveLog.tsx** | Event log display | MissionControl |
| **client/components/network/NetworkView.tsx** | 3D scene | MissionControl |

This completes the walkthrough: what each file does and when it is used, with extra depth on the engine, orbital+network, and simulation as requested.
