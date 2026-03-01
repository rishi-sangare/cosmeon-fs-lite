// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Pipeline Integration Tests
// Full upload → download roundtrip with erasure coding.
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { getDatabase } from '../src/db/database.js';
import { createQueries } from '../src/db/queries.js';
import { uploadFile, downloadFile } from '../src/engine/pipeline.js';
import { DEFAULT_CONSTELLATION } from '../src/config.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

let db: Database.Database;
let queries: ReturnType<typeof createQueries>;
let tempDir: string;

beforeEach(() => {
  db = getDatabase(':memory:');
  queries = createQueries(db);

  // Seed satellites
  queries.seedNodes(DEFAULT_CONSTELLATION.satellites);

  // Create temp storage directory
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmeon-test-'));
});

afterEach(() => {
  db.close();
  // Cleanup temp dir
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Upload pipeline', () => {
  it('should upload a small file and return correct metadata', () => {
    const original = Buffer.from('Hello, COSMEON FS-LITE! Testing the full pipeline.');
    const result = uploadFile(original, 'test.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    expect(result.fileId).toHaveLength(64); // SHA-256 hex
    expect(result.merkleRoot).toHaveLength(64);
    expect(result.totalShards).toBe(6); // k=4 + m=2
    expect(result.events.length).toBeGreaterThan(0);

    // Verify events have correct types
    const eventTypes = result.events.map((e) => e.type);
    expect(eventTypes).toContain('CHUNK');
    expect(eventTypes).toContain('HASH');
    expect(eventTypes).toContain('ENCODE');
    expect(eventTypes).toContain('PLACE');
    expect(eventTypes).toContain('VERIFY');
    expect(eventTypes).toContain('DONE');
  });

  it('should store file metadata in database', () => {
    const original = Buffer.from('Database metadata test');
    const result = uploadFile(original, 'meta.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    const file = queries.getFile.get(result.fileId) as any;
    expect(file).toBeDefined();
    expect(file.name).toBe('meta.txt');
    expect(file.size).toBe(original.length);
    expect(file.merkle_root).toBe(result.merkleRoot);
    expect(file.erasure_k).toBe(4);
    expect(file.erasure_m).toBe(2);
  });

  it('should store chunks across different satellites', () => {
    const original = Buffer.alloc(1024, 0xab);
    const result = uploadFile(original, 'distributed.bin', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    const locations = queries.getChunkLocations.all(result.fileId) as any[];
    expect(locations.length).toBe(6); // k+m = 6 shards

    // Check that multiple satellites are used
    const nodes = new Set(locations.map((l: any) => l.node_id));
    expect(nodes.size).toBeGreaterThanOrEqual(2); // at least 2 different sats
  });

  it('should write chunk files to disk', () => {
    const original = Buffer.from('Disk storage test');
    uploadFile(original, 'disk.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // Check that chunk files exist
    let chunkFileCount = 0;
    for (const sat of DEFAULT_CONSTELLATION.satellites) {
      const chunkDir = path.join(tempDir, sat.id, 'chunks');
      if (fs.existsSync(chunkDir)) {
        const files = fs.readdirSync(chunkDir);
        chunkFileCount += files.filter((f) => f.endsWith('.chunk')).length;
      }
    }

    expect(chunkFileCount).toBe(6); // k+m shards
  });
});

describe('Download pipeline', () => {
  it('should reconstruct original file exactly', () => {
    const original = Buffer.from('This is the exact content that must be reconstructed byte-for-byte.');
    const uploadResult = uploadFile(original, 'roundtrip.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);

    expect(downloadResult.buffer.equals(original)).toBe(true);
    expect(downloadResult.events.length).toBeGreaterThan(0);

    const eventTypes = downloadResult.events.map((e) => e.type);
    expect(eventTypes).toContain('VERIFY');
    expect(eventTypes).toContain('DONE');
  });

  it('should handle binary data correctly', () => {
    // Create buffer with all byte values
    const original = Buffer.alloc(512);
    for (let i = 0; i < 512; i++) {
      original[i] = i % 256;
    }

    const uploadResult = uploadFile(original, 'binary.bin', DEFAULT_CONSTELLATION.satellites, queries, tempDir);
    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);

    expect(downloadResult.buffer.equals(original)).toBe(true);
  });

  it('should reconstruct after 1 satellite failure (erasure coding)', () => {
    const original = Buffer.from('Erasure coding saves this file!');
    const uploadResult = uploadFile(original, 'resilient.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // Find one satellite that holds a chunk and take it offline
    const locations = queries.getChunkLocations.all(uploadResult.fileId) as any[];
    const firstNode = locations[0].node_id;
    queries.updateNodeStatus.run('offline', firstNode);

    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);
    expect(downloadResult.buffer.equals(original)).toBe(true);
  });

  it('should reconstruct after 2 satellite failures (max erasure tolerance)', () => {
    const original = Buffer.from('Surviving two satellite crashes!');
    const uploadResult = uploadFile(original, 'survivor.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // Take 2 different satellites offline
    const locations = queries.getChunkLocations.all(uploadResult.fileId) as any[];
    const nodeIds = [...new Set(locations.map((l: any) => l.node_id))];

    queries.updateNodeStatus.run('offline', nodeIds[0]);
    queries.updateNodeStatus.run('offline', nodeIds[1]);

    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);
    expect(downloadResult.buffer.equals(original)).toBe(true);
  });

  it('should fail when too many satellites are offline', () => {
    const original = Buffer.from('This file cannot survive 4 failures.');
    const uploadResult = uploadFile(original, 'doomed.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // Take 4 satellites offline (more than m=2 tolerance)
    const locations = queries.getChunkLocations.all(uploadResult.fileId) as any[];
    const nodeIds = [...new Set(locations.map((l: any) => l.node_id))];

    // Offline enough to lose > m shards
    for (let i = 0; i < Math.min(4, nodeIds.length); i++) {
      queries.updateNodeStatus.run('offline', nodeIds[i]);
    }

    expect(() => downloadFile(uploadResult.fileId, queries, tempDir)).toThrow();
  });

  it('should throw for non-existent file', () => {
    expect(() => downloadFile('nonexistent-hash', queries, tempDir)).toThrow('File not found');
  });

  it('should emit Merkle root verification event during download', () => {
    const original = Buffer.from('Merkle root verification test content.');
    const uploadResult = uploadFile(original, 'merkle-check.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);

    // Find the Merkle root VERIFY event
    const merkleVerifyEvent = downloadResult.events.find(
      (e) => e.type === 'VERIFY' && (e as any).node === 'merkle_tree'
    );
    expect(merkleVerifyEvent).toBeDefined();
    expect((merkleVerifyEvent as any).chunkIndex).toBe(-1);
    expect((merkleVerifyEvent as any).hashMatch).toBe(true);

    // It should appear before any per-shard VERIFY events
    const merkleIdx = downloadResult.events.indexOf(merkleVerifyEvent!);
    const firstShardVerify = downloadResult.events.findIndex(
      (e) => e.type === 'VERIFY' && (e as any).node !== 'merkle_tree' && (e as any).node !== 'ground'
    );
    expect(merkleIdx).toBeLessThan(firstShardVerify);
  });
});

describe('Scenario-accurate download behavior', () => {
  it('should fail download when 3 of 6 satellites are offline (data_mule)', () => {
    const original = Buffer.from('Data mule scenario test — 3 sats offline should fail.');
    const uploadResult = uploadFile(original, 'mule.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // data_mule: sat-p0-1, sat-p0-2, sat-p1-2 go offline
    queries.updateNodeStatus.run('offline', 'sat-p0-1');
    queries.updateNodeStatus.run('offline', 'sat-p0-2');
    queries.updateNodeStatus.run('offline', 'sat-p1-2');

    expect(() => downloadFile(uploadResult.fileId, queries, tempDir)).toThrow('Not enough shards');
  });

  it('should succeed via erasure coding when 2 of 6 satellites are offline (eclipse)', () => {
    const original = Buffer.from('Eclipse scenario test — 2 sats offline, erasure saves the day.');
    const uploadResult = uploadFile(original, 'eclipse.txt', DEFAULT_CONSTELLATION.satellites, queries, tempDir);

    // partial_eclipse: sat-p0-2, sat-p1-1 go offline
    queries.updateNodeStatus.run('offline', 'sat-p0-2');
    queries.updateNodeStatus.run('offline', 'sat-p1-1');

    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);
    expect(downloadResult.buffer.equals(original)).toBe(true);
  });
});

describe('Upload + Download larger file', () => {
  it('should handle a 1MB file correctly', () => {
    // 1MB file with recognizable pattern
    const size = 1024 * 1024;
    const original = Buffer.alloc(size);
    for (let i = 0; i < size; i++) {
      original[i] = (i * 7 + 13) & 0xff;
    }

    const uploadResult = uploadFile(original, 'large.bin', DEFAULT_CONSTELLATION.satellites, queries, tempDir);
    const downloadResult = downloadFile(uploadResult.fileId, queries, tempDir);

    expect(downloadResult.buffer.length).toBe(original.length);
    expect(downloadResult.buffer.equals(original)).toBe(true);
  });
});
