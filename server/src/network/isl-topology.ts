// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — ISL Topology Engine
// Computes inter-satellite link connectivity at a given time.
//
// Rules (from UPGRADE-RESEARCH.md Section 5.3):
// - Intra-plane: adjacent sats in same plane → ALWAYS connected
// - Cross-plane: sats in different planes → connected if distance < threshold
// ═══════════════════════════════════════════════════════════════

import type { ISLLink } from '../../../shared/types.js';
import type { Satellite } from '../orbital/satellite.js';
import { distance3D } from '../orbital/orbit-math.js';
import { SPEED_OF_LIGHT_KMS } from '../config.js';

/**
 * Compute ISL topology at simulation time t.
 * Returns list of active ISL links between satellites.
 */
export function computeISLTopology(
  satellites: Satellite[],
  t: number,
  islMaxRange: number,
  islIntraMultiplier: number
): ISLLink[] {
  const links: ISLLink[] = [];
  const onlineSats = satellites.filter((s) => s.isOnline());

  // Group by plane
  const byPlane = new Map<number, Satellite[]>();
  for (const sat of onlineSats) {
    if (!byPlane.has(sat.plane)) byPlane.set(sat.plane, []);
    byPlane.get(sat.plane)!.push(sat);
  }

  // Intra-plane links: adjacent satellites in the same plane form a ring
  for (const [_plane, planeSats] of byPlane) {
    // Sort by phase to determine adjacency
    const sorted = [...planeSats].sort((a, b) => a.phase - b.phase);

    for (let i = 0; i < sorted.length; i++) {
      const next = sorted[(i + 1) % sorted.length];
      const satA = sorted[i];
      const satB = next;

      if (satA.id === satB.id) continue; // skip if only 1 sat in plane

      const posA = satA.positionAt(t);
      const posB = satB.positionAt(t);
      const dist = distance3D(posA, posB);
      const maxIntraRange = islMaxRange * islIntraMultiplier;

      // Intra-plane links are always active if distance is within range
      // (for circular orbits with same period, adjacent sats maintain constant distance)
      if (dist <= maxIntraRange) {
        const latencyMs = (dist / SPEED_OF_LIGHT_KMS) * 1000;
        links.push({
          satA: satA.id,
          satB: satB.id,
          linkType: 'intra_plane',
          active: true,
          distanceKm: Math.round(dist * 100) / 100,
          latencyMs: Math.round(latencyMs * 1000) / 1000,
        });
      }
    }
  }

  // Cross-plane links: check all pairs from different planes
  const planes = [...byPlane.keys()].sort();
  for (let pi = 0; pi < planes.length; pi++) {
    for (let pj = pi + 1; pj < planes.length; pj++) {
      const planeA = byPlane.get(planes[pi])!;
      const planeB = byPlane.get(planes[pj])!;

      for (const satA of planeA) {
        // Find closest satellite in the other plane
        let closest: Satellite | null = null;
        let closestDist = Infinity;

        for (const satB of planeB) {
          const dist = distance3D(satA.positionAt(t), satB.positionAt(t));
          if (dist < closestDist) {
            closestDist = dist;
            closest = satB;
          }
        }

        if (closest && closestDist <= islMaxRange) {
          // Check for duplicate (since we check both directions)
          const exists = links.some(
            (l) =>
              (l.satA === satA.id && l.satB === closest!.id) ||
              (l.satA === closest!.id && l.satB === satA.id)
          );

          if (!exists) {
            const latencyMs = (closestDist / SPEED_OF_LIGHT_KMS) * 1000;
            links.push({
              satA: satA.id,
              satB: closest.id,
              linkType: 'cross_plane',
              active: true,
              distanceKm: Math.round(closestDist * 100) / 100,
              latencyMs: Math.round(latencyMs * 1000) / 1000,
            });
          }
        }
      }
    }
  }

  return links;
}

/**
 * Build adjacency list from ISL links.
 * Returns map of nodeId → [{ neighbor, linkType, latencyMs }]
 */
export function buildAdjacencyList(
  links: ISLLink[]
): Map<string, { neighbor: string; linkType: string; latencyMs: number }[]> {
  const adj = new Map<string, { neighbor: string; linkType: string; latencyMs: number }[]>();

  for (const link of links) {
    if (!link.active) continue;

    if (!adj.has(link.satA)) adj.set(link.satA, []);
    if (!adj.has(link.satB)) adj.set(link.satB, []);

    adj.get(link.satA)!.push({
      neighbor: link.satB,
      linkType: link.linkType,
      latencyMs: link.latencyMs,
    });

    adj.get(link.satB)!.push({
      neighbor: link.satA,
      linkType: link.linkType,
      latencyMs: link.latencyMs,
    });
  }

  return adj;
}
