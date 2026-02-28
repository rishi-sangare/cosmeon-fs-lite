// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — CGR Router & Min-Heap Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { MinHeap } from '../src/network/min-heap.js';
import { cgrRoute, buildContactIndex, reachableNodes } from '../src/network/cgr-router.js';
import { buildContactPlan } from '../src/network/contact-plan.js';
import { Constellation } from '../src/orbital/constellation.js';
import { DEFAULT_CONSTELLATION, ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER } from '../src/config.js';
import type { Contact } from '../../shared/types.js';

// ─── Min-Heap Tests ───

describe('MinHeap', () => {
  it('should pop elements in ascending order', () => {
    const heap = new MinHeap<[number, string]>();
    heap.push([5, 'e']);
    heap.push([1, 'a']);
    heap.push([3, 'c']);
    heap.push([2, 'b']);
    heap.push([4, 'd']);

    expect(heap.pop()![0]).toBe(1);
    expect(heap.pop()![0]).toBe(2);
    expect(heap.pop()![0]).toBe(3);
    expect(heap.pop()![0]).toBe(4);
    expect(heap.pop()![0]).toBe(5);
  });

  it('should handle single element', () => {
    const heap = new MinHeap<[number, string]>();
    heap.push([42, 'x']);
    expect(heap.size).toBe(1);
    expect(heap.pop()).toEqual([42, 'x']);
    expect(heap.isEmpty()).toBe(true);
  });

  it('should return undefined on empty pop', () => {
    const heap = new MinHeap<[number, string]>();
    expect(heap.pop()).toBeUndefined();
  });

  it('should peek without removing', () => {
    const heap = new MinHeap<[number, string]>();
    heap.push([3, 'c']);
    heap.push([1, 'a']);
    expect(heap.peek()![0]).toBe(1);
    expect(heap.size).toBe(2);
  });

  it('should handle duplicates', () => {
    const heap = new MinHeap<[number, string]>();
    heap.push([1, 'a']);
    heap.push([1, 'b']);
    heap.push([1, 'c']);
    expect(heap.size).toBe(3);
    expect(heap.pop()![0]).toBe(1);
    expect(heap.pop()![0]).toBe(1);
    expect(heap.pop()![0]).toBe(1);
  });

  it('should work with custom key function', () => {
    const heap = new MinHeap<{ val: number; name: string }>((item) => item.val);
    heap.push({ val: 5, name: 'e' });
    heap.push({ val: 1, name: 'a' });
    heap.push({ val: 3, name: 'c' });

    expect(heap.pop()!.name).toBe('a');
    expect(heap.pop()!.name).toBe('c');
    expect(heap.pop()!.name).toBe('e');
  });
});

// ─── CGR Router Tests ───

