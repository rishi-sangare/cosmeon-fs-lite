// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Upload/Download Pipeline
// Orchestrates the full algorithm chain:
// chunk → hash → encode → merkle → place → store
// ═══════════════════════════════════════════════════════════════

import { chunkFile } from './chunker.js';
import { sha256, hashFile, hashChunks } from './hasher.js';
import { ErasureCoder } from './erasure.js';
import { buildMerkleWithEvent } from './merkle.js';
import { placeChunksWithErasureInfo } from './placement.js';
import { CHUNK_SIZE } from '../config.js';
import { cgrRoute, buildContactIndex } from '../network/cgr-router.js';
import type { Queries } from '../db/queries.js';
import type { CosmeonEvent, SatelliteConfig, VerifyEvent, DoneEvent, XferEvent, Contact, RouteEvent } from '../../../shared/types.js';
import fs from 'fs';
import path from 'path';

export interface UploadResult {
  fileId: string;
  merkleRoot: string;
  chunkCount: number;
  totalShards: number;
  events: CosmeonEvent[];
}

export interface DownloadResult {
  buffer: Buffer;
  events: CosmeonEvent[];
}

export interface DownloadOptions {
  contacts?: Contact[];
  satellites?: SatelliteConfig[];
  groundStationId?: string;
  tNow?: number;  // simulation time in seconds for CGR routing
}

/**
 * Full upload pipeline.
 * Takes raw file buffer → runs all algorithms → stores chunks → returns events.
 */
