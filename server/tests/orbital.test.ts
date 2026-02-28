// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Orbital Mechanics Tests
// ═══════════════════════════════════════════════════════════════

import { describe, it, expect } from 'vitest';
import {
  satellitePosition,
  groundStationPosition,
  distance3D,
  planeRaanOffset,
} from '../src/orbital/orbit-math.js';
import { Satellite } from '../src/orbital/satellite.js';
import { GroundStation } from '../src/orbital/ground-station.js';
import { Constellation } from '../src/orbital/constellation.js';
import { DEFAULT_CONSTELLATION, EARTH_RADIUS_KM, DEFAULT_ORBITAL_RADIUS_KM, DEFAULT_ORBITAL_PERIOD_S } from '../src/config.js';

describe('orbit-math', () => {
  it('satellite at t=0 with phase=0 should be at (radius, 0, 0)', () => {
    const pos = satellitePosition(0, 0, 0, 6921, 5400, 0);
    expect(pos.x).toBeCloseTo(6921, 0);
    expect(pos.y).toBeCloseTo(0, 0);
    expect(pos.z).toBeCloseTo(0, 0);
  });

  it('satellite should return to same position after one period', () => {
    const pos0 = satellitePosition(0, 1.5, 0.5, 6921, 5400, 0);
    const pos1 = satellitePosition(5400, 1.5, 0.5, 6921, 5400, 0);
    expect(pos1.x).toBeCloseTo(pos0.x, 3);
    expect(pos1.y).toBeCloseTo(pos0.y, 3);
    expect(pos1.z).toBeCloseTo(pos0.z, 3);
  });

  it('satellite should maintain constant distance from Earth center', () => {
    const radius = 6921;
    for (let t = 0; t < 5400; t += 100) {
      const pos = satellitePosition(t, 0.5, 0.8, radius, 5400, 0.3);
      const dist = Math.sqrt(pos.x ** 2 + pos.y ** 2 + pos.z ** 2);
      expect(dist).toBeCloseTo(radius, 3);
    }
  });

  it('satellites in same plane with different phases have correct relative positions', () => {
    const r = 6921;
    const p = 5400;
    // Two sats 90 degrees apart in same plane
    const pos0 = satellitePosition(0, 0, 0.5, r, p, 0);
    const pos1 = satellitePosition(0, Math.PI / 2, 0.5, r, p, 0);
    // They should be roughly sqrt(2) * r apart
    const dist = distance3D(pos0, pos1);
    expect(dist).toBeCloseTo(r * Math.SQRT2, -1);
  });

  it('ground station on equator at 0,0 should be at (EARTH_RADIUS, 0, 0)', () => {
    const pos = groundStationPosition(0, 0);
    expect(pos.x).toBeCloseTo(EARTH_RADIUS_KM, 0);
    expect(pos.y).toBeCloseTo(0, 0);
    expect(pos.z).toBeCloseTo(0, 0);
  });

  it('distance3D should compute correctly', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 3, y: 4, z: 0 };
    expect(distance3D(a, b)).toBeCloseTo(5, 10);
  });

  it('planeRaanOffset should distribute evenly', () => {
    expect(planeRaanOffset(0, 2)).toBeCloseTo(0, 10);
    expect(planeRaanOffset(1, 2)).toBeCloseTo(Math.PI / 2, 10);
  });
});

describe('Satellite class', () => {
  it('should compute position at time t', () => {
    const sat = new Satellite({
      id: 'test-sat',
      name: 'Test',
      orbital: {
        plane: 0, phase: 0,
        inclination: 0.5, radius: 6921, period: 5400,
      },
      status: 'online',
    });

    const pos = sat.positionAt(0);
    expect(pos.x).toBeDefined();
    expect(typeof pos.x).toBe('number');
  });

  it('should track online/offline status', () => {
    const sat = new Satellite({
      id: 'test-sat', name: 'Test',
      orbital: { plane: 0, phase: 0, inclination: 0.5, radius: 6921, period: 5400 },
      status: 'online',
    });

    expect(sat.isOnline()).toBe(true);
    sat.goOffline();
    expect(sat.isOnline()).toBe(false);
    sat.goOnline();
    expect(sat.isOnline()).toBe(true);
  });
});

describe('Constellation', () => {
  it('should create from default config', () => {
    const constellation = new Constellation(DEFAULT_CONSTELLATION);
    expect(constellation.satellites).toHaveLength(6);
    expect(constellation.groundStation).toBeDefined();
  });

  it('should return all positions at t=0', () => {
    const constellation = new Constellation(DEFAULT_CONSTELLATION);
    const snapshots = constellation.positionsAt(0);
    expect(snapshots).toHaveLength(6);
    for (const snap of snapshots) {
      expect(snap.position.x).toBeDefined();
      expect(snap.status).toBe('online');
    }
  });

  it('should identify some visible satellites (depends on geometry)', () => {
    const constellation = new Constellation(DEFAULT_CONSTELLATION);
    // Scan over time to find at least one visible satellite
    let foundVisible = false;
    for (let t = 0; t < DEFAULT_ORBITAL_PERIOD_S; t += 60) {
      const visible = constellation.visibleSatellites(t);
      if (visible.length > 0) {
        foundVisible = true;
        break;
      }
    }
    expect(foundVisible).toBe(true);
  });

  it('should handle failure and recovery', () => {
    const constellation = new Constellation(DEFAULT_CONSTELLATION);
    constellation.failSatellites(['sat-p0-0', 'sat-p0-1']);
    expect(constellation.onlineSatellites()).toHaveLength(4);

    constellation.recoverSatellites(['sat-p0-0']);
    expect(constellation.onlineSatellites()).toHaveLength(5);
  });
});
