// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Relay Manager & DTN Buffer Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { planChunkFetch } from '../src/network/relay-manager.js';
import type { ChunkLocation } from '../src/network/relay-manager.js';
import { DtnBuffer } from '../src/network/dtn-buffer.js';
import { buildContactPlan } from '../src/network/contact-plan.js';
import { Constellation } from '../src/orbital/constellation.js';
import { DEFAULT_CONSTELLATION, ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER } from '../src/config.js';
import type { Contact } from '../../shared/types.js';

// ─── Relay Manager Tests ───

describe('Relay Manager', () => {
  const constellation = new Constellation(DEFAULT_CONSTELLATION);

  it('should classify chunks as direct, relay, or unreachable', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    // Place chunks on all 6 satellites
    const locations: ChunkLocation[] = constellation.satellites.map((sat, i) => ({
      chunkId: `chunk-${i}`,
      chunkIndex: i,
      nodeId: sat.id,
      isParity: i >= 4,
    }));

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      contacts,
      0,
      4 // need k=4 chunks
    );

    // Should have classified all chunks
    const totalClassified =
      result.stats.directCount + result.stats.relayCount + result.stats.unreachableCount;
    expect(totalClassified).toBe(6);

    // Should have at least some reachable chunks (direct + relay)
    expect(result.stats.totalReachable).toBeGreaterThan(0);
  });

  it('should prefer direct over relay in fetch order', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    const locations: ChunkLocation[] = constellation.satellites.map((sat, i) => ({
      chunkId: `chunk-${i}`,
      chunkIndex: i,
      nodeId: sat.id,
      isParity: i >= 4,
    }));

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      contacts,
      0,
      4
    );

    // Direct chunks should appear before relay chunks in fetch order
    let lastDirectIdx = -1;
    let firstRelayIdx = result.fetchOrder.length;

    result.fetchOrder.forEach((req, idx) => {
      if (req.method === 'direct') lastDirectIdx = idx;
      if (req.method === 'relay' && idx < firstRelayIdx) firstRelayIdx = idx;
    });

    if (lastDirectIdx >= 0 && firstRelayIdx < result.fetchOrder.length) {
      expect(lastDirectIdx).toBeLessThan(firstRelayIdx);
    }
  });

  it('should generate ROUTE and XFER events', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    const locations: ChunkLocation[] = constellation.satellites.map((sat, i) => ({
      chunkId: `chunk-${i}`,
      chunkIndex: i,
      nodeId: sat.id,
      isParity: i >= 4,
    }));

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      contacts,
      0,
      4
    );

    // Should have events
    expect(result.events.length).toBeGreaterThan(0);

    // Should have ROUTE events
    const routeEvents = result.events.filter((e) => e.type === 'ROUTE');
    expect(routeEvents.length).toBeGreaterThan(0);

    // Should have XFER events
    const xferEvents = result.events.filter((e) => e.type === 'XFER');
    expect(xferEvents.length).toBeGreaterThan(0);
  });

  it('should handle offline satellites as unreachable', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    // Take 2 sats offline
    constellation.satellites[0].goOffline();
    constellation.satellites[1].goOffline();

    const locations: ChunkLocation[] = [
      { chunkId: 'c0', chunkIndex: 0, nodeId: constellation.satellites[0].id, isParity: false },
      { chunkId: 'c1', chunkIndex: 1, nodeId: constellation.satellites[1].id, isParity: false },
    ];

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      contacts,
      0,
      2
    );

    // Both should be unreachable
    expect(result.stats.unreachableCount).toBe(2);

    // Restore
    constellation.satellites[0].goOnline();
    constellation.satellites[1].goOnline();
  });

  it('should limit fetch order to k chunks', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    const locations: ChunkLocation[] = constellation.satellites.map((sat, i) => ({
      chunkId: `chunk-${i}`,
      chunkIndex: i,
      nodeId: sat.id,
      isParity: i >= 4,
    }));

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      contacts,
      0,
      4 // only need 4
    );

    expect(result.fetchOrder.length).toBeLessThanOrEqual(4);
  });

  it('should generate DTN events for unreachable chunks', () => {
    // Use a restricted contact plan with no contacts
    const emptyContacts: Contact[] = [];

    const locations: ChunkLocation[] = [
      { chunkId: 'c0', chunkIndex: 0, nodeId: constellation.satellites[0].id, isParity: false },
    ];

    // All sats offline to force unreachable
    constellation.satellites[0].goOffline();

    const result = planChunkFetch(
      locations,
      constellation.groundStation,
      constellation.satellites,
      emptyContacts,
      0,
      1
    );

    const dtnEvents = result.events.filter((e) => e.type === 'DTN');
    expect(dtnEvents.length).toBe(1);

    constellation.satellites[0].goOnline();
  });
});