export function uploadFile(
  buffer: Buffer,
  fileName: string,
  satellites: SatelliteConfig[],
  queries: Queries,
  storageRoot: string
): UploadResult {
  const events: CosmeonEvent[] = [];
  let ts = 0;

  // 1. Compute file hash (content ID)
  const fileId = hashFile(buffer);

  // 2. Split into chunks
  const { chunks: rawChunks, events: chunkEvents } = chunkFile(buffer, ts);
  // Re-stamp chunk events with meaningful spacing
  for (const e of chunkEvents) { e.ts = ts; ts += 100; }
  events.push(...chunkEvents);

  // 3. Hash each raw chunk
  const { hashes: rawChunkHashes, events: hashEvents } = hashChunks(rawChunks, ts);
  // Re-stamp hash events
  for (const e of hashEvents) { e.ts = ts; ts += 50; }
  events.push(...hashEvents);

  // 4. Erasure coding
  const erasure = new ErasureCoder(); // uses default k=4, m=2
  const k = erasure.k;
  const m = erasure.m;

  // Split the original buffer into exactly k equal-sized data shards.
  // This correctly handles files of any size (more or fewer chunks than k).
  const shardSize = Math.ceil(buffer.length / k);
  const dataForEncoding: Buffer[] = [];
  for (let i = 0; i < k; i++) {
    const start = i * shardSize;
    const end = Math.min(start + shardSize, buffer.length);
    const shard = Buffer.alloc(shardSize); // zero-padded
    if (start < buffer.length) {
      buffer.copy(shard, 0, start, end);
    }
    dataForEncoding.push(shard);
  }

  const { allShards, parityShards, event: encodeEvent } = erasure.encodeWithEvent(dataForEncoding, ts);
  events.push(encodeEvent);
  ts += 500;

  // 5. Hash ALL shards (data + parity) using fileId:index for unique IDs
  // We use sha256(fileId + ":" + index + ":" + content) to guarantee uniqueness
  const allShardHashes: string[] = [];
  for (let i = 0; i < allShards.length; i++) {
    const hash = sha256(`${fileId}:shard:${i}:${sha256(allShards[i])}`);
    allShardHashes.push(hash);

    if (i >= rawChunkHashes.length) {
      // Emit hash events for parity/padded shards
      events.push({
        type: 'HASH',
        ts,
        chunkIndex: i,
        hash,
        variant: 'chunk',
      });
      ts += 50;
    }
  }

  // 6. Build Merkle tree from all shard hashes
  const { tree, rootHash, event: merkleEvent } = buildMerkleWithEvent(allShardHashes, ts);
  events.push(merkleEvent);
  ts += 200;

  // 7. Place shards on satellites via consistent hashing
  const totalShards = k + m;
  const { assignments, events: placeEvents } = placeChunksWithErasureInfo(
    fileId, k, m, satellites, ts
  );
  // Re-stamp place events with meaningful spacing
  for (const e of placeEvents) { e.ts = ts; ts += 200; }
  events.push(...placeEvents);

  // 7b. Generate XFER events for ground→satellite transfers
  const xferProgressSteps = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
  for (let i = 0; i < totalShards; i++) {
    const nodeId = assignments.get(i)!;
    for (const progress of xferProgressSteps) {
      const xferEvent: XferEvent = {
        type: 'XFER',
        ts,
        chunkIndex: i,
        from: 'ground-0',
        to: nodeId,
        hopType: 'ground_sat',
        progress,
        totalHops: 1,
        currentHop: 1,
      };
      events.push(xferEvent);
      ts += 65;
    }
    ts += 10; // gap between shards
  }

  // 8. Store chunks to disk and database
  const dbChunks: { id: string; index: number; size: number; isParity: boolean }[] = [];
  const dbLocations: { chunkId: string; nodeId: string }[] = [];

  for (let i = 0; i < totalShards; i++) {
    const shard = allShards[i];
    const shardHash = allShardHashes[i];
    const nodeId = assignments.get(i)!;
    const isParity = i >= k;

    // Write chunk to disk
    const chunkDir = path.join(storageRoot, nodeId, 'chunks');
    if (!fs.existsSync(chunkDir)) {
      fs.mkdirSync(chunkDir, { recursive: true });
    }
    fs.writeFileSync(path.join(chunkDir, `${shardHash}.chunk`), shard);

    dbChunks.push({ id: shardHash, index: i, size: shard.length, isParity });
    dbLocations.push({ chunkId: shardHash, nodeId });

    // Verify event
    const verifyEvent: VerifyEvent = {
      type: 'VERIFY',
      ts,
      chunkIndex: i,
      node: nodeId,
      hashMatch: true,
    };
    events.push(verifyEvent);
    ts += 100;
  }

  // 9. Store metadata in database (skip if file already exists — same content = same hash)
  const existingFile = queries.getFile.get(fileId) as any;
  if (!existingFile) {
    queries.insertFileWithChunks(
      {
        id: fileId,
        name: fileName,
        originalName: fileName,
        size: buffer.length,
        chunkSize: CHUNK_SIZE,
        chunkCount: rawChunks.length,
        merkleRoot: rootHash,
        erasureK: k,
        erasureM: m,
      },
      dbChunks,
      dbLocations
    );
  }

  // 10. Done event
  ts += 200;
  const doneEvent: DoneEvent = {
    type: 'DONE',
    ts,
    fileId,
    totalChunks: totalShards,
    merkleRoot: rootHash,
    durationMs: ts,
    variant: 'upload',
  };
  events.push(doneEvent);

  return { fileId, merkleRoot: rootHash, chunkCount: rawChunks.length, totalShards, events };
}

/**
 * Determine the hop type between two nodes using satellite plane info.
 */
function inferHopType(
  fromId: string,
  toId: string,
  satPlaneMap: Map<string, number>
): 'ground_sat' | 'intra_plane' | 'cross_plane' {
  const fromIsGround = fromId.startsWith('ground');
  const toIsGround = toId.startsWith('ground');
  if (fromIsGround || toIsGround) return 'ground_sat';
  const fromPlane = satPlaneMap.get(fromId);
  const toPlane = satPlaneMap.get(toId);
  if (fromPlane !== undefined && toPlane !== undefined && fromPlane === toPlane) return 'intra_plane';
  return 'cross_plane';
}

/**
 * Full download pipeline.
 * Reads chunks from disk → verifies → decodes → reconstructs file.
 * When options.contacts is provided, offline satellites are reached via CGR relay routing.
 */
