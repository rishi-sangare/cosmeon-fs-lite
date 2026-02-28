// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Contact Graph Routing (CGR)
// Time-dependent Dijkstra over pre-computed contact plan.
// From UPGRADE-RESEARCH.md Section 3.3 / 8.4
// ═══════════════════════════════════════════════════════════════

import type { Contact, Route } from '../../../shared/types.js';
import { MinHeap } from './min-heap.js';
import {
  LATENCY_GROUND_SAT_S,
  LATENCY_INTRA_PLANE_S,
  LATENCY_CROSS_PLANE_S,
} from '../config.js';

/**
 * Estimate propagation delay based on link type (seconds).
 */
function estimateDelay(linkType: Contact['linkType']): number {
  switch (linkType) {
    case 'ground_sat':  return LATENCY_GROUND_SAT_S;
    case 'intra_plane': return LATENCY_INTRA_PLANE_S;
    case 'cross_plane': return LATENCY_CROSS_PLANE_S;
    default:            return 0.020;
  }
}

/**
 * Build a contact index: source → contacts sorted by tStart.
 * This is reusable across multiple route queries on the same contact plan.
 */
export function buildContactIndex(contacts: Contact[]): Map<string, Contact[]> {
  const index = new Map<string, Contact[]>();
  for (const c of contacts) {
    if (!index.has(c.source)) index.set(c.source, []);
    index.get(c.source)!.push(c);
  }
  // Sort each source's contacts by tStart for efficiency
  for (const list of index.values()) {
    list.sort((a, b) => a.tStart - b.tStart);
  }
  return index;
}

/**
 * Contact Graph Routing — time-dependent Dijkstra.
 *
 * Finds the earliest-arrival path from source to destination,
 * given a set of contacts and a current simulation time.
 *
 * @param source       Source node ID (e.g., 'ground-0')
 * @param destination  Destination node ID (e.g., 'sat-p0-2')
 * @param tNow         Current simulation time in seconds
 * @param contacts     Full contact plan (or pre-built index)
 * @param contactIndex Optional pre-built contact index for performance
 * @returns Route with path, total latency, and hop count — or null if unreachable
 */
export function cgrRoute(
  source: string,
  destination: string,
  tNow: number,
  contacts: Contact[],
  contactIndex?: Map<string, Contact[]>
): Route | null {
  // Build index if not provided
  const index = contactIndex ?? buildContactIndex(contacts);

  // Arrival times: node → earliest arrival time
  const arrivalTime = new Map<string, number>();
  const previous = new Map<string, { node: string; departTime: number; linkType: Contact['linkType'] }>();
  const visited = new Set<string>();

  arrivalTime.set(source, tNow);

  // Min-heap: [arrivalTime, nodeId]
  const pq = new MinHeap<[number, string]>((item) => item[0]);
  pq.push([tNow, source]);

  while (!pq.isEmpty()) {
    const [tArr, current] = pq.pop()!;

    if (visited.has(current)) continue;
    visited.add(current);

    if (current === destination) break;

    // Explore all contacts from current node
    const outgoing = index.get(current) ?? [];
    for (const contact of outgoing) {
      const neighbor = contact.dest;
      if (visited.has(neighbor)) continue;

      // Skip contacts that have already ended
      if (tArr > contact.tEnd) continue;

      // Depart at max(arrival, contact start)
      const tDepart = Math.max(tArr, contact.tStart);

      // Propagation delay
      const delay = estimateDelay(contact.linkType);
      const tArriveNeighbor = tDepart + delay;

      if (tArriveNeighbor < (arrivalTime.get(neighbor) ?? Infinity)) {
        arrivalTime.set(neighbor, tArriveNeighbor);
        previous.set(neighbor, {
          node: current,
          departTime: tDepart,
          linkType: contact.linkType,
        });
        pq.push([tArriveNeighbor, neighbor]);
      }
    }
  }

  // Reconstruct path
  const destArrival = arrivalTime.get(destination);
  if (destArrival === undefined || destArrival === Infinity) return null;

  const path: Route['path'] = [];
  let node = destination;
  while (node !== source) {
    const prev = previous.get(node);
    if (!prev) return null; // safety check
    path.push({ nodeId: node, arrivalTime: arrivalTime.get(node)! });
    node = prev.node;
  }
  path.push({ nodeId: source, arrivalTime: tNow });
  path.reverse();

  return {
    path,
    totalLatencyMs: (destArrival - tNow) * 1000, // convert seconds to ms
    hopCount: path.length - 1,
  };
}

/**
 * Find all reachable nodes from a source at a given time.
 * Useful for determining which satellites can be reached for download.
 */
export function reachableNodes(
  source: string,
  tNow: number,
  contacts: Contact[],
  contactIndex?: Map<string, Contact[]>
): Map<string, Route> {
  const index = contactIndex ?? buildContactIndex(contacts);
  const routes = new Map<string, Route>();

  // Collect all unique node IDs from the contact plan
  const allNodes = new Set<string>();
  for (const c of contacts) {
    allNodes.add(c.source);
    allNodes.add(c.dest);
  }

  for (const dest of allNodes) {
    if (dest === source) continue;
    const route = cgrRoute(source, dest, tNow, contacts, index);
    if (route) routes.set(dest, route);
  }

  return routes;
}
