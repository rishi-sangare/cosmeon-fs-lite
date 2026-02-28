// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Chunk Placement Engine
// Assigns erasure-coded shards to satellites via consistent
// hashing with orbital-plane awareness.
// ═══════════════════════════════════════════════════════════════

import { ConsistentHashRing } from './hash-ring.js';
import type { PlaceEvent, SatelliteConfig } from '../../../shared/types.js';

export interface PlacementResult {
  /** Map of chunkIndex → nodeId */
  assignments: Map<number, string>;
  events: PlaceEvent[];
}

/**
 * Assign n shards (k data + m parity) to satellites.
 *
 * Strategy: get a single ordered list of satellites from the hash ring
 * using the fileId as key, then round-robin assign shards across them.
 * This guarantees maximum spread — each satellite gets at most
 * ceil(totalShards / numNodes) shards.
 */
export function placeChunksWithErasureInfo(
  fileId: string,
  k: number,
  m: number,
  satellites: SatelliteConfig[],
  baseTs: number = 0
): PlacementResult {
  const totalShards = k + m;
  const onlineSats = satellites.filter((s) => s.status === 'online');

  if (onlineSats.length === 0) {
    throw new Error('No online satellites available for placement');
  }

  const ring = new ConsistentHashRing();
  for (const sat of onlineSats) {
    ring.addNode(sat.id, sat.orbital.plane);
  }

  // Get nodes ONCE from the file's hash — deterministic, plane-diverse ordering
  const nodesNeeded = Math.min(totalShards, onlineSats.length);
  const orderedNodes = ring.getNodes(fileId, nodesNeeded);

  const assignments = new Map<number, string>();
  const events: PlaceEvent[] = [];

  // Round-robin assign shards across the ordered node list
  for (let i = 0; i < totalShards; i++) {
    const targetNode = orderedNodes[i % orderedNodes.length];
    const targetSat = onlineSats.find((s) => s.id === targetNode)!;

    assignments.set(i, targetNode);
    events.push({
      type: 'PLACE',
      ts: baseTs + i,
      chunkIndex: i,
      targetSat: targetNode,
      ringPosition: ring.getPosition(`${fileId}:chunk:${i}`),
      plane: targetSat.orbital.plane,
      isParity: i >= k,
    });
  }

  return { assignments, events };
}
