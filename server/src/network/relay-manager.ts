// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Relay Manager
// Orchestrates chunk retrieval via direct, relay, or DTN paths.
// From UPGRADE-RESEARCH.md Section 4.2 / 8.4
// ═══════════════════════════════════════════════════════════════

import type {
  Contact, Route, RouteEvent, XferEvent, DtnEvent, CosmeonEvent,
} from '../../../shared/types.js';
import type { Satellite } from '../orbital/satellite.js';
import type { GroundStation } from '../orbital/ground-station.js';
import { cgrRoute, buildContactIndex } from './cgr-router.js';

export interface ChunkLocation {
  chunkId: string;
  chunkIndex: number;
  nodeId: string;       // satellite storing this chunk
  isParity: boolean;
}

export interface FetchPlan {
  direct: ChunkFetchRequest[];
  relay: ChunkFetchRequest[];
  unreachable: ChunkFetchRequest[];
}

export interface ChunkFetchRequest {
  chunkId: string;
  chunkIndex: number;
  nodeId: string;
  isParity: boolean;
  method: 'direct' | 'relay' | 'dtn_wait';
  route?: Route;
}

export interface RelayResult {
  fetchPlan: FetchPlan;
  fetchOrder: ChunkFetchRequest[];  // which chunks to actually fetch (first k reachable)
  events: CosmeonEvent[];
  stats: {
    directCount: number;
    relayCount: number;
    unreachableCount: number;
    totalReachable: number;
  };
}

/**
 * Classify each chunk location as direct, relay, or unreachable
 * and determine optimal fetch order.
 *
 * @param chunkLocations  Where each chunk lives
 * @param groundStation   Ground station (download origin)
 * @param satellites      All satellites (for visibility check)
 * @param contacts        Pre-computed contact plan
 * @param tNow            Current simulation time
 * @param k               Number of data shards needed for reconstruction
 */
