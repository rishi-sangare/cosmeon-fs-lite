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
import type { Queries } from '../db/queries.js';
import type { CosmeonEvent, SatelliteConfig, VerifyEvent, DoneEvent, XferEvent } from '../../../shared/types.js';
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

  // We need exactly k data shards for encoding.
  // If we have fewer raw chunks than k, pad with unique content
  // (include shard index in padding to avoid hash collisions).
  const shardSize = rawChunks.length > 0
    ? Math.max(...rawChunks.map((c) => c.length))
    : CHUNK_SIZE;

  const dataForEncoding: Buffer[] = [];
  for (let i = 0; i < k; i++) {
    if (i < rawChunks.length) {
      // Normalize to shardSize
      if (rawChunks[i].length === shardSize) {
        dataForEncoding.push(rawChunks[i]);
      } else {
        const padded = Buffer.alloc(shardSize);
        rawChunks[i].copy(padded);
        dataForEncoding.push(padded);
      }
    } else {
      // Pad shard — include index in first bytes to make unique
      const padded = Buffer.alloc(shardSize);
      // Write a marker so padded shards have unique hashes
      padded.writeUInt32BE(0xDEAD0000 + i, 0);
      dataForEncoding.push(padded);
    }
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
 * Full download pipeline.
 * Reads chunks from disk → verifies → decodes → reconstructs file.
 */
export function downloadFile(
  fileId: string,
  queries: Queries,
  storageRoot: string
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

  // 2. Get chunk locations
  const locations = queries.getChunkLocations.all(fileId) as any[];

  // 3. Read available shards
  const shards: (Buffer | null)[] = new Array(totalShards).fill(null);
  let availableCount = 0;

  for (const loc of locations) {
    const chunkIndex = loc.chunk_index as number;
    const nodeId = loc.node_id as string;
    const chunkId = loc.chunk_id as string;

    // Check if node is online
    const node = queries.getNode.get(nodeId) as any;
    if (!node || node.status !== 'online') {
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
      continue; // Node offline, skip this shard
    }

    // Read chunk from disk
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

      // Generate XFER events for satellite→ground transfer
      const dlXferSteps = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
      for (const progress of dlXferSteps) {
        const xferEvent: XferEvent = {
          type: 'XFER',
          ts,
          chunkIndex,
          from: nodeId,
          to: 'ground-0',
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
      directChunks: availableCount,
      relayedChunks: 0,
      dtnWaitChunks: 0,
      totalLatencyMs: ts,
      hopsUsed: [],
    },
  });

  return { buffer: reconstructed, events };
}
