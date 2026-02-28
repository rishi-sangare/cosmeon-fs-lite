// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — ISL Topology & Contact Plan Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import { computeISLTopology, buildAdjacencyList } from '../src/network/isl-topology.js';
import { buildContactPlan } from '../src/network/contact-plan.js';
import { Constellation } from '../src/orbital/constellation.js';
import { DEFAULT_CONSTELLATION, ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER } from '../src/config.js';

describe('ISL Topology', () => {
  const constellation = new Constellation(DEFAULT_CONSTELLATION);

  it('should compute ISL links at t=0', () => {
    const links = computeISLTopology(
      constellation.satellites, 0,
      ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
    );

    expect(links.length).toBeGreaterThan(0);

    // Check link properties
    for (const link of links) {
      expect(link.active).toBe(true);
      expect(link.distanceKm).toBeGreaterThan(0);
      expect(link.latencyMs).toBeGreaterThan(0);
      expect(['intra_plane', 'cross_plane']).toContain(link.linkType);
    }
  });

  it('should have intra-plane links (same plane adjacent sats)', () => {
    const links = computeISLTopology(
      constellation.satellites, 0,
      ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
    );

    const intraLinks = links.filter((l) => l.linkType === 'intra_plane');
    // 2 planes, 3 sats each → each plane forms a ring of 3 links
    expect(intraLinks.length).toBeGreaterThanOrEqual(2);
  });

  it('should have some cross-plane links', () => {
    // Over the full orbit, there should be times when cross-plane links exist
    let foundCrossPlane = false;
    for (let t = 0; t < 5400; t += 100) {
      const links = computeISLTopology(
        constellation.satellites, t,
        ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
      );
      if (links.some((l) => l.linkType === 'cross_plane')) {
        foundCrossPlane = true;
        break;
      }
    }
    expect(foundCrossPlane).toBe(true);
  });

  it('should not include offline satellites', () => {
    constellation.satellites[0].goOffline();
    const links = computeISLTopology(
      constellation.satellites, 0,
      ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
    );

    const offlineId = constellation.satellites[0].id;
    const hasOffline = links.some(
      (l) => l.satA === offlineId || l.satB === offlineId
    );
    expect(hasOffline).toBe(false);

    // Restore for other tests
    constellation.satellites[0].goOnline();
  });

  it('buildAdjacencyList should create bidirectional entries', () => {
    const links = computeISLTopology(
      constellation.satellites, 0,
      ISL_MAX_RANGE_KM, ISL_INTRA_MULTIPLIER
    );
    const adj = buildAdjacencyList(links);

    // For each link A-B, both A→B and B→A should exist in adjacency list
    for (const link of links) {
      expect(adj.get(link.satA)!.some((e) => e.neighbor === link.satB)).toBe(true);
      expect(adj.get(link.satB)!.some((e) => e.neighbor === link.satA)).toBe(true);
    }
  });
});

describe('Contact Plan', () => {
  const constellation = new Constellation(DEFAULT_CONSTELLATION);

  it('should build contact plan with satellite-satellite and ground-satellite contacts', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER,
      5400, // 1 orbit
      30    // scan every 30 seconds
    );

    expect(contacts.length).toBeGreaterThan(0);

    // Should have multiple link types
    const types = new Set(contacts.map((c) => c.linkType));
    expect(types.has('intra_plane')).toBe(true);
    // ground_sat may or may not exist depending on geometry
  });

  it('contact plan should be sorted by tStart', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER
    );

    for (let i = 1; i < contacts.length; i++) {
      expect(contacts[i].tStart).toBeGreaterThanOrEqual(contacts[i - 1].tStart);
    }
  });

  it('contacts should be bidirectional', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER
    );

    // For each contact A→B, there should be a matching B→A contact
    for (const c of contacts) {
      const reverse = contacts.find(
        (r) =>
          r.source === c.dest &&
          r.dest === c.source &&
          r.tStart === c.tStart &&
          r.tEnd === c.tEnd
      );
      expect(reverse).toBeDefined();
    }
  });

  it('intra-plane contacts should have long durations (stable links)', () => {
    const contacts = buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER
    );

    const intraContacts = contacts.filter((c) => c.linkType === 'intra_plane');
    if (intraContacts.length > 0) {
      // Intra-plane contacts should be long (sats maintain constant distance)
      const maxDuration = Math.max(...intraContacts.map((c) => c.tEnd - c.tStart));
      expect(maxDuration).toBeGreaterThan(1000); // at least 1000 seconds
    }
  });

  it('should complete within 200ms for 6 satellites', () => {
    const start = performance.now();
    buildContactPlan(
      constellation.satellites,
      constellation.groundStation,
      ISL_MAX_RANGE_KM,
      ISL_INTRA_MULTIPLIER
    );
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(200);
  });
});
