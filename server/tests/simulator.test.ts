// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Simulator & Scenario Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runSimulation } from '../src/simulation/simulator.js';
import { getScenario, listScenarios, SCENARIOS } from '../src/simulation/scenarios.js';
import { getDatabase, closeDatabase, resetDatabase } from '../src/db/database.js';
import { createQueries } from '../src/db/queries.js';
import { seedConstellation } from '../src/db/seed.js';
import { uploadFile, downloadFile } from '../src/engine/pipeline.js';
import { DEFAULT_CONSTELLATION, STORAGE_ROOT } from '../src/config.js';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

const TEST_STORAGE = './data/test-sim-storage/nodes';

/** Create unique file content for each test to avoid SHA-256 collisions */
function uniqueTestFile(prefix: string): Buffer {
  return Buffer.from(`${prefix}-${randomUUID()}-${Date.now()}`);
}

describe('Scenarios', () => {
  it('should have 7 preset scenarios', () => {
    const scenarios = listScenarios();
    expect(scenarios).toHaveLength(7);
  });

  it('should retrieve scenarios by ID', () => {
    expect(getScenario('golden_path')).toBeDefined();
    expect(getScenario('solar_flare')).toBeDefined();
    expect(getScenario('cascade_failure')).toBeDefined();
    expect(getScenario('partial_eclipse')).toBeDefined();
    expect(getScenario('orbital_shift')).toBeDefined();
    expect(getScenario('data_mule')).toBeDefined();
    expect(getScenario('satellite_recovery')).toBeDefined();
  });

  it('satellite_recovery should have isRecovery flag and no failures', () => {
    const scenario = getScenario('satellite_recovery')!;
    expect(scenario.isRecovery).toBe(true);
    expect(scenario.failures).toHaveLength(0);
  });

  it('should return undefined for unknown scenario', () => {
    expect(getScenario('does_not_exist')).toBeUndefined();
  });

  it('golden_path should have no failures', () => {
    const scenario = getScenario('golden_path')!;
    expect(scenario.failures).toHaveLength(0);
  });

  it('cascade_failure should have 2 failure events', () => {
    const scenario = getScenario('cascade_failure')!;
    expect(scenario.failures).toHaveLength(2);
    expect(scenario.failures[0].ts).toBeLessThan(scenario.failures[1].ts);
  });
});

describe('Simulator', () => {
  beforeEach(() => {
    // Reset the DB data for fresh tests (keeps schema)
    const db = getDatabase();
    resetDatabase(db);
  });

  it('should run golden_path scenario without errors', () => {
    const scenario = getScenario('golden_path')!;
    const testFile = uniqueTestFile('golden-path');

    const result = runSimulation(scenario, testFile, 'test.txt');

    expect(result.scenarioId).toBe('golden_path');
    expect(result.fileId).not.toBeNull();
    expect(result.events.length).toBeGreaterThan(0);
    expect(result.stats.totalEvents).toBeGreaterThan(0);
    expect(result.stats.uploadEvents).toBeGreaterThan(0);
    expect(result.stats.impactEvents).toBe(0); // golden path = no failures
    expect(result.durationMs).toBeLessThan(5000);
  });

  it('should run solar_flare scenario with IMPACT events', () => {
    const scenario = getScenario('solar_flare')!;
    const testFile = uniqueTestFile('solar-flare');

    const result = runSimulation(scenario, testFile, 'solar-test.txt');

    expect(result.stats.impactEvents).toBeGreaterThan(0);

    // Should have IMPACT events
    const impacts = result.events.filter((e) => e.type === 'IMPACT');
    expect(impacts.length).toBeGreaterThan(0);

    // Should have DAMAGE events
    const damages = result.events.filter((e) => e.type === 'DAMAGE');
    expect(damages.length).toBeGreaterThan(0);
  });

  it('should run cascade_failure with progressive failures', () => {
    const scenario = getScenario('cascade_failure')!;
    const testFile = uniqueTestFile('cascade');

    const result = runSimulation(scenario, testFile, 'cascade-test.txt');

    // Should have 2 IMPACT events (one at t=600, one at t=900)
    const impacts = result.events.filter((e) => e.type === 'IMPACT');
    expect(impacts.length).toBe(2);
  });

  it('should run without a file (dry run)', () => {
    const scenario = getScenario('golden_path')!;
    const result = runSimulation(scenario);

    expect(result.fileId).toBeNull();
    expect(result.events).toHaveLength(0);
    expect(result.stats.uploadEvents).toBe(0);
  });

  it('should complete simulation within 1 second', () => {
    const scenario = getScenario('golden_path')!;
    const testFile = uniqueTestFile('perf-test');

    const start = performance.now();
    const result = runSimulation(scenario, testFile, 'perf-test.bin');
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(1000);
    expect(result.durationMs).toBeLessThan(1000);
  });

  it('data_mule scenario should have IMPACT events at t=0', () => {
    const scenario = getScenario('data_mule')!;
    const testFile = uniqueTestFile('data-mule');

    const result = runSimulation(scenario, testFile, 'mule-test.txt');

    const impacts = result.events.filter((e) => e.type === 'IMPACT');
    expect(impacts.length).toBeGreaterThan(0);
    // First IMPACT should be at t=0
    const firstImpact = impacts[0] as any;
    expect(firstImpact.ts).toBe(0);
  });

  it('satellite recovery: upload → 3 offline → fail → recover 1 → download succeeds', () => {
    const db = getDatabase();
    seedConstellation(db);
    const queries = createQueries(db);
    const testFile = uniqueTestFile('recovery-test');

    // 1. Upload with all 6 online — shards spread across all sats
    const uploadResult = uploadFile(
      testFile,
      'recovery-test.txt',
      DEFAULT_CONSTELLATION.satellites,
      queries,
      STORAGE_ROOT
    );
    expect(uploadResult.fileId).toBeDefined();

    // 2. Take 3 sats offline (same as data_mule)
    const offlineSats = ['sat-p0-1', 'sat-p0-2', 'sat-p1-2'];
    for (const satId of offlineSats) {
      queries.updateNodeStatus.run('offline', satId);
    }

    // 3. Download should fail — only 3 of 6 shards available, need k=4
    expect(() => {
      downloadFile(uploadResult.fileId, queries, STORAGE_ROOT);
    }).toThrow();

    // 4. Recover 1 random offline sat
    const allNodes = queries.getAllNodes.all() as { id: string; status: string }[];
    const stillOffline = allNodes.filter(n => n.status === 'offline');
    expect(stillOffline.length).toBe(3);

    const recoveredSat = stillOffline[0];
    queries.updateNodeStatus.run('online', recoveredSat.id);

    // 5. Download should now succeed — 4 shards available = k, erasure coding recovers the rest
    const dlResult = downloadFile(uploadResult.fileId, queries, STORAGE_ROOT);
    expect(dlResult.buffer).toEqual(testFile);

    // Verify erasure decode was used (ENCODE event with variant='decode')
    const decodeEvents = dlResult.events.filter(
      (e: any) => e.type === 'ENCODE' && e.variant === 'decode'
    );
    expect(decodeEvents.length).toBeGreaterThan(0);
  });
});
