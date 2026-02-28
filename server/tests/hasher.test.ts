// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Hasher Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { sha256, hashFile, hashChunks } from '../src/engine/hasher.js';

describe('sha256', () => {
  it('should produce consistent hashes for same input', () => {
    const a = sha256(Buffer.from('hello'));
    const b = sha256(Buffer.from('hello'));
    expect(a).toBe(b);
  });

  it('should produce different hashes for different input', () => {
    const a = sha256(Buffer.from('hello'));
    const b = sha256(Buffer.from('world'));
    expect(a).not.toBe(b);
  });

  it('should produce 64-char hex string', () => {
    const hash = sha256(Buffer.from('test'));
    expect(hash).toHaveLength(64);
    expect(/^[0-9a-f]+$/.test(hash)).toBe(true);
  });

  it('should handle empty input', () => {
    const hash = sha256(Buffer.alloc(0));
    expect(hash).toHaveLength(64);
    // Known SHA-256 of empty string
    expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('should handle string input', () => {
    const fromBuf = sha256(Buffer.from('hello'));
    const fromStr = sha256('hello');
    expect(fromBuf).toBe(fromStr);
  });
});

describe('hashFile', () => {
  it('should return SHA-256 of entire file', () => {
    const buf = Buffer.from('COSMEON FS-LITE');
    const hash = hashFile(buf);
    expect(hash).toHaveLength(64);
    expect(hash).toBe(sha256(buf));
  });
});

describe('hashChunks', () => {
  it('should hash each chunk independently', () => {
    const chunks = [
      Buffer.from('chunk0'),
      Buffer.from('chunk1'),
      Buffer.from('chunk2'),
    ];

    const result = hashChunks(chunks);
    expect(result.hashes).toHaveLength(3);
    expect(result.events).toHaveLength(3);

    // Each hash should match sha256 of its chunk
    for (let i = 0; i < chunks.length; i++) {
      expect(result.hashes[i]).toBe(sha256(chunks[i]));
    }
  });

  it('should emit correct events', () => {
    const chunks = [Buffer.from('a'), Buffer.from('b')];
    const result = hashChunks(chunks, 500);

    expect(result.events[0].type).toBe('HASH');
    expect(result.events[0].ts).toBe(500);
    expect(result.events[0].chunkIndex).toBe(0);
    expect(result.events[0].variant).toBe('chunk');
    expect(result.events[1].ts).toBe(501);
  });

  it('should produce deterministic results', () => {
    const chunks = [Buffer.from('deterministic')];
    const r1 = hashChunks(chunks);
    const r2 = hashChunks(chunks);
    expect(r1.hashes).toEqual(r2.hashes);
  });
});