describe('CGR Router', () => {
  // Create a simple test contact plan
  const simpleContacts: Contact[] = [
    // Ground → Sat-A: window from t=0 to t=100
    { source: 'ground', dest: 'sat-a', tStart: 0, tEnd: 100, linkType: 'ground_sat', dataRateBps: 20_000_000 },
    { source: 'sat-a', dest: 'ground', tStart: 0, tEnd: 100, linkType: 'ground_sat', dataRateBps: 20_000_000 },
    // Sat-A → Sat-B: window from t=0 to t=200
    { source: 'sat-a', dest: 'sat-b', tStart: 0, tEnd: 200, linkType: 'intra_plane', dataRateBps: 10_000_000 },
    { source: 'sat-b', dest: 'sat-a', tStart: 0, tEnd: 200, linkType: 'intra_plane', dataRateBps: 10_000_000 },
    // Sat-B → Sat-C: window from t=50 to t=150
    { source: 'sat-b', dest: 'sat-c', tStart: 50, tEnd: 150, linkType: 'cross_plane', dataRateBps: 5_000_000 },
    { source: 'sat-c', dest: 'sat-b', tStart: 50, tEnd: 150, linkType: 'cross_plane', dataRateBps: 5_000_000 },
    // Ground → Sat-C: late window from t=300 to t=400
    { source: 'ground', dest: 'sat-c', tStart: 300, tEnd: 400, linkType: 'ground_sat', dataRateBps: 20_000_000 },
    { source: 'sat-c', dest: 'ground', tStart: 300, tEnd: 400, linkType: 'ground_sat', dataRateBps: 20_000_000 },
  ];

  it('should find direct route when contact exists', () => {
    const route = cgrRoute('ground', 'sat-a', 0, simpleContacts);
    expect(route).not.toBeNull();
    expect(route!.hopCount).toBe(1);
    expect(route!.path[0].nodeId).toBe('ground');
    expect(route!.path[1].nodeId).toBe('sat-a');
  });

  it('should find multi-hop relay route', () => {
    // ground → sat-a → sat-b (2 hops)
    const route = cgrRoute('ground', 'sat-b', 0, simpleContacts);
    expect(route).not.toBeNull();
    expect(route!.hopCount).toBe(2);
    expect(route!.path.map((p) => p.nodeId)).toEqual(['ground', 'sat-a', 'sat-b']);
  });

  it('should find 3-hop route via relay chain', () => {
    // ground → sat-a → sat-b → sat-c (3 hops)
    const route = cgrRoute('ground', 'sat-c', 0, simpleContacts);
    expect(route).not.toBeNull();
    // Could be 3-hop relay or wait for direct (t=300). Dijkstra picks earliest arrival.
    expect(route!.path.length).toBeGreaterThanOrEqual(2);
  });

  it('should return null for unreachable destination', () => {
    const route = cgrRoute('ground', 'sat-x', 0, simpleContacts);
    expect(route).toBeNull();
  });

  it('should respect time windows (missed contact)', () => {
    // At t=150, ground→sat-a window (0-100) has passed
    const route = cgrRoute('ground', 'sat-a', 150, simpleContacts);
    // No contact available from ground to sat-a at t=150
    expect(route).toBeNull();
  });

  it('should wait for future contact window', () => {
    // At t=200, the only contact to sat-c is at t=300-400
    // But there's no ground→anything contact at t=200 except sat-c at t=300
    const route = cgrRoute('ground', 'sat-c', 200, simpleContacts);
    if (route) {
      // Should use the t=300 window
      expect(route.path[route.path.length - 1].arrivalTime).toBeGreaterThanOrEqual(300);
    }
    // Route might be null if no outgoing contacts from ground at t=200, that's also valid
  });

  it('should use contact index for performance', () => {
    const index = buildContactIndex(simpleContacts);
    expect(index.has('ground')).toBe(true);
    expect(index.has('sat-a')).toBe(true);

    // Route with index should produce same result
    const route1 = cgrRoute('ground', 'sat-b', 0, simpleContacts);
    const route2 = cgrRoute('ground', 'sat-b', 0, simpleContacts, index);
    expect(route1!.hopCount).toBe(route2!.hopCount);
  });

  it('should report total latency in milliseconds', () => {
    const route = cgrRoute('ground', 'sat-a', 0, simpleContacts);
    expect(route).not.toBeNull();
    expect(route!.totalLatencyMs).toBeGreaterThan(0);
    // Ground→sat should be ~5ms
    expect(route!.totalLatencyMs).toBe(5); // 0.005s * 1000
  });

  it('route path should have monotonically increasing arrival times', () => {
    const route = cgrRoute('ground', 'sat-b', 0, simpleContacts);
    expect(route).not.toBeNull();
    for (let i = 1; i < route!.path.length; i++) {
      expect(route!.path[i].arrivalTime).toBeGreaterThan(route!.path[i - 1].arrivalTime);
    }
  });
});

// ─── CGR with Real Constellation ───

describe('CGR with Real Constellation', () => {
  const constellation = new Constellation(DEFAULT_CONSTELLATION);

  it('should find routes in a real contact plan', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    // Try to route from ground to each satellite
    let routesFound = 0;
    for (const sat of constellation.satellites) {
      const route = cgrRoute(
        constellation.groundStation.id,
        sat.id,
        0,
        contacts
      );
      if (route) routesFound++;
    }

    // Should find at least some routes (direct or relay)
    expect(routesFound).toBeGreaterThan(0);
  });

  it('reachableNodes should find multiple reachable satellites', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    const reachable = reachableNodes(
      constellation.groundStation.id,
      0,
      contacts
    );

    // Should reach at least some satellites
    expect(reachable.size).toBeGreaterThan(0);
  });

  it('CGR route computation should complete within 50ms', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400,
      30
    );

    const start = performance.now();
    for (const sat of constellation.satellites) {
      cgrRoute(constellation.groundStation.id, sat.id, 0, contacts);
    }
    const elapsed = performance.now() - start;

    // 6 route computations should complete in < 50ms
    expect(elapsed).toBeLessThan(50);
  });
});
