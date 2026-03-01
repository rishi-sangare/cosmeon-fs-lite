// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Shared Types
// Used by both server and client. Single source of truth.
// ═══════════════════════════════════════════════════════════════

// --- Core Event Types ---

export interface ChunkEvent {
  type: 'CHUNK';
  ts: number;
  chunkIndex: number;
  totalChunks: number;
  sizeBytes: number;
}

export interface HashEvent {
  type: 'HASH';
  ts: number;
  chunkIndex: number;
  hash: string;
  variant?: 'chunk' | 'merkle_root';
}

export interface EncodeEvent {
  type: 'ENCODE';
  ts: number;
  k: number;
  m: number;
  variant?: 'encode' | 'decode';
  recoveredIndices?: number[];
}

export interface PlaceEvent {
  type: 'PLACE';
  ts: number;
  chunkIndex: number;
  targetSat: string;
  ringPosition: number;
  plane: number;
  isParity: boolean;
}

export interface RouteEvent {
  type: 'ROUTE';
  ts: number;
  chunkIndex: number;
  path: string[];
  hops: number;
  method: 'direct' | 'relay' | 'dtn_wait';
  latencyMs: number;
}

export interface XferEvent {
  type: 'XFER';
  ts: number;
  chunkIndex: number;
  from: string;
  to: string;
  hopType: 'ground_sat' | 'intra_plane' | 'cross_plane';
  progress: number;
  totalHops: number;
  currentHop: number;
}

export interface VerifyEvent {
  type: 'VERIFY';
  ts: number;
  chunkIndex: number;
  node: string;
  hashMatch: boolean;
}

export interface ImpactEvent {
  type: 'IMPACT';
  ts: number;
  event: string;
  affectedSats: string[];
  description: string;
}

export interface DamageEvent {
  type: 'DAMAGE';
  ts: number;
  sat: string;
  chunksLost: number;
  chunksRecoverable: number;
}

export interface DtnEvent {
  type: 'DTN';
  ts: number;
  chunkIndex: number;
  carrier: string;
  eta: number;
  method: 'store_forward' | 'data_mule';
}

export interface RecoveryEvent {
  type: 'RECOVERY';
  ts: number;
  recoveredSat: string;
  description: string;
}

export interface DoneEvent {
  type: 'DONE';
  ts: number;
  fileId: string;
  totalChunks: number;
  merkleRoot: string;
  durationMs: number;
  variant: 'upload' | 'download';
  stats?: DownloadStats;
}

export type CosmeonEvent =
  | ChunkEvent
  | HashEvent
  | EncodeEvent
  | PlaceEvent
  | RouteEvent
  | XferEvent
  | VerifyEvent
  | ImpactEvent
  | DamageEvent
  | DtnEvent
  | RecoveryEvent
  | DoneEvent;

// --- Stats ---

export interface DownloadStats {
  directChunks: number;
  relayedChunks: number;
  dtnWaitChunks: number;
  totalLatencyMs: number;
  hopsUsed: number[];
}

// --- Satellite & Constellation ---

export interface Position3D {
  x: number;
  y: number;
  z: number;
}

export interface OrbitalParams {
  plane: number;
  phase: number;        // radians, initial position
  inclination: number;  // radians
  radius: number;       // km from Earth center
  period: number;       // seconds per orbit
}

export interface SatelliteConfig {
  id: string;
  name: string;
  orbital: OrbitalParams;
  status: 'online' | 'offline' | 'degraded';
}

export interface GroundStationConfig {
  id: string;
  lat: number;
  lon: number;
  elevationMin: number;  // degrees
  maxRange: number;      // km
}

export interface ConstellationConfig {
  satellites: SatelliteConfig[];
  groundStation: GroundStationConfig;
  islMaxRange: number;        // km, cross-plane ISL range
  islIntraMultiplier: number; // intra-plane range = islMaxRange * this
  erasure: { k: number; m: number };
}

// --- Network ---

export interface Contact {
  source: string;
  dest: string;
  tStart: number;   // simulation seconds
  tEnd: number;
  linkType: 'ground_sat' | 'intra_plane' | 'cross_plane';
  dataRateBps: number;
}

export interface ISLLink {
  satA: string;
  satB: string;
  linkType: 'intra_plane' | 'cross_plane';
  active: boolean;
  distanceKm: number;
  latencyMs: number;
}

export interface Route {
  path: { nodeId: string; arrivalTime: number }[];
  totalLatencyMs: number;
  hopCount: number;
}

// --- File & Chunk ---

export interface FileMetadata {
  id: string;
  name: string;
  originalName: string;
  size: number;
  chunkSize: number;
  chunkCount: number;
  merkleRoot: string;
  erasureK: number;
  erasureM: number;
  status: string;
  createdAt: string;
}

export interface ChunkInfo {
  id: string;
  fileId: string;
  chunkIndex: number;
  size: number;
  isParity: boolean;
  nodeId?: string;
}

// --- Merkle Tree ---

export interface MerkleNode {
  hash: string;
  left?: MerkleNode;
  right?: MerkleNode;
  chunkIndex?: number;  // leaf only
}

// --- Scenario ---

export interface ScenarioFailure {
  type: 'IMPACT';
  ts: number;
  event: string;
  affectedSats: string[];
  description: string;
}

export interface ScenarioModification {
  ts: number;
  sat: string;
  newPhase?: number;
  newStatus?: 'online' | 'offline' | 'degraded';
}

export interface ScenarioConfig {
  id: string;
  name: string;
  description: string;
  failures: ScenarioFailure[];
  modifications?: ScenarioModification[];
  isRecovery?: boolean;
}
