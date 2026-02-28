// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Database Tests
// Uses in-memory SQLite for test isolation.
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { getDatabase } from '../src/db/database.js';
import { createQueries } from '../src/db/queries.js';
import { DEFAULT_CONSTELLATION } from '../src/config.js';

let db: Database.Database;
let queries: ReturnType<typeof createQueries>;

beforeEach(() => {
  // Use in-memory database for each test
  db = getDatabase(':memory:');
  queries = createQueries(db);
});

afterEach(() => {
  db.close();
});

describe('Database schema', () => {
  it('should create all tables', () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map((t) => t.name);

    expect(names).toContain('nodes');
    expect(names).toContain('files');
    expect(names).toContain('chunks');
    expect(names).toContain('chunk_locations');
    expect(names).toContain('isl_links');
    expect(names).toContain('contact_plan');
    expect(names).toContain('relay_requests');
    expect(names).toContain('forward_buffer');
  });
});

describe('Node operations', () => {
  it('should seed default constellation', () => {
    queries.seedNodes(DEFAULT_CONSTELLATION.satellites);
    const nodes = queries.getAllNodes.all() as any[];
    expect(nodes).toHaveLength(6);
  });

  it('should get online nodes', () => {
    queries.seedNodes(DEFAULT_CONSTELLATION.satellites);
    const online = queries.getOnlineNodes.all() as any[];
    expect(online).toHaveLength(6);

    // Take one offline
    queries.updateNodeStatus.run('offline', 'sat-p0-0');
    const stillOnline = queries.getOnlineNodes.all() as any[];
    expect(stillOnline).toHaveLength(5);
  });

  it('should get node by id', () => {
    queries.seedNodes(DEFAULT_CONSTELLATION.satellites);
    const node = queries.getNode.get('sat-p0-0') as any;
    expect(node).toBeDefined();
    expect(node.name).toBe('Alpha');
    expect(node.orbital_plane).toBe(0);
  });
});

describe('File and chunk operations', () => {
  beforeEach(() => {
    queries.seedNodes(DEFAULT_CONSTELLATION.satellites);
  });

  it('should insert file with chunks and locations in transaction', () => {
    queries.insertFileWithChunks(
      {
        id: 'file-hash-123',
        name: 'test.jpg',
        originalName: 'test.jpg',
        size: 1024,
        chunkSize: 256,
        chunkCount: 4,
        merkleRoot: 'merkle-root-abc',
        erasureK: 4,
        erasureM: 2,
      },
      [
        { id: 'chunk-0', index: 0, size: 256, isParity: false },
        { id: 'chunk-1', index: 1, size: 256, isParity: false },
        { id: 'chunk-2', index: 2, size: 256, isParity: false },
        { id: 'chunk-3', index: 3, size: 256, isParity: false },
        { id: 'chunk-4', index: 4, size: 256, isParity: true },
        { id: 'chunk-5', index: 5, size: 256, isParity: true },
      ],
      [
        { chunkId: 'chunk-0', nodeId: 'sat-p0-0' },
        { chunkId: 'chunk-1', nodeId: 'sat-p0-1' },
        { chunkId: 'chunk-2', nodeId: 'sat-p0-2' },
        { chunkId: 'chunk-3', nodeId: 'sat-p1-0' },
        { chunkId: 'chunk-4', nodeId: 'sat-p1-1' },
        { chunkId: 'chunk-5', nodeId: 'sat-p1-2' },
      ]
    );

    // Verify file
    const file = queries.getFile.get('file-hash-123') as any;
    expect(file).toBeDefined();
    expect(file.name).toBe('test.jpg');
    expect(file.chunk_count).toBe(4);
    expect(file.erasure_k).toBe(4);
    expect(file.erasure_m).toBe(2);

    // Verify chunks
    const chunks = queries.getChunksByFile.all('file-hash-123') as any[];
    expect(chunks).toHaveLength(6);

    // Verify locations
    const locations = queries.getChunkLocations.all('file-hash-123') as any[];
    expect(locations).toHaveLength(6);

    // Verify chunks by node
    const nodeChunks = queries.getChunksByNode.all('sat-p0-0') as any[];
    expect(nodeChunks).toHaveLength(1);
    expect(nodeChunks[0].id).toBe('chunk-0');
  });

  it('should list all files', () => {
    queries.insertFileWithChunks(
      {
        id: 'f1', name: 'a.txt', originalName: 'a.txt',
        size: 100, chunkSize: 256, chunkCount: 1,
        merkleRoot: 'mr1', erasureK: 4, erasureM: 2,
      },
      [{ id: 'c1', index: 0, size: 100, isParity: false }],
      [{ chunkId: 'c1', nodeId: 'sat-p0-0' }]
    );

    const files = queries.getAllFiles.all() as any[];
    expect(files).toHaveLength(1);
    expect(files[0].id).toBe('f1');
  });
});
