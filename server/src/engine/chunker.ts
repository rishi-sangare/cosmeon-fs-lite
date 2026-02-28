// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — File Chunker
// Splits files into fixed-size 256KB chunks.
// ═══════════════════════════════════════════════════════════════

import { CHUNK_SIZE } from '../config.js';
import type { ChunkEvent } from '../../../shared/types.js';

export interface ChunkResult {
  chunks: Buffer[];
  events: ChunkEvent[];
}

/**
 * Split a file buffer into fixed-size chunks.
 * Last chunk may be smaller than CHUNK_SIZE.
 */
export function chunkFile(buffer: Buffer, baseTs: number = 0): ChunkResult {
  if (buffer.length === 0) {
    return { chunks: [], events: [] };
  }

  const totalChunks = Math.ceil(buffer.length / CHUNK_SIZE);
  const chunks: Buffer[] = [];
  const events: ChunkEvent[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, buffer.length);
    const chunk = Buffer.from(buffer.subarray(start, end)); // copy, not slice

    chunks.push(chunk);
    events.push({
      type: 'CHUNK',
      ts: baseTs + i,
      chunkIndex: i,
      totalChunks,
      sizeBytes: chunk.length,
    });
  }

  return { chunks, events };
}

/** How many chunks a file of `size` bytes will produce */
export function chunkCount(size: number): number {
  if (size <= 0) return 0;
  return Math.ceil(size / CHUNK_SIZE);
}
