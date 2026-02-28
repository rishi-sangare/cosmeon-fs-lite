// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Galois Field GF(2^8) Arithmetic
// Foundation for Reed-Solomon erasure coding.
// Uses the irreducible polynomial x^8 + x^4 + x^3 + x^2 + 1
// (0x11d), same as used by Ceph, Intel ISA-L, and RAID-6.
// ═══════════════════════════════════════════════════════════════

const FIELD_SIZE = 256; // GF(2^8)
const PRIMITIVE_POLY = 0x11d; // x^8 + x^4 + x^3 + x^2 + 1

// Pre-computed lookup tables for fast arithmetic
const EXP_TABLE = new Uint8Array(FIELD_SIZE * 2); // exp[i] = 2^i mod p(x)
const LOG_TABLE = new Uint8Array(FIELD_SIZE);       // log[exp[i]] = i

// Build lookup tables once at module load
(function buildTables() {
  let x = 1;
  for (let i = 0; i < FIELD_SIZE - 1; i++) {
    EXP_TABLE[i] = x;
    EXP_TABLE[i + FIELD_SIZE - 1] = x; // wrap for easy mod
    LOG_TABLE[x] = i;
    x = x << 1;
    if (x >= FIELD_SIZE) {
      x ^= PRIMITIVE_POLY;
      x &= 0xff;
    }
  }
  LOG_TABLE[0] = 0; // log(0) is undefined, but we handle it in multiply
})();

/** Multiply two elements in GF(2^8) */
export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
}

/** Divide a by b in GF(2^8). b must not be 0. */
export function gfDiv(a: number, b: number): number {
  if (b === 0) throw new Error('Division by zero in GF(2^8)');
  if (a === 0) return 0;
  let logDiff = LOG_TABLE[a] - LOG_TABLE[b];
  if (logDiff < 0) logDiff += FIELD_SIZE - 1;
  return EXP_TABLE[logDiff];
}

/** Add two elements in GF(2^8) — same as XOR */
export function gfAdd(a: number, b: number): number {
  return a ^ b;
}

/** Subtract two elements in GF(2^8) — same as XOR (additive inverse = self) */
export function gfSub(a: number, b: number): number {
  return a ^ b;
}

/** Raise a to power n in GF(2^8) */
export function gfPow(a: number, n: number): number {
  if (n === 0) return 1;
  if (a === 0) return 0;
  const log = LOG_TABLE[a];
  let result = (log * n) % (FIELD_SIZE - 1);
  if (result < 0) result += FIELD_SIZE - 1;
  return EXP_TABLE[result];
}

/** Multiplicative inverse of a in GF(2^8) */
export function gfInverse(a: number): number {
  if (a === 0) throw new Error('Zero has no inverse in GF(2^8)');
  return EXP_TABLE[FIELD_SIZE - 1 - LOG_TABLE[a]];
}

// --- Matrix operations over GF(2^8) ---

export type GFMatrix = number[][];

/** Create a Vandermonde matrix (k+m rows, k columns) */
export function vandermonde(rows: number, cols: number): GFMatrix {
  const matrix: GFMatrix = [];
  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      row.push(gfPow(r, c));
    }
    matrix.push(row);
  }
  return matrix;
}

/** Multiply matrix by a column vector of data shards (each shard is a Buffer) */
export function matMulShards(
  matrix: GFMatrix,
  shards: Buffer[],
  shardSize: number
): Buffer[] {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const result: Buffer[] = [];

  for (let r = 0; r < rows; r++) {
    const outBuf = Buffer.alloc(shardSize);
    for (let byteIdx = 0; byteIdx < shardSize; byteIdx++) {
      let val = 0;
      for (let c = 0; c < cols; c++) {
        val = gfAdd(val, gfMul(matrix[r][c], shards[c][byteIdx]));
      }
      outBuf[byteIdx] = val;
    }
    result.push(outBuf);
  }

  return result;
}

/**
 * Invert a square matrix over GF(2^8) using Gauss-Jordan elimination.
 * Returns null if the matrix is singular (shouldn't happen with valid RS params).
 */
export function invertMatrix(matrix: GFMatrix): GFMatrix | null {
  const n = matrix.length;
  if (n === 0 || matrix[0].length !== n) return null;

  // Augment with identity matrix
  const aug: GFMatrix = matrix.map((row, i) => {
    const identity = new Array(n).fill(0);
    identity[i] = 1;
    return [...row, ...identity];
  });

  // Forward elimination
  for (let col = 0; col < n; col++) {
    // Find pivot
    let pivotRow = -1;
    for (let row = col; row < n; row++) {
      if (aug[row][col] !== 0) {
        pivotRow = row;
        break;
      }
    }
    if (pivotRow === -1) return null; // singular

    // Swap rows
    if (pivotRow !== col) {
      [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
    }

    // Scale pivot row so pivot = 1
    const pivotVal = aug[col][col];
    if (pivotVal !== 1) {
      const inv = gfInverse(pivotVal);
      for (let j = 0; j < 2 * n; j++) {
        aug[col][j] = gfMul(aug[col][j], inv);
      }
    }

    // Eliminate column in other rows
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[row][j] = gfSub(aug[row][j], gfMul(factor, aug[col][j]));
      }
    }
  }

  // Extract inverse from augmented matrix
  return aug.map((row) => row.slice(n));
}
