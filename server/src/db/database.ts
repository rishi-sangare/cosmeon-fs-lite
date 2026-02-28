// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — SQLite Database
// Initializes schema and provides the connection singleton.
// ═══════════════════════════════════════════════════════════════

import Database from 'better-sqlite3';
import { DB_PATH } from '../config.js';
import path from 'path';
import fs from 'fs';

let db: Database.Database | null = null;

const SCHEMA = `
-- Satellite nodes
CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    orbital_plane INTEGER NOT NULL,
    orbital_phase REAL NOT NULL,
    orbital_radius REAL NOT NULL,
    orbital_inclination REAL NOT NULL,
    orbital_period REAL DEFAULT 5400,
    status TEXT DEFAULT 'online',
    storage_capacity INTEGER DEFAULT 104857600,
    storage_used INTEGER DEFAULT 0
);

-- Uploaded files
CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    size INTEGER NOT NULL,
    chunk_size INTEGER DEFAULT 262144,
    chunk_count INTEGER NOT NULL,
    merkle_root TEXT NOT NULL,
    erasure_k INTEGER NOT NULL,
    erasure_m INTEGER NOT NULL,
    status TEXT DEFAULT 'complete',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Individual chunks (data + parity)
CREATE TABLE IF NOT EXISTS chunks (
    id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    size INTEGER NOT NULL,
    is_parity BOOLEAN DEFAULT FALSE,
    UNIQUE(file_id, chunk_index)
);

-- Where chunks are stored (chunk → satellite mapping)
CREATE TABLE IF NOT EXISTS chunk_locations (
    chunk_id TEXT NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
    node_id TEXT NOT NULL REFERENCES nodes(id),
    stored_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    verified_at DATETIME,
    PRIMARY KEY (chunk_id, node_id)
);

-- ISL link state (recomputed per simulation tick)
CREATE TABLE IF NOT EXISTS isl_links (
    sat_a TEXT NOT NULL REFERENCES nodes(id),
    sat_b TEXT NOT NULL REFERENCES nodes(id),
    link_type TEXT NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    distance_km REAL,
    latency_ms REAL,
    PRIMARY KEY (sat_a, sat_b)
);

-- Pre-computed contact windows
CREATE TABLE IF NOT EXISTS contact_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT NOT NULL,
    dest_id TEXT NOT NULL,
    t_start REAL NOT NULL,
    t_end REAL NOT NULL,
    link_type TEXT NOT NULL,
    data_rate_bps REAL DEFAULT 10000000
);

-- Relay operations in progress
CREATE TABLE IF NOT EXISTS relay_requests (
    id TEXT PRIMARY KEY,
    chunk_id TEXT NOT NULL,
    file_id TEXT NOT NULL,
    path TEXT NOT NULL,
    current_hop INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    initiated_at REAL,
    estimated_arrival REAL
);

-- DTN store-and-forward buffer
CREATE TABLE IF NOT EXISTS forward_buffer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id TEXT NOT NULL,
    chunk_id TEXT NOT NULL,
    destination TEXT NOT NULL,
    next_hop TEXT,
    buffered_at REAL NOT NULL,
    ttl REAL DEFAULT 3600,
    priority INTEGER DEFAULT 0
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_chunks_file ON chunks(file_id);
CREATE INDEX IF NOT EXISTS idx_locations_node ON chunk_locations(node_id);
CREATE INDEX IF NOT EXISTS idx_locations_chunk ON chunk_locations(chunk_id);
CREATE INDEX IF NOT EXISTS idx_contact_source ON contact_plan(source_id, t_start);
CREATE INDEX IF NOT EXISTS idx_contact_dest ON contact_plan(dest_id, t_start);
CREATE INDEX IF NOT EXISTS idx_forward_node ON forward_buffer(node_id);
`;

/**
 * Get or create the database connection.
 * Optionally pass a custom path (useful for tests).
 */
export function getDatabase(customPath?: string): Database.Database {
  if (db && !customPath) return db;

  const dbPath = customPath || DB_PATH;

  // Ensure directory exists
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const instance = new Database(dbPath);

  // Enable WAL mode for better concurrent performance
  instance.pragma('journal_mode = WAL');
  instance.pragma('foreign_keys = ON');

  // Run schema
  instance.exec(SCHEMA);

  if (!customPath) {
    db = instance;
  }

  return instance;
}

/**
 * Close the database connection.
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * Reset database (drop all data, keep schema). For tests.
 */
export function resetDatabase(instance: Database.Database): void {
  instance.exec(`
    DELETE FROM forward_buffer;
    DELETE FROM relay_requests;
    DELETE FROM contact_plan;
    DELETE FROM isl_links;
    DELETE FROM chunk_locations;
    DELETE FROM chunks;
    DELETE FROM files;
    DELETE FROM nodes;
  `);
}
