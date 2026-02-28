// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — SHA-256 Hasher
// Content-addressable hashing for files and chunks.
// ═══════════════════════════════════════════════════════════════

import { createHash } from 'crypto';
import type { HashEvent } from '../../../shared/types.js';

/**
 * Compute SHA-256 hex digest of a buffer.
 */
export function sha256(data: Buffer | string): string {
  return createHash('sha256')
    .update(typeof data === 'string' ? data : data)
    .digest('hex');
}

/**
 * Hash a file buffer — returns the file's content ID.
 */
export function hashFile(buffer: Buffer): string {
  return sha256(buffer);
}

/**
 * Hash each chunk and produce events.
 * Returns array of hex hashes (same order as input chunks).
 */
export function hashChunks(
  chunks: Buffer[],
  baseTs: number = 0
): { hashes: string[]; events: HashEvent[] } {
  const hashes: string[] = [];
  const events: HashEvent[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const hash = sha256(chunks[i]);
    hashes.push(hash);
    events.push({
      type: 'HASH',
      ts: baseTs + i,
      chunkIndex: i,
      hash,
      variant: 'chunk',
    });
  }

  return { hashes, events };
}
