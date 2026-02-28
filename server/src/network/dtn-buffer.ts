// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — DTN Store-and-Forward Buffer
// Manages chunks waiting for future contact windows.
// From UPGRADE-RESEARCH.md Section 7.1-7.2
// ═══════════════════════════════════════════════════════════════

import type { DtnEvent, CosmeonEvent, Contact } from '../../../shared/types.js';

export interface BufferedChunk {
  chunkId: string;
  chunkIndex: number;
  nodeId: string;        // satellite currently holding the chunk
  destination: string;   // final destination (usually ground station)
  bufferedAt: number;    // simulation time when buffered
  ttl: number;           // seconds before expiry
  priority: number;      // higher = more important
  eta: number | null;    // estimated delivery time
}

export class DtnBuffer {
  private buffer: Map<string, BufferedChunk> = new Map(); // keyed by chunkId
  private maxPerNode = 20;

  /** Add a chunk to the store-and-forward buffer */
  store(chunk: BufferedChunk): void {
    // Check capacity per node
    const nodeCount = [...this.buffer.values()].filter(
      (b) => b.nodeId === chunk.nodeId
    ).length;

    if (nodeCount >= this.maxPerNode) {
      // Evict lowest-priority, oldest chunk on this node
      const candidates = [...this.buffer.entries()]
        .filter(([_, b]) => b.nodeId === chunk.nodeId)
        .sort((a, b) => {
          if (a[1].priority !== b[1].priority) return a[1].priority - b[1].priority;
          return a[1].bufferedAt - b[1].bufferedAt;
        });
      if (candidates.length > 0) {
        this.buffer.delete(candidates[0][0]);
      }
    }

    this.buffer.set(chunk.chunkId, chunk);
  }

  /** Remove a chunk from buffer (after delivery) */
  remove(chunkId: string): boolean {
    return this.buffer.delete(chunkId);
  }

  /** Get all buffered chunks for a specific node */
  getByNode(nodeId: string): BufferedChunk[] {
    return [...this.buffer.values()].filter((b) => b.nodeId === nodeId);
  }

  /** Get a specific buffered chunk */
  get(chunkId: string): BufferedChunk | undefined {
    return this.buffer.get(chunkId);
  }

  /** Get all buffered chunks */
  getAll(): BufferedChunk[] {
    return [...this.buffer.values()];
  }

  /** Check for expired chunks and remove them */
  expireAt(tNow: number): BufferedChunk[] {
    const expired: BufferedChunk[] = [];
    for (const [id, chunk] of this.buffer) {
      if (tNow - chunk.bufferedAt > chunk.ttl) {
        expired.push(chunk);
        this.buffer.delete(id);
      }
    }
    return expired;
  }

  /**
   * Check which buffered chunks can now be delivered given new contact windows.
   * Returns chunks that are now reachable and removes them from the buffer.
   */
  checkDeliverable(
    contacts: Contact[],
    tNow: number
  ): { delivered: BufferedChunk[]; events: CosmeonEvent[] } {
    const delivered: BufferedChunk[] = [];
    const events: CosmeonEvent[] = [];
    const baseTs = Date.now();
    let tsOffset = 0;

    for (const [id, chunk] of this.buffer) {
      // Check if there's now an active contact from this node's neighborhood
      // that can reach the destination
      const hasContact = contacts.some(
        (c) =>
          c.source === chunk.nodeId &&
          c.dest === chunk.destination &&
          c.tStart <= tNow &&
          c.tEnd >= tNow
      );

      if (hasContact) {
        delivered.push(chunk);
        this.buffer.delete(id);

        tsOffset += 1;
        const dtnEvent: DtnEvent = {
          type: 'DTN',
          ts: baseTs + tsOffset,
          chunkIndex: chunk.chunkIndex,
          carrier: chunk.nodeId,
          eta: tNow,
          method: 'data_mule',
        };
        events.push(dtnEvent);
      }
    }

    return { delivered, events };
  }

  /** Current buffer size */
  get size(): number {
    return this.buffer.size;
  }

  /** Clear all buffered chunks */
  clear(): void {
    this.buffer.clear();
  }
}
