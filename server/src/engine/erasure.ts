// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Reed-Solomon Erasure Coding
// Pure JavaScript implementation over GF(2^8).
//
// Encoding: k data shards → k+m total shards (m parity)
// Decoding: any k of k+m shards can reconstruct original data.
//
// Uses a Vandermonde encoding matrix. The top k rows form the
// identity matrix after transformation, so data shards are
// passed through unchanged and parity shards are computed.
// ═══════════════════════════════════════════════════════════════

import { vandermonde, matMulShards, invertMatrix, type GFMatrix } from './galois.js';
import { DEFAULT_ERASURE_K, DEFAULT_ERASURE_M } from '../config.js';
import type { EncodeEvent } from '../../../shared/types.js';

export class ErasureCoder {
  readonly k: number; // data shards
  readonly m: number; // parity shards
  readonly n: number; // total shards (k + m)
  private encodeMatrix: GFMatrix;

  constructor(k: number = DEFAULT_ERASURE_K, m: number = DEFAULT_ERASURE_M) {
    if (k <= 0 || m <= 0) throw new Error('k and m must be positive');
    if (k + m > 255) throw new Error('k + m must be <= 255 for GF(2^8)');

    this.k = k;
    this.m = m;
    this.n = k + m;

    // Build encoding matrix: Vandermonde (n x k)
    // Top k rows = identity (data pass-through)
    // Bottom m rows = parity computation
    this.encodeMatrix = this.buildEncodingMatrix();
  }

  /**
   * Build the encoding matrix.
   * We use a Vandermonde matrix and then transform so the top k rows
   * become the identity matrix. This means data shards are unchanged
   * after encoding (systematic code).
   */
  private buildEncodingMatrix(): GFMatrix {
    const vander = vandermonde(this.n, this.k);

    // Extract the top k x k submatrix
    const topK: GFMatrix = vander.slice(0, this.k).map((row) => [...row]);

    // Invert it
    const topKInv = invertMatrix(topK);
    if (!topKInv) {
      throw new Error('Failed to invert Vandermonde top-k submatrix (should never happen)');
    }

    // Multiply full Vandermonde by inverse of top-k
    // Result: top k rows = identity, bottom m rows = parity coefficients
    const result: GFMatrix = [];
    for (let r = 0; r < this.n; r++) {
      const row: number[] = [];
      for (let c = 0; c < this.k; c++) {
        let val = 0;
        for (let i = 0; i < this.k; i++) {
          val ^= gfMulLookup(vander[r][i], topKInv[i][c]);
        }
        row.push(val);
      }
      result.push(row);
    }

    return result;
  }

  /**
   * Encode data shards into data + parity shards.
   * Input: exactly k data buffers of equal size.
   * Output: k+m buffers (first k = original data, last m = parity).
   */
  encode(dataShards: Buffer[]): Buffer[] {
    if (dataShards.length !== this.k) {
      throw new Error(`Expected ${this.k} data shards, got ${dataShards.length}`);
    }

    // Normalize shard sizes (pad to max length)
    const shardSize = Math.max(...dataShards.map((s) => s.length));
    if (shardSize === 0) {
      throw new Error('Cannot encode empty shards');
    }

    const normalized = dataShards.map((s) => {
      if (s.length === shardSize) return s;
      const buf = Buffer.alloc(shardSize);
      s.copy(buf);
      return buf;
    });

    // Compute all n shards via matrix multiplication
    const allShards = matMulShards(this.encodeMatrix, normalized, shardSize);

    return allShards;
  }

  /**
   * Decode/reconstruct missing shards from any k available shards.
   * Input: array of length n, where missing shards are null.
   * Output: array of length k (original data shards, reconstructed).
   * Throws if fewer than k shards are available.
   */
  decode(shards: (Buffer | null)[]): Buffer[] {
    if (shards.length !== this.n) {
      throw new Error(`Expected ${this.n} shards, got ${shards.length}`);
    }

    // Find available shards
    const availableIndices: number[] = [];
    for (let i = 0; i < this.n; i++) {
      if (shards[i] !== null) {
        availableIndices.push(i);
      }
    }

    if (availableIndices.length < this.k) {
      throw new Error(
        `Need at least ${this.k} shards to reconstruct, only have ${availableIndices.length}`
      );
    }

    // Take the first k available shards
    const usedIndices = availableIndices.slice(0, this.k);
    const usedShards = usedIndices.map((i) => shards[i]!);
    const shardSize = usedShards[0].length;

    // Build the k x k submatrix from the encoding matrix rows
    // corresponding to the available shards
    const subMatrix: GFMatrix = usedIndices.map((i) => [...this.encodeMatrix[i]]);

    // Invert the submatrix
    const invMatrix = invertMatrix(subMatrix);
    if (!invMatrix) {
      throw new Error('Failed to invert submatrix during decode (data corruption?)');
    }

    // Multiply inverse by available shards to recover original data
    const recovered = matMulShards(invMatrix, usedShards, shardSize);

    return recovered; // exactly k data shards
  }

  /**
   * Encode and return event.
   */
  encodeWithEvent(
    dataShards: Buffer[],
    baseTs: number = 0
  ): { allShards: Buffer[]; parityShards: Buffer[]; event: EncodeEvent } {
    const allShards = this.encode(dataShards);
    const event: EncodeEvent = {
      type: 'ENCODE',
      ts: baseTs,
      k: this.k,
      m: this.m,
      variant: 'encode',
    };
    return {
      allShards,
      parityShards: allShards.slice(this.k),
      event,
    };
  }

  /**
   * Decode and return event with recovered indices.
   */
  decodeWithEvent(
    shards: (Buffer | null)[],
    baseTs: number = 0
  ): { dataShards: Buffer[]; event: EncodeEvent } {
    const missingIndices: number[] = [];
    for (let i = 0; i < shards.length; i++) {
      if (shards[i] === null) missingIndices.push(i);
    }

    const dataShards = this.decode(shards);
    const event: EncodeEvent = {
      type: 'ENCODE',
      ts: baseTs,
      k: this.k,
      m: this.m,
      variant: 'decode',
      recoveredIndices: missingIndices,
    };
    return { dataShards, event };
  }
}

// Inline GF multiply using the lookup tables from galois module
// (avoids function call overhead in hot loop)
import { gfMul } from './galois.js';
const gfMulLookup = gfMul;
