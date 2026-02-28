// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Prepared SQL Queries
// All database operations in one place.
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';
import type { SatelliteConfig, FileMetadata, ChunkInfo } from '../../../shared/types.js';

export function createQueries(db: Database.Database) {
  // --- Node queries ---

  const insertNode = db.prepare(`
    INSERT OR REPLACE INTO nodes (id, name, orbital_plane, orbital_phase, orbital_radius, orbital_inclination, orbital_period, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const getNode = db.prepare(`SELECT * FROM nodes WHERE id = ?`);
  const getAllNodes = db.prepare(`SELECT * FROM nodes`);
  const getOnlineNodes = db.prepare(`SELECT * FROM nodes WHERE status = 'online'`);

  const updateNodeStatus = db.prepare(`
    UPDATE nodes SET status = ? WHERE id = ?
  `);

  const resetAllNodesOnline = db.prepare(`
    UPDATE nodes SET status = 'online'
  `);

  // --- File queries ---

  const insertFile = db.prepare(`
    INSERT INTO files (id, name, original_name, size, chunk_size, chunk_count, merkle_root, erasure_k, erasure_m, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const getFile = db.prepare(`SELECT * FROM files WHERE id = ?`);
  const getAllFiles = db.prepare(`SELECT * FROM files ORDER BY created_at DESC`);
  const deleteFile = db.prepare(`DELETE FROM files WHERE id = ?`);

  // --- Chunk queries ---

  const insertChunk = db.prepare(`
    INSERT INTO chunks (id, file_id, chunk_index, size, is_parity)
    VALUES (?, ?, ?, ?, ?)
  `);

  const getChunksByFile = db.prepare(`
    SELECT * FROM chunks WHERE file_id = ? ORDER BY chunk_index
  `);

  const getChunk = db.prepare(`SELECT * FROM chunks WHERE id = ?`);

  // --- Chunk location queries ---

  const insertChunkLocation = db.prepare(`
    INSERT OR REPLACE INTO chunk_locations (chunk_id, node_id)
    VALUES (?, ?)
  `);

  const getChunkLocations = db.prepare(`
    SELECT cl.*, c.chunk_index, c.is_parity, c.file_id
    FROM chunk_locations cl
    JOIN chunks c ON cl.chunk_id = c.id
    WHERE c.file_id = ?
    ORDER BY c.chunk_index
  `);

  const getChunksByNode = db.prepare(`
    SELECT c.*, cl.stored_at
    FROM chunks c
    JOIN chunk_locations cl ON c.id = cl.chunk_id
    WHERE cl.node_id = ?
  `);

  const getLocationForChunk = db.prepare(`
    SELECT node_id FROM chunk_locations WHERE chunk_id = ?
  `);

  const deleteChunkLocationsForNode = db.prepare(`
    DELETE FROM chunk_locations WHERE node_id = ?
  `);

  // --- Contact plan queries ---

  const insertContact = db.prepare(`
    INSERT INTO contact_plan (source_id, dest_id, t_start, t_end, link_type, data_rate_bps)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const clearContactPlan = db.prepare(`DELETE FROM contact_plan`);

  const getContactsFrom = db.prepare(`
    SELECT * FROM contact_plan WHERE source_id = ? AND t_end >= ? ORDER BY t_start
  `);

  const getAllContacts = db.prepare(`SELECT * FROM contact_plan ORDER BY t_start`);

  // --- ISL link queries ---

  const upsertISLLink = db.prepare(`
    INSERT OR REPLACE INTO isl_links (sat_a, sat_b, link_type, active, distance_km, latency_ms)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const clearISLLinks = db.prepare(`DELETE FROM isl_links`);
  const getActiveISLLinks = db.prepare(`SELECT * FROM isl_links WHERE active = 1`);

  // --- Transactions ---

  const insertFileWithChunks = db.transaction(
    (
      file: {
        id: string;
        name: string;
        originalName: string;
        size: number;
        chunkSize: number;
        chunkCount: number;
        merkleRoot: string;
        erasureK: number;
        erasureM: number;
      },
      chunks: { id: string; index: number; size: number; isParity: boolean }[],
      locations: { chunkId: string; nodeId: string }[]
    ) => {
      insertFile.run(
        file.id,
        file.name,
        file.originalName,
        file.size,
        file.chunkSize,
        file.chunkCount,
        file.merkleRoot,
        file.erasureK,
        file.erasureM,
        'complete'
      );

      for (const chunk of chunks) {
        insertChunk.run(chunk.id, file.id, chunk.index, chunk.size, chunk.isParity ? 1 : 0);
      }

      for (const loc of locations) {
        insertChunkLocation.run(loc.chunkId, loc.nodeId);
      }
    }
  );

  const seedNodes = db.transaction((satellites: SatelliteConfig[]) => {
    for (const sat of satellites) {
      insertNode.run(
        sat.id,
        sat.name,
        sat.orbital.plane,
        sat.orbital.phase,
        sat.orbital.radius,
        sat.orbital.inclination,
        sat.orbital.period,
        sat.status
      );
    }
  });

  return {
    // Nodes
    insertNode,
    getNode,
    getAllNodes,
    getOnlineNodes,
    updateNodeStatus,
    resetAllNodesOnline,
    seedNodes,
    // Files
    insertFile,
    getFile,
    getAllFiles,
    deleteFile,
    // Chunks
    insertChunk,
    getChunksByFile,
    getChunk,
    // Chunk locations
    insertChunkLocation,
    getChunkLocations,
    getChunksByNode,
    getLocationForChunk,
    deleteChunkLocationsForNode,
    // Contact plan
    insertContact,
    clearContactPlan,
    getContactsFrom,
    getAllContacts,
    // ISL links
    upsertISLLink,
    clearISLLinks,
    getActiveISLLinks,
    // Transactions
    insertFileWithChunks,
  };
}

export type Queries = ReturnType<typeof createQueries>;
