// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Chunker Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { chunkFile, chunkCount } from '../src/engine/chunker.js';
import { CHUNK_SIZE } from '../src/config.js';

describe('chunkFile', () => {
  it('should return empty for empty buffer', () => {
    const result = chunkFile(Buffer.alloc(0));
    expect(result.chunks).toHaveLength(0);
    expect(result.events).toHaveLength(0);
  });

  it('should produce 1 chunk for data smaller than CHUNK_SIZE', () => {
    const buf = Buffer.alloc(100, 0xab);
    const result = chunkFile(buf);
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].length).toBe(100);
    expect(result.events).toHaveLength(1);
    expect(result.events[0].type).toBe('CHUNK');
    expect(result.events[0].totalChunks).toBe(1);
  });

  it('should produce exactly 1 chunk for data equal to CHUNK_SIZE', () => {
    const buf = Buffer.alloc(CHUNK_SIZE, 0xcd);
    const result = chunkFile(buf);
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].length).toBe(CHUNK_SIZE);
  });

  it('should produce 2 chunks for data slightly over CHUNK_SIZE', () => {
    const buf = Buffer.alloc(CHUNK_SIZE + 1, 0xef);
    const result = chunkFile(buf);
    expect(result.chunks).toHaveLength(2);
    expect(result.chunks[0].length).toBe(CHUNK_SIZE);
    expect(result.chunks[1].length).toBe(1);
  });

  it('should produce correct chunks for 1MB file', () => {
    const size = 1024 * 1024; // 1MB
    const buf = Buffer.alloc(size, 0x42);
    const result = chunkFile(buf);
    const expected = Math.ceil(size / CHUNK_SIZE);
    expect(result.chunks).toHaveLength(expected);
    expect(result.events).toHaveLength(expected);
  });

  it('should produce independent copies (not slices)', () => {
    const buf = Buffer.alloc(CHUNK_SIZE * 2);
    buf.fill(0xaa, 0, CHUNK_SIZE);
    buf.fill(0xbb, CHUNK_SIZE);

    const result = chunkFile(buf);
    // Modify original buffer
    buf.fill(0x00);

    // Chunks should be unaffected
    expect(result.chunks[0][0]).toBe(0xaa);
    expect(result.chunks[1][0]).toBe(0xbb);
  });

  it('should reconstruct original data from chunks', () => {
    const original = Buffer.from('Hello, COSMEON FS-LITE! This is a test of the chunking system.');
    const result = chunkFile(original);

    const reconstructed = Buffer.concat(result.chunks);
    expect(reconstructed.equals(original)).toBe(true);
  });

  it('should emit correct event metadata', () => {
    const buf = Buffer.alloc(CHUNK_SIZE * 3 + 100);
    const result = chunkFile(buf, 1000);

    expect(result.events[0].ts).toBe(1000);
    expect(result.events[0].chunkIndex).toBe(0);
    expect(result.events[1].ts).toBe(1001);
    expect(result.events[1].chunkIndex).toBe(1);
    expect(result.events[3].sizeBytes).toBe(100); // last chunk is smaller
  });
});

describe('chunkCount', () => {
  it('should return 0 for empty or negative sizes', () => {
    expect(chunkCount(0)).toBe(0);
    expect(chunkCount(-1)).toBe(0);
  });

  it('should return 1 for sizes up to CHUNK_SIZE', () => {
    expect(chunkCount(1)).toBe(1);
    expect(chunkCount(CHUNK_SIZE)).toBe(1);
  });

  it('should return 2 for sizes just over CHUNK_SIZE', () => {
    expect(chunkCount(CHUNK_SIZE + 1)).toBe(2);
  });

  it('should handle exact multiples', () => {
    expect(chunkCount(CHUNK_SIZE * 4)).toBe(4);
  });
});
