// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Erasure Coding Tests
// Tests Reed-Solomon encode/decode over GF(2^8).
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { ErasureCoder } from '../src/engine/erasure.js';
import { gfMul, gfDiv, gfAdd, gfInverse, gfPow } from '../src/engine/galois.js';

describe('GF(2^8) arithmetic', () => {
  it('multiplication identity: a * 1 = a', () => {
    for (let a = 0; a < 256; a++) {
      expect(gfMul(a, 1)).toBe(a);
    }
  });

  it('multiplication by zero: a * 0 = 0', () => {
    for (let a = 0; a < 256; a++) {
      expect(gfMul(a, 0)).toBe(0);
    }
  });

  it('multiplication is commutative: a * b = b * a', () => {
    expect(gfMul(3, 7)).toBe(gfMul(7, 3));
    expect(gfMul(100, 200)).toBe(gfMul(200, 100));
  });

  it('division is inverse of multiplication: (a * b) / b = a', () => {
    for (const [a, b] of [[3, 7], [100, 200], [255, 1], [42, 128]]) {
      expect(gfDiv(gfMul(a, b), b)).toBe(a);
    }
  });

  it('addition is XOR and self-inverse: a ^ a = 0', () => {
    for (let a = 0; a < 256; a++) {
      expect(gfAdd(a, a)).toBe(0);
    }
  });

  it('inverse: a * inv(a) = 1', () => {
    for (let a = 1; a < 256; a++) {
      expect(gfMul(a, gfInverse(a))).toBe(1);
    }
  });

  it('power: a^0 = 1, a^1 = a', () => {
    expect(gfPow(5, 0)).toBe(1);
    expect(gfPow(5, 1)).toBe(5);
    expect(gfPow(0, 0)).toBe(1);
    expect(gfPow(0, 5)).toBe(0);
  });
});

describe('ErasureCoder', () => {
  const SHARD_SIZE = 64; // bytes per shard for tests

  function makeDataShards(k: number, size: number = SHARD_SIZE): Buffer[] {
    return Array.from({ length: k }, (_, i) => {
      const buf = Buffer.alloc(size);
      // Fill with recognizable pattern
      for (let j = 0; j < size; j++) {
        buf[j] = (i * 37 + j * 13) & 0xff;
      }
      return buf;
    });
  }

  it('should construct with valid params', () => {
    const coder = new ErasureCoder(4, 2);
    expect(coder.k).toBe(4);
    expect(coder.m).toBe(2);
    expect(coder.n).toBe(6);
  });

  it('should reject invalid params', () => {
    expect(() => new ErasureCoder(0, 2)).toThrow();
    expect(() => new ErasureCoder(4, 0)).toThrow();
  });

  it('should encode k data shards into k+m total shards', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    expect(allShards).toHaveLength(6);
    // All shards should be same size
    for (const shard of allShards) {
      expect(shard.length).toBe(SHARD_SIZE);
    }
  });

  it('encode produces systematic code: first k shards = original data', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // First k shards should match original data
    for (let i = 0; i < 4; i++) {
      expect(allShards[i].equals(data[i])).toBe(true);
    }
  });

  it('should decode with all shards present', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    const recovered = coder.decode(allShards.map((s) => s as Buffer | null));

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should reconstruct after losing 1 data shard', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // Lose shard 1
    const damaged: (Buffer | null)[] = [...allShards];
    damaged[1] = null;

    const recovered = coder.decode(damaged);

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should reconstruct after losing 2 data shards', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // Lose shards 0 and 3
    const damaged: (Buffer | null)[] = [...allShards];
    damaged[0] = null;
    damaged[3] = null;

    const recovered = coder.decode(damaged);

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should reconstruct after losing 1 data + 1 parity shard', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // Lose shard 2 (data) and shard 4 (parity)
    const damaged: (Buffer | null)[] = [...allShards];
    damaged[2] = null;
    damaged[4] = null;

    const recovered = coder.decode(damaged);

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should reconstruct after losing 2 parity shards', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // Lose both parity shards
    const damaged: (Buffer | null)[] = [...allShards];
    damaged[4] = null;
    damaged[5] = null;

    const recovered = coder.decode(damaged);

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should fail when losing more than m shards', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);
    const allShards = coder.encode(data);

    // Lose 3 shards (more than m=2)
    const damaged: (Buffer | null)[] = [...allShards];
    damaged[0] = null;
    damaged[1] = null;
    damaged[2] = null;

    expect(() => coder.decode(damaged)).toThrow('Need at least 4 shards');
  });

  it('should work with k=2, m=1', () => {
    const coder = new ErasureCoder(2, 1);
    const data = makeDataShards(2);
    const allShards = coder.encode(data);
    expect(allShards).toHaveLength(3);

    // Lose one shard
    const damaged: (Buffer | null)[] = [null, allShards[1], allShards[2]];
    const recovered = coder.decode(damaged);
    expect(recovered[0].equals(data[0])).toBe(true);
    expect(recovered[1].equals(data[1])).toBe(true);
  });

  it('should work with k=3, m=3 (high redundancy)', () => {
    const coder = new ErasureCoder(3, 3);
    const data = makeDataShards(3);
    const allShards = coder.encode(data);
    expect(allShards).toHaveLength(6);

    // Lose 3 shards (all data!)
    const damaged: (Buffer | null)[] = [null, null, null, allShards[3], allShards[4], allShards[5]];
    const recovered = coder.decode(damaged);

    for (let i = 0; i < 3; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('should handle larger shard sizes (4KB)', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4, 4096);
    const allShards = coder.encode(data);

    const damaged: (Buffer | null)[] = [...allShards];
    damaged[1] = null;
    damaged[4] = null;

    const recovered = coder.decode(damaged);

    for (let i = 0; i < 4; i++) {
      expect(recovered[i].equals(data[i])).toBe(true);
    }
  });

  it('encodeWithEvent and decodeWithEvent should emit correct events', () => {
    const coder = new ErasureCoder(4, 2);
    const data = makeDataShards(4);

    const encResult = coder.encodeWithEvent(data, 100);
    expect(encResult.event.type).toBe('ENCODE');
    expect(encResult.event.variant).toBe('encode');
    expect(encResult.event.k).toBe(4);
    expect(encResult.event.m).toBe(2);
    expect(encResult.parityShards).toHaveLength(2);

    const damaged: (Buffer | null)[] = [...encResult.allShards];
    damaged[0] = null;

    const decResult = coder.decodeWithEvent(damaged, 200);
    expect(decResult.event.type).toBe('ENCODE');
    expect(decResult.event.variant).toBe('decode');
    expect(decResult.event.recoveredIndices).toContain(0);
  });
});
