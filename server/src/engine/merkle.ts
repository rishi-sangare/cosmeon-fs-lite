// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Merkle Tree
// Binary hash tree for file integrity verification.
// Root hash = file verification ID.
// ═══════════════════════════════════════════════════════════════

import { sha256 } from './hasher.js';
import type { MerkleNode, HashEvent } from '../../../shared/types.js';

/**
 * Build a Merkle tree from an array of chunk hashes.
 * Returns the root node with full tree structure.
 */
export function buildMerkleTree(chunkHashes: string[]): MerkleNode {
  if (chunkHashes.length === 0) {
    return { hash: sha256('') };
  }

  if (chunkHashes.length === 1) {
    return { hash: chunkHashes[0], chunkIndex: 0 };
  }

  // Build leaf nodes
  let level: MerkleNode[] = chunkHashes.map((hash, i) => ({
    hash,
    chunkIndex: i,
  }));

  // Build tree bottom-up
  while (level.length > 1) {
    const nextLevel: MerkleNode[] = [];

    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) {
        // Pair: hash left + right
        const combinedHash = sha256(level[i].hash + level[i + 1].hash);
        nextLevel.push({
          hash: combinedHash,
          left: level[i],
          right: level[i + 1],
        });
      } else {
        // Odd node: promote as-is
        nextLevel.push(level[i]);
      }
    }

    level = nextLevel;
  }

  return level[0];
}

/**
 * Get the root hash from a Merkle tree.
 */
export function getMerkleRoot(tree: MerkleNode): string {
  return tree.hash;
}

/**
 * Verify that a chunk hash exists at the expected index in the tree.
 * Returns true if the chunk hash at the given index matches.
 */
export function verifyChunk(
  tree: MerkleNode,
  chunkIndex: number,
  chunkHash: string
): boolean {
  const leaf = findLeaf(tree, chunkIndex);
  return leaf !== null && leaf.hash === chunkHash;
}

/**
 * Find a leaf node by chunk index (DFS).
 */
function findLeaf(node: MerkleNode, chunkIndex: number): MerkleNode | null {
  // Leaf node
  if (node.chunkIndex !== undefined) {
    return node.chunkIndex === chunkIndex ? node : null;
  }

  // Internal node: search children
  if (node.left) {
    const found = findLeaf(node.left, chunkIndex);
    if (found) return found;
  }
  if (node.right) {
    const found = findLeaf(node.right, chunkIndex);
    if (found) return found;
  }

  return null;
}

/**
 * Get all leaf hashes in order (for verification).
 */
export function getLeafHashes(tree: MerkleNode): string[] {
  const leaves: { index: number; hash: string }[] = [];
  collectLeaves(tree, leaves);
  leaves.sort((a, b) => a.index - b.index);
  return leaves.map((l) => l.hash);
}

function collectLeaves(
  node: MerkleNode,
  result: { index: number; hash: string }[]
): void {
  if (node.chunkIndex !== undefined) {
    result.push({ index: node.chunkIndex, hash: node.hash });
    return;
  }
  if (node.left) collectLeaves(node.left, result);
  if (node.right) collectLeaves(node.right, result);
}

/**
 * Build Merkle tree and emit the root hash event.
 */
export function buildMerkleWithEvent(
  chunkHashes: string[],
  baseTs: number = 0
): { tree: MerkleNode; rootHash: string; event: HashEvent } {
  const tree = buildMerkleTree(chunkHashes);
  const rootHash = getMerkleRoot(tree);

  const event: HashEvent = {
    type: 'HASH',
    ts: baseTs,
    chunkIndex: -1, // indicates this is the root, not a chunk
    hash: rootHash,
    variant: 'merkle_root',
  };

  return { tree, rootHash, event };
}