export function planChunkFetch(
  chunkLocations: ChunkLocation[],
  groundStation: GroundStation,
  satellites: Satellite[],
  contacts: Contact[],
  tNow: number,
  k: number,
  baseTs?: number
): RelayResult {
  const events: CosmeonEvent[] = [];
  baseTs = baseTs ?? Date.now();
  let tsOffset = 0;

  const contactIndex = buildContactIndex(contacts);

  const direct: ChunkFetchRequest[] = [];
  const relay: ChunkFetchRequest[] = [];
  const unreachable: ChunkFetchRequest[] = [];

  // Classify each chunk
  for (const loc of chunkLocations) {
    const sat = satellites.find((s) => s.id === loc.nodeId);

    // Check direct visibility
    if (sat && sat.isOnline() && groundStation.canSee(sat, tNow)) {
      direct.push({
        chunkId: loc.chunkId,
        chunkIndex: loc.chunkIndex,
        nodeId: loc.nodeId,
        isParity: loc.isParity,
        method: 'direct',
      });
    } else if (sat && sat.isOnline()) {
      // Try to find relay route via CGR
      const route = cgrRoute(
        groundStation.id,
        loc.nodeId,
        tNow,
        contacts,
        contactIndex
      );

      if (route) {
        relay.push({
          chunkId: loc.chunkId,
          chunkIndex: loc.chunkIndex,
          nodeId: loc.nodeId,
          isParity: loc.isParity,
          method: 'relay',
          route,
        });
      } else {
        unreachable.push({
          chunkId: loc.chunkId,
          chunkIndex: loc.chunkIndex,
          nodeId: loc.nodeId,
          isParity: loc.isParity,
          method: 'dtn_wait',
        });
      }
    } else {
      // Satellite offline — unreachable
      unreachable.push({
        chunkId: loc.chunkId,
        chunkIndex: loc.chunkIndex,
        nodeId: loc.nodeId,
        isParity: loc.isParity,
        method: 'dtn_wait',
      });
    }
  }

  // Sort relay by latency (fastest first)
  relay.sort((a, b) => (a.route!.totalLatencyMs) - (b.route!.totalLatencyMs));

  // Determine fetch order: prefer direct, then relay (up to k total)
  const fetchOrder: ChunkFetchRequest[] = [];
  for (const req of direct) {
    if (fetchOrder.length >= k) break;
    fetchOrder.push(req);
  }
  for (const req of relay) {
    if (fetchOrder.length >= k) break;
    fetchOrder.push(req);
  }

  // Generate events
  for (const req of fetchOrder) {
    tsOffset += 1;

    if (req.method === 'direct') {
      // ROUTE event: direct single-hop
      const routeEvent: RouteEvent = {
        type: 'ROUTE',
        ts: baseTs + tsOffset,
        chunkIndex: req.chunkIndex,
        path: [groundStation.id, req.nodeId],
        hops: 1,
        method: 'direct',
        latencyMs: 5, // ground-sat latency
      };
      events.push(routeEvent);

      // XFER start event (progress=0) — creates the particle
      tsOffset += 1;
      const xferStart: XferEvent = {
        type: 'XFER',
        ts: baseTs + tsOffset,
        chunkIndex: req.chunkIndex,
        from: req.nodeId,
        to: groundStation.id,
        hopType: 'ground_sat',
        progress: 0,
        totalHops: 1,
        currentHop: 0,
      };
      events.push(xferStart);

      // XFER completion event
      tsOffset += 1;
      const xferEvent: XferEvent = {
        type: 'XFER',
        ts: baseTs + tsOffset,
        chunkIndex: req.chunkIndex,
        from: req.nodeId,
        to: groundStation.id,
        hopType: 'ground_sat',
        progress: 1.0,
        totalHops: 1,
        currentHop: 1,
      };
      events.push(xferEvent);
    } else if (req.method === 'relay' && req.route) {
      // ROUTE event: multi-hop relay
      const routeEvent: RouteEvent = {
        type: 'ROUTE',
        ts: baseTs + tsOffset,
        chunkIndex: req.chunkIndex,
        path: req.route.path.map((p) => p.nodeId),
        hops: req.route.hopCount,
        method: 'relay',
        latencyMs: req.route.totalLatencyMs,
      };
      events.push(routeEvent);

      // XFER events for each hop (reverse: sat → ... → ground)
      const reversePath = [...req.route.path].reverse();

      // Emit start event (progress=0) for the first hop to create the particle
      {
        tsOffset += 1;
        const from = reversePath[0].nodeId;
        const to = reversePath[1].nodeId;
        let hopType: XferEvent['hopType'] = 'cross_plane';
        if (from === groundStation.id || to === groundStation.id) {
          hopType = 'ground_sat';
        } else {
          const satFrom = satellites.find((s) => s.id === from);
          const satTo = satellites.find((s) => s.id === to);
          if (satFrom && satTo && satFrom.plane === satTo.plane) {
            hopType = 'intra_plane';
          }
        }
        const xferStart: XferEvent = {
          type: 'XFER',
          ts: baseTs + tsOffset,
          chunkIndex: req.chunkIndex,
          from,
          to,
          hopType,
          progress: 0,
          totalHops: reversePath.length - 1,
          currentHop: 0,
        };
        events.push(xferStart);
      }

      for (let h = 0; h < reversePath.length - 1; h++) {
        tsOffset += 1;
        const from = reversePath[h].nodeId;
        const to = reversePath[h + 1].nodeId;

        // Determine hop type
        let hopType: XferEvent['hopType'] = 'cross_plane';
        if (from === groundStation.id || to === groundStation.id) {
          hopType = 'ground_sat';
        } else {
          // Check if same plane
          const satFrom = satellites.find((s) => s.id === from);
          const satTo = satellites.find((s) => s.id === to);
          if (satFrom && satTo && satFrom.plane === satTo.plane) {
            hopType = 'intra_plane';
          }
        }

        const xferEvent: XferEvent = {
          type: 'XFER',
          ts: baseTs + tsOffset,
          chunkIndex: req.chunkIndex,
          from,
          to,
          hopType,
          progress: (h + 1) / (reversePath.length - 1),
          totalHops: reversePath.length - 1,
          currentHop: h + 1,
        };
        events.push(xferEvent);
      }
    }
  }

  // DTN events for unreachable chunks
  for (const req of unreachable) {
    tsOffset += 1;
    // Find the next contact window for this sat
    const eta = findNextContact(groundStation.id, req.nodeId, contacts, tNow);

    const dtnEvent: DtnEvent = {
      type: 'DTN',
      ts: baseTs + tsOffset,
      chunkIndex: req.chunkIndex,
      carrier: req.nodeId,
      eta: eta ?? tNow + 3600, // fallback: 1 hour
      method: 'store_forward',
    };
    events.push(dtnEvent);
  }

  return {
    fetchPlan: { direct, relay, unreachable },
    fetchOrder,
    events,
    stats: {
      directCount: direct.length,
      relayCount: relay.length,
      unreachableCount: unreachable.length,
      totalReachable: direct.length + relay.length,
    },
  };
}

/**
 * Find the next contact window between source and dest after tNow.
 * Searches for direct contacts or contacts reachable within 2 hops.
 */
function findNextContact(
  source: string,
  dest: string,
  contacts: Contact[],
  tNow: number
): number | null {
  // Direct contact
  for (const c of contacts) {
    if (c.source === source && c.dest === dest && c.tStart > tNow) {
      return c.tStart;
    }
  }
  // Any contact reaching dest
  for (const c of contacts) {
    if (c.dest === dest && c.tStart > tNow) {
      return c.tStart;
    }
  }
  return null;
}
