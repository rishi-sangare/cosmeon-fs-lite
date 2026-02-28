// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Consistent Hashing Ring
// Distributes chunks across satellite nodes with virtual nodes
// and orbital-plane-aware placement.
// ═══════════════════════════════════════════════════════════════

import { createHash } from 'crypto';
import { VIRTUAL_NODES_PER_SAT } from '../config.js';

interface NodeMeta {
  id: string;
  plane: number;
}

export class ConsistentHashRing {
  private ring: Map<number, string> = new Map(); // position → nodeId
  private sorted: number[] = [];
  private readonly vnodes: number;
  private nodePlanes: Map<string, number> = new Map(); // nodeId → plane

  constructor(vnodes: number = VIRTUAL_NODES_PER_SAT) {
    this.vnodes = vnodes;
  }

  /** Add a satellite node to the ring */
  addNode(nodeId: string, plane: number): void {
    this.nodePlanes.set(nodeId, plane);
    for (let i = 0; i < this.vnodes; i++) {
      const pos = this.hashToPosition(`${nodeId}:vnode:${i}`);
      this.ring.set(pos, nodeId);
    }
    this.rebuildSorted();
  }

  /** Remove a satellite node from the ring */
  removeNode(nodeId: string): void {
    const toRemove: number[] = [];
    for (const [pos, nid] of this.ring) {
      if (nid === nodeId) toRemove.push(pos);
    }
    for (const pos of toRemove) {
      this.ring.delete(pos);
    }
    this.nodePlanes.delete(nodeId);
    this.rebuildSorted();
  }

  /** Get the single best node for a key */
  getNode(key: string): string | null {
    if (this.sorted.length === 0) return null;
    const pos = this.hashToPosition(key);
    const idx = this.findCeiling(pos);
    return this.ring.get(this.sorted[idx])!;
  }

  /**
   * Get `count` distinct nodes for a key, preferring orbital-plane diversity.
   * Returns nodes spread across different planes first, then fills remaining.
   */
  getNodes(key: string, count: number): string[] {
    if (this.sorted.length === 0) return [];

    const uniqueNodes = new Set(this.ring.values());
    const maxCount = Math.min(count, uniqueNodes.size);

    const result: string[] = [];
    const usedNodes = new Set<string>();
    const usedPlanes = new Set<number>();

    const pos = this.hashToPosition(key);
    let idx = this.findCeiling(pos);
    let scanned = 0;

    // First pass: prefer plane diversity
    while (result.length < maxCount && scanned < this.sorted.length) {
      const nodeId = this.ring.get(this.sorted[idx % this.sorted.length])!;

      if (!usedNodes.has(nodeId)) {
        const plane = this.nodePlanes.get(nodeId)!;
        if (!usedPlanes.has(plane)) {
          result.push(nodeId);
          usedNodes.add(nodeId);
          usedPlanes.add(plane);
        }
      }

      idx++;
      scanned++;
    }

    // Second pass: fill remaining with any unused nodes
    if (result.length < maxCount) {
      idx = this.findCeiling(pos);
      scanned = 0;

      while (result.length < maxCount && scanned < this.sorted.length) {
        const nodeId = this.ring.get(this.sorted[idx % this.sorted.length])!;

        if (!usedNodes.has(nodeId)) {
          result.push(nodeId);
          usedNodes.add(nodeId);
        }

        idx++;
        scanned++;
      }
    }

    return result;
  }

  /** Get the ring position for a key (exposed for events/logging) */
  getPosition(key: string): number {
    return this.hashToPosition(key);
  }

  /** Number of unique physical nodes on the ring */
  get nodeCount(): number {
    return this.nodePlanes.size;
  }

  /** Get all node IDs on the ring */
  getNodeIds(): string[] {
    return [...this.nodePlanes.keys()];
  }

  /** Hash a string to a 32-bit ring position */
  private hashToPosition(key: string): number {
    const hash = createHash('sha256').update(key).digest();
    return hash.readUInt32BE(0);
  }

  /** Find the index of the first position >= target (clockwise) */
  private findCeiling(target: number): number {
    if (this.sorted.length === 0) return 0;

    let lo = 0;
    let hi = this.sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.sorted[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    // Wrap around if past the end
    return lo % this.sorted.length;
  }

  /** Rebuild the sorted positions array */
  private rebuildSorted(): void {
    this.sorted = [...this.ring.keys()].sort((a, b) => a - b);
  }
}
