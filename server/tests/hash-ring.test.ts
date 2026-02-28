// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Consistent Hash Ring Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { ConsistentHashRing } from '../src/engine/hash-ring.js';

describe('ConsistentHashRing', () => {
  function makeRingWith6Sats(): ConsistentHashRing {
    const ring = new ConsistentHashRing(50); // fewer vnodes for test speed
    ring.addNode('sat-p0-0', 0);
    ring.addNode('sat-p0-1', 0);
    ring.addNode('sat-p0-2', 0);
    ring.addNode('sat-p1-0', 1);
    ring.addNode('sat-p1-1', 1);
    ring.addNode('sat-p1-2', 1);
    return ring;
  }

  it('should return null for empty ring', () => {
    const ring = new ConsistentHashRing();
    expect(ring.getNode('anything')).toBeNull();
  });

  it('should return a node after adding one', () => {
    const ring = new ConsistentHashRing();
    ring.addNode('sat-1', 0);
    expect(ring.getNode('some-key')).toBe('sat-1');
  });

  it('should return consistent results for same key', () => {
    const ring = makeRingWith6Sats();
    const a = ring.getNode('chunk-hash-abc123');
    const b = ring.getNode('chunk-hash-abc123');
    expect(a).toBe(b);
  });

  it('should distribute keys across multiple nodes', () => {
    const ring = makeRingWith6Sats();
    const nodes = new Set<string>();

    // Hash many keys, should hit multiple nodes
    for (let i = 0; i < 100; i++) {
      const node = ring.getNode(`key-${i}`);
      if (node) nodes.add(node);
    }

    // Should hit at least 4 of 6 nodes with 100 random keys
    expect(nodes.size).toBeGreaterThanOrEqual(4);
  });

  it('getNodes should return requested count of distinct nodes', () => {
    const ring = makeRingWith6Sats();
    const nodes = ring.getNodes('test-key', 6);

    expect(nodes).toHaveLength(6);
    // All should be unique
    expect(new Set(nodes).size).toBe(6);
  });

  it('getNodes should prefer plane diversity', () => {
    const ring = makeRingWith6Sats();
    const nodes = ring.getNodes('diversity-test', 2);

    expect(nodes).toHaveLength(2);
    // First 2 nodes should be from different planes
    const plane0 = ['sat-p0-0', 'sat-p0-1', 'sat-p0-2'];
    const plane1 = ['sat-p1-0', 'sat-p1-1', 'sat-p1-2'];

    const fromPlane0 = nodes.filter((n) => plane0.includes(n)).length;
    const fromPlane1 = nodes.filter((n) => plane1.includes(n)).length;

    // Should have 1 from each plane
    expect(fromPlane0).toBe(1);
    expect(fromPlane1).toBe(1);
  });

  it('getNodes should not exceed available unique nodes', () => {
    const ring = makeRingWith6Sats();
    const nodes = ring.getNodes('test', 10); // ask for more than available
    expect(nodes.length).toBeLessThanOrEqual(6);
  });

  it('removeNode should work and not affect other assignments', () => {
    const ring = makeRingWith6Sats();

    // Record assignments before removal
    const beforeAssignments = new Map<string, string>();
    for (let i = 0; i < 50; i++) {
      const key = `key-${i}`;
      beforeAssignments.set(key, ring.getNode(key)!);
    }

    // Remove one node
    ring.removeNode('sat-p0-1');

    // Check: keys NOT assigned to removed node should keep same assignment
    let unchanged = 0;
    let reassigned = 0;
    for (const [key, oldNode] of beforeAssignments) {
      const newNode = ring.getNode(key)!;
      if (oldNode === 'sat-p0-1') {
        // These MUST be reassigned
        expect(newNode).not.toBe('sat-p0-1');
        reassigned++;
      } else if (newNode === oldNode) {
        unchanged++;
      }
    }

    // Most keys not on removed node should stay unchanged
    // (consistent hashing property: ~1/N keys move)
    expect(unchanged).toBeGreaterThan(0);
  });

  it('should expose node count correctly', () => {
    const ring = new ConsistentHashRing();
    expect(ring.nodeCount).toBe(0);

    ring.addNode('a', 0);
    expect(ring.nodeCount).toBe(1);

    ring.addNode('b', 1);
    expect(ring.nodeCount).toBe(2);

    ring.removeNode('a');
    expect(ring.nodeCount).toBe(1);
  });

  it('getPosition should be deterministic', () => {
    const ring = new ConsistentHashRing();
    const p1 = ring.getPosition('test-key');
    const p2 = ring.getPosition('test-key');
    expect(p1).toBe(p2);
    expect(typeof p1).toBe('number');
  });
});