// ─── DTN Buffer Tests ───

describe('DtnBuffer', () => {
  it('should store and retrieve chunks', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1',
      chunkIndex: 0,
      nodeId: 'sat-a',
      destination: 'ground',
      bufferedAt: 100,
      ttl: 3600,
      priority: 0,
      eta: 200,
    });

    expect(buffer.size).toBe(1);
    expect(buffer.get('c1')).toBeDefined();
    expect(buffer.get('c1')!.nodeId).toBe('sat-a');
  });

  it('should remove delivered chunks', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1', chunkIndex: 0, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 100, ttl: 3600, priority: 0, eta: 200,
    });

    expect(buffer.remove('c1')).toBe(true);
    expect(buffer.size).toBe(0);
    expect(buffer.remove('c1')).toBe(false);
  });

  it('should get chunks by node', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1', chunkIndex: 0, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 100, ttl: 3600, priority: 0, eta: null,
    });
    buffer.store({
      chunkId: 'c2', chunkIndex: 1, nodeId: 'sat-b',
      destination: 'ground', bufferedAt: 100, ttl: 3600, priority: 0, eta: null,
    });
    buffer.store({
      chunkId: 'c3', chunkIndex: 2, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 100, ttl: 3600, priority: 0, eta: null,
    });

    const nodeA = buffer.getByNode('sat-a');
    expect(nodeA).toHaveLength(2);
    expect(nodeA.map((c) => c.chunkId).sort()).toEqual(['c1', 'c3']);
  });

  it('should expire old chunks', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1', chunkIndex: 0, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 100, ttl: 50, priority: 0, eta: null,
    });
    buffer.store({
      chunkId: 'c2', chunkIndex: 1, nodeId: 'sat-b',
      destination: 'ground', bufferedAt: 100, ttl: 3600, priority: 0, eta: null,
    });

    // At t=200, c1 (ttl=50, buffered at 100) should expire
    const expired = buffer.expireAt(200);
    expect(expired).toHaveLength(1);
    expect(expired[0].chunkId).toBe('c1');
    expect(buffer.size).toBe(1); // c2 remains
  });

  it('should detect deliverable chunks when contact opens', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1', chunkIndex: 0, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 0, ttl: 3600, priority: 0, eta: null,
    });

    const contacts: Contact[] = [
      {
        source: 'sat-a', dest: 'ground',
        tStart: 100, tEnd: 200,
        linkType: 'ground_sat', dataRateBps: 20_000_000,
      },
    ];

    // At t=50, contact not yet open
    const result1 = buffer.checkDeliverable(contacts, 50);
    expect(result1.delivered).toHaveLength(0);

    // At t=150, contact is open
    const result2 = buffer.checkDeliverable(contacts, 150);
    expect(result2.delivered).toHaveLength(1);
    expect(result2.delivered[0].chunkId).toBe('c1');
    expect(result2.events.length).toBeGreaterThan(0);
    expect(buffer.size).toBe(0);
  });

  it('should clear all chunks', () => {
    const buffer = new DtnBuffer();
    buffer.store({
      chunkId: 'c1', chunkIndex: 0, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 0, ttl: 3600, priority: 0, eta: null,
    });
    buffer.store({
      chunkId: 'c2', chunkIndex: 1, nodeId: 'sat-b',
      destination: 'ground', bufferedAt: 0, ttl: 3600, priority: 0, eta: null,
    });

    buffer.clear();
    expect(buffer.size).toBe(0);
  });

  it('should evict low-priority chunks when full', () => {
    const buffer = new DtnBuffer();
    // Fill up node sat-a with 20 chunks (max per node)
    for (let i = 0; i < 20; i++) {
      buffer.store({
        chunkId: `c${i}`, chunkIndex: i, nodeId: 'sat-a',
        destination: 'ground', bufferedAt: i, ttl: 3600, priority: 1, eta: null,
      });
    }

    expect(buffer.size).toBe(20);

    // Add one more with higher priority → should evict the oldest low-priority
    buffer.store({
      chunkId: 'c-new', chunkIndex: 20, nodeId: 'sat-a',
      destination: 'ground', bufferedAt: 20, ttl: 3600, priority: 2, eta: null,
    });

    expect(buffer.size).toBe(20);
    expect(buffer.get('c-new')).toBeDefined();
  });
});
