// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Database Seeding
// Seeds the default constellation into the database.
// ═══════════════════════════════════════════════════════════════

import type Database from 'better-sqlite3';
import { createQueries } from './queries.js';
import { DEFAULT_CONSTELLATION } from '../config.js';
import { STORAGE_ROOT } from '../config.js';
import fs from 'fs';
import path from 'path';

/**
 * Seed the database with the default constellation.
 * Also creates storage directories for each satellite.
 */
export function seedConstellation(db: Database.Database): void {
  const queries = createQueries(db);

  // Check if nodes already exist
  const existing = queries.getAllNodes.all();
  if (existing.length > 0) return;

  // Seed satellite nodes
  queries.seedNodes(DEFAULT_CONSTELLATION.satellites);

  // Create storage directories
  for (const sat of DEFAULT_CONSTELLATION.satellites) {
    const dir = path.join(STORAGE_ROOT, sat.id, 'chunks');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  console.log(`Seeded ${DEFAULT_CONSTELLATION.satellites.length} satellites`);
}