export function downloadFile(
  fileId: string,
  queries: Queries,
  storageRoot: string,
  options?: DownloadOptions
): DownloadResult {
  const events: CosmeonEvent[] = [];
  let ts = 0;

  // 1. Look up file metadata
  const file = queries.getFile.get(fileId) as any;
  if (!file) {
    throw new Error(`File not found: ${fileId}`);
  }

  const k = file.erasure_k as number;
  const m = file.erasure_m as number;
  const totalShards = k + m;
  const groundId = options?.groundStationId ?? 'ground-0';

  // Build satellite plane lookup for hop type inference
  const satPlaneMap = new Map<string, number>();
  if (options?.satellites) {
    for (const sat of options.satellites) {
      satPlaneMap.set(sat.id, sat.orbital.plane);
    }
  }

  // Build set of offline node IDs and filtered contact plan for relay routing
  let contactIndex: Map<string, Contact[]> | undefined;
  let offlineNodeIds: Set<string> | undefined;
  if (options?.contacts) {
    // Gather all offline nodes from the DB
    const allNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    offlineNodeIds = new Set(allNodes.filter(n => n.status !== 'online').map(n => n.id));

    // Filter contacts: remove contacts where an offline node is the SOURCE
    // (can't relay through a dead satellite), but keep contacts where
    // offline node is the DESTINATION (that's the target we're reaching)
    const filteredContacts = options.contacts.filter(c => !offlineNodeIds!.has(c.source));
    contactIndex = buildContactIndex(filteredContacts);
  }

  // 2. Get chunk locations
  const locations = queries.getChunkLocations.all(fileId) as any[];

  // 3. Read available shards
  const shards: (Buffer | null)[] = new Array(totalShards).fill(null);
  let availableCount = 0;
  let directCount = 0;
  let relayCount = 0;
  let dtnWaitCount = 0;
  const hopsUsed: number[] = [];

  for (const loc of locations) {
    const chunkIndex = loc.chunk_index as number;
    const nodeId = loc.node_id as string;
    const chunkId = loc.chunk_id as string;

    // Check if node is online
    const node = queries.getNode.get(nodeId) as any;
    if (!node || node.status !== 'online') {
      // --- Node is offline ---
      if (contactIndex && offlineNodeIds) {
        // Try CGR relay routing through online neighbors
        const routeTime = options?.tNow ?? 0;
        const route = cgrRoute(groundId, nodeId, routeTime, [], contactIndex);

        if (route && route.hopCount > 0) {
          // Route found — read shard from disk (data is still there, satellite is just unreachable directly)
          const chunkPath = path.join(storageRoot, nodeId, 'chunks', `${chunkId}.chunk`);
          if (!fs.existsSync(chunkPath)) {
            // Shard file missing even on disk — skip
            events.push({
              type: 'ROUTE',
              ts,
              chunkIndex,
              path: [nodeId],
              hops: 0,
              method: 'dtn_wait',
              latencyMs: 0,
            });
            ts += 50;
            dtnWaitCount++;
            continue;
          }

          const data = fs.readFileSync(chunkPath);

          // Verify hash
          const contentHash = sha256(`${fileId}:shard:${chunkIndex}:${sha256(data)}`);
          const hashMatch = contentHash === chunkId;

          events.push({
            type: 'VERIFY',
            ts,
            chunkIndex,
            node: nodeId,
            hashMatch,
          });
          ts += 100;

          if (hashMatch) {
            shards[chunkIndex] = data;
            availableCount++;
            relayCount++;
            hopsUsed.push(route.hopCount);

            // Emit ROUTE event with relay method
            const routePath = route.path.map(p => p.nodeId);
            const routeEvent: RouteEvent = {
              type: 'ROUTE',
              ts,
              chunkIndex,
              path: routePath,
              hops: route.hopCount,
              method: 'relay',
              latencyMs: route.totalLatencyMs,
            };
            events.push(routeEvent);
            ts += 50;

            // Emit XFER events for each hop in the relay path
            const totalHops = route.path.length - 1;
            for (let hop = 0; hop < totalHops; hop++) {
              const fromNode = route.path[hop].nodeId;
              const toNode = route.path[hop + 1].nodeId;
              const hopType = inferHopType(fromNode, toNode, satPlaneMap);

              const xferSteps = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
              for (const progress of xferSteps) {
                const xferEvent: XferEvent = {
                  type: 'XFER',
                  ts,
                  chunkIndex,
                  from: fromNode,
                  to: toNode,
                  hopType,
                  progress,
                  totalHops,
                  currentHop: hop + 1,
                };
                events.push(xferEvent);
                ts += 65;
              }
              ts += 10;
            }
          }
        } else {
          // No relay route found — shard unavailable
          events.push({
            type: 'ROUTE',
            ts,
            chunkIndex,
            path: [nodeId],
            hops: 0,
            method: 'dtn_wait',
            latencyMs: 0,
          });
          ts += 50;
          dtnWaitCount++;
        }
      } else {
        // No contacts provided — fall through to existing skip behavior (backward compat)
        events.push({
          type: 'ROUTE',
          ts,
          chunkIndex,
          path: [nodeId],
          hops: 0,
          method: 'direct',
          latencyMs: 0,
        });
        ts += 50;
      }
      continue;
    }

    // --- Node is online — direct read ---
    const chunkPath = path.join(storageRoot, nodeId, 'chunks', `${chunkId}.chunk`);
    if (!fs.existsSync(chunkPath)) {
      continue; // Chunk file missing
    }

    const data = fs.readFileSync(chunkPath);

    // Verify hash: recompute the shard hash the same way as upload
    const contentHash = sha256(`${fileId}:shard:${chunkIndex}:${sha256(data)}`);
    const hashMatch = contentHash === chunkId;

    events.push({
      type: 'VERIFY',
      ts,
      chunkIndex,
      node: nodeId,
      hashMatch,
    });
    ts += 100;

    if (hashMatch) {
      shards[chunkIndex] = data;
      availableCount++;
      directCount++;
      hopsUsed.push(1);

      // Emit ROUTE event for direct retrieval
      events.push({
        type: 'ROUTE',
        ts,
        chunkIndex,
        path: [groundId, nodeId],
        hops: 1,
        method: 'direct',
        latencyMs: 5,
      });
      ts += 50;

      // Generate XFER events for satellite→ground transfer
      const dlXferSteps = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
      for (const progress of dlXferSteps) {
        const xferEvent: XferEvent = {
          type: 'XFER',
          ts,
          chunkIndex,
          from: nodeId,
          to: groundId,
          hopType: 'ground_sat',
          progress,
          totalHops: 1,
          currentHop: 1,
        };
        events.push(xferEvent);
        ts += 65;
      }
      ts += 10; // gap between shards
    }
  }

  // 4. Check if we have enough shards
  if (availableCount < k) {
    throw new Error(
      `Not enough shards to reconstruct file. Need ${k}, have ${availableCount}`
    );
  }

  // 5. Decode
  const erasure = new ErasureCoder(k, m);
  let dataShards: Buffer[];

  const needsDecode = shards.slice(0, k).some((s) => s === null);
  if (needsDecode) {
    const { dataShards: decoded, event: decodeEvent } = erasure.decodeWithEvent(shards, ts);
    dataShards = decoded;
    events.push(decodeEvent);
    ts += 500;
  } else {
    // All data shards present, no decode needed
    dataShards = shards.slice(0, k) as Buffer[];
  }

  // 6. Reconstruct original file
  const originalSize = file.size as number;
  const combined = Buffer.concat(dataShards);
  const reconstructed = combined.subarray(0, originalSize);

  // 7. Verify file hash
  const reconstructedHash = hashFile(reconstructed);
  const fileHashMatch = reconstructedHash === fileId;

  events.push({
    type: 'VERIFY',
    ts,
    chunkIndex: -1,
    node: 'ground',
    hashMatch: fileHashMatch,
  });
  ts += 100;

  if (!fileHashMatch) {
    throw new Error('File hash mismatch after reconstruction');
  }

  // 8. Done
  ts += 200;
  events.push({
    type: 'DONE',
    ts,
    fileId,
    totalChunks: totalShards,
    merkleRoot: file.merkle_root,
    durationMs: ts,
    variant: 'download',
    stats: {
      directChunks: directCount,
      relayedChunks: relayCount,
      dtnWaitChunks: dtnWaitCount,
      totalLatencyMs: ts,
      hopsUsed,
    },
  });

  return { buffer: reconstructed, events };
}
