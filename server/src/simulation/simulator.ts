// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Simulation Orchestrator
// Runs a full scenario: upload + failure injection + download
// and produces a time-ordered event stream.
// ═══════════════════════════════════════════════════════════════

import type { CosmeonEvent, ScenarioConfig, ImpactEvent, DamageEvent, RecoveryEvent } from '../../../shared/types.js';
import { Constellation } from '../orbital/constellation.js';
import { buildContactPlan } from '../network/contact-plan.js';
import { computeISLTopology } from '../network/isl-topology.js';
import { planChunkFetch, type ChunkLocation } from '../network/relay-manager.js';
import { uploadFile, downloadFile } from '../engine/pipeline.js';
import { getDatabase } from '../db/database.js';
import { createQueries, type Queries } from '../db/queries.js';
import { seedConstellation } from '../db/seed.js';
import {
  DEFAULT_CONSTELLATION,
  ISL_MAX_RANGE_KM,
  ISL_INTRA_MULTIPLIER,
  STORAGE_ROOT,
} from '../config.js';

export interface SimulationResult {
  events: CosmeonEvent[];
  fileId: string | null;
  scenarioId: string;
  durationMs: number;
  stats: {
    totalEvents: number;
    uploadEvents: number;
    impactEvents: number;
    downloadEvents: number;
  };
}

/**
 * Run a full simulation scenario.
 *
 * 1. Initialize constellation
 * 2. Upload file (if provided)
 * 3. Apply scenario failures at their timestamps
 * 4. Attempt download (with relay/DTN if needed)
 * 5. Return full event stream
 */
export function runSimulation(
  scenario: ScenarioConfig,
  fileBuffer?: Buffer,
  fileName?: string
): SimulationResult {
  const startTime = performance.now();
  const events: CosmeonEvent[] = [];
  let fileId: string | null = null;

  // Initialize
  const constellation = new Constellation(DEFAULT_CONSTELLATION);
  const db = getDatabase();
  seedConstellation(db);
  const queries = createQueries(db);

  // Build contact plan
  const contacts = buildContactPlan(
    constellation.satellites,
    constellation.groundStation,
    ISL_MAX_RANGE_KM,
    ISL_INTRA_MULTIPLIER
  );

  let uploadEventCount = 0;

  // Upload file if provided
  if (fileBuffer && fileName) {
    const uploadResult = uploadFile(
      fileBuffer,
      fileName,
      DEFAULT_CONSTELLATION.satellites,
      queries,
      STORAGE_ROOT
    );
    fileId = uploadResult.fileId;
    events.push(...uploadResult.events);
    uploadEventCount = uploadResult.events.length;
  }

  // Apply scenario failures
  let impactEventCount = 0;
  for (const failure of scenario.failures) {
    const impactEvent: ImpactEvent = {
      type: 'IMPACT',
      ts: failure.ts,
      event: failure.event,
      affectedSats: failure.affectedSats,
      description: failure.description,
    };
    events.push(impactEvent);
    impactEventCount++;

    // Actually take satellites offline
    constellation.failSatellites(failure.affectedSats);

    // Update DB status
    for (const satId of failure.affectedSats) {
      queries.updateNodeStatus.run('offline', satId);
    }

    // Compute damage for each affected satellite
    for (const satId of failure.affectedSats) {
      const chunks = queries.getChunksByNode.all(satId) as any[];
      const damageEvent: DamageEvent = {
        type: 'DAMAGE',
        ts: failure.ts + 1,
        sat: satId,
        chunksLost: chunks.length,
        chunksRecoverable: chunks.length, // with erasure coding, all are recoverable if k chunks survive
      };
      events.push(damageEvent);
      impactEventCount++;
    }
  }

  // Apply modifications (orbital shifts, recoveries)
  if (scenario.modifications) {
    for (const mod of scenario.modifications) {
      if (mod.newStatus) {
        const sat = constellation.getSatellite(mod.sat);
        if (sat) {
          if (mod.newStatus === 'offline') {
            sat.goOffline();
          } else {
            sat.goOnline();
            const recoveryEvent: RecoveryEvent = {
              type: 'RECOVERY',
              ts: mod.ts,
              recoveredSat: mod.sat,
              description: `${mod.sat} has been recovered`,
            };
            events.push(recoveryEvent);
            impactEventCount++;
          }
          queries.updateNodeStatus.run(mod.newStatus, mod.sat);
        }
      }
    }
  }

  // Attempt download if a file was uploaded
  let downloadEventCount = 0;
  if (fileId) {
    try {
      // Get chunk locations for relay planning
      const locations = queries.getChunkLocations.all(fileId) as any[];
      const chunkLocations: ChunkLocation[] = locations.map((loc: any) => ({
        chunkId: loc.chunk_id,
        chunkIndex: loc.chunk_index,
        nodeId: loc.node_id,
        isParity: loc.is_parity === 1,
      }));

      // Plan fetch with relay awareness
      const file = queries.getFile.get(fileId) as any;
      // Compute next timestamp after all existing events so download events
      // share the same sequential timeline as upload/impact events.
      const nextTs = events.length > 0
        ? Math.max(...events.map(e => e.ts)) + 1
        : 0;

      const fetchResult = planChunkFetch(
        chunkLocations,
        constellation.groundStation,
        constellation.satellites,
        contacts,
        scenario.failures.length > 0 ? scenario.failures[0].ts + 10 : 0,
        file?.erasure_k ?? 4,
        nextTs
      );
      events.push(...fetchResult.events);
      downloadEventCount += fetchResult.events.length;

      // Actual download (with erasure recovery if needed)
      const dlResult = downloadFile(fileId, queries, STORAGE_ROOT);
      events.push(...dlResult.events);
      downloadEventCount += dlResult.events.length;
    } catch (_err) {
      // Download may fail if too many sats offline — that's part of the simulation
    }
  }

  const durationMs = performance.now() - startTime;

  return {
    events,
    fileId,
    scenarioId: scenario.id,
    durationMs,
    stats: {
      totalEvents: events.length,
      uploadEvents: uploadEventCount,
      impactEvents: impactEventCount,
      downloadEvents: downloadEventCount,
    },
  };
}
