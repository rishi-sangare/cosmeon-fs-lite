// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Merkle Tree Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { buildMerkleTree, getMerkleRoot, verifyChunk, getLeafHashes, buildMerkleWithEvent } from '../src/engine/merkle.js';
import { sha256 } from '../src/engine/hasher.js';

describe('buildMerkleTree', () => {
  it('should handle single hash', () => {
    const hashes = [sha256('chunk0')];
    const tree = buildMerkleTree(hashes);
    expect(tree.hash).toBe(hashes[0]);
    expect(tree.chunkIndex).toBe(0);
  });

  it('should build tree from 2 hashes', () => {
    const h0 = sha256('chunk0');
    const h1 = sha256('chunk1');
    const tree = buildMerkleTree([h0, h1]);

    // Root should be hash of h0+h1
    const expectedRoot = sha256(h0 + h1);
    expect(tree.hash).toBe(expectedRoot);
    expect(tree.left!.hash).toBe(h0);
    expect(tree.right!.hash).toBe(h1);
  });

  it('should build tree from 4 hashes', () => {
    const hashes = [0, 1, 2, 3].map((i) => sha256(`chunk${i}`));
    const tree = buildMerkleTree(hashes);

    // Level 1: hash(h0+h1), hash(h2+h3)
    const l1_0 = sha256(hashes[0] + hashes[1]);
    const l1_1 = sha256(hashes[2] + hashes[3]);
    // Root: hash(l1_0 + l1_1)
    const expectedRoot = sha256(l1_0 + l1_1);
    expect(tree.hash).toBe(expectedRoot);
  });

  it('should handle odd number of hashes (3)', () => {
    const hashes = [0, 1, 2].map((i) => sha256(`chunk${i}`));
    const tree = buildMerkleTree(hashes);

    // Level 1: hash(h0+h1), h2 (promoted)
    const l1_0 = sha256(hashes[0] + hashes[1]);
    // Root: hash(l1_0 + h2)
    const expectedRoot = sha256(l1_0 + hashes[2]);
    expect(tree.hash).toBe(expectedRoot);
  });

  it('should produce deterministic root hash', () => {
    const hashes = [0, 1, 2, 3, 4, 5].map((i) => sha256(`chunk${i}`));
    const tree1 = buildMerkleTree(hashes);
    const tree2 = buildMerkleTree(hashes);
    expect(getMerkleRoot(tree1)).toBe(getMerkleRoot(tree2));
  });

  it('should produce different root when any hash changes', () => {
    const hashes1 = [0, 1, 2, 3].map((i) => sha256(`chunk${i}`));
    const hashes2 = [...hashes1];
    hashes2[2] = sha256('tampered'); // tamper one chunk

    const tree1 = buildMerkleTree(hashes1);
    const tree2 = buildMerkleTree(hashes2);
    expect(getMerkleRoot(tree1)).not.toBe(getMerkleRoot(tree2));
  });
});

describe('verifyChunk', () => {
  it('should verify correct chunk hash', () => {
    const hashes = [0, 1, 2, 3].map((i) => sha256(`chunk${i}`));
    const tree = buildMerkleTree(hashes);

    for (let i = 0; i < hashes.length; i++) {
      expect(verifyChunk(tree, i, hashes[i])).toBe(true);
    }
  });

  it('should reject tampered chunk hash', () => {
    const hashes = [0, 1, 2, 3].map((i) => sha256(`chunk${i}`));
    const tree = buildMerkleTree(hashes);

    expect(verifyChunk(tree, 2, sha256('wrong'))).toBe(false);
  });

  it('should reject non-existent chunk index', () => {
    const hashes = [sha256('chunk0')];
    const tree = buildMerkleTree(hashes);

    expect(verifyChunk(tree, 99, hashes[0])).toBe(false);
  });
});

describe('getLeafHashes', () => {
  it('should return all leaf hashes in order', () => {
    const hashes = [0, 1, 2, 3, 4].map((i) => sha256(`chunk${i}`));
    const tree = buildMerkleTree(hashes);
    const leaves = getLeafHashes(tree);
    expect(leaves).toEqual(hashes);
  });
});

describe('buildMerkleWithEvent', () => {
  it('should return tree, root hash, and event', () => {
    const hashes = [0, 1, 2, 3].map((i) => sha256(`chunk${i}`));
    const result = buildMerkleWithEvent(hashes, 100);

    expect(result.rootHash).toBe(getMerkleRoot(result.tree));
    expect(result.event.type).toBe('HASH');
    expect(result.event.variant).toBe('merkle_root');
    expect(result.event.hash).toBe(result.rootHash);
    expect(result.event.ts).toBe(100);
  });
});
