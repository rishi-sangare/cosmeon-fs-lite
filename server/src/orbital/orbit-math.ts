// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Orbital Mathematics
// Simplified Keplerian circular orbit computations.
// ═══════════════════════════════════════════════════════════════

import type { Position3D } from '../../../shared/types.js';
import { EARTH_RADIUS_KM, SPEED_OF_LIGHT_KMS } from '../config.js';

/**
 * Compute satellite position at time t using simplified Keplerian orbit.
 *
 * Model: circular orbit with inclination and RAAN (right ascension of ascending node).
 * For orbital planes, we use RAAN offset — plane 0 has RAAN=0, plane 1 has RAAN offset.
 *
 * @param t - simulation time in seconds
 * @param phase - initial phase angle (radians)
 * @param inclination - orbital inclination (radians)
 * @param radius - orbital radius from Earth center (km)
 * @param period - orbital period (seconds)
 * @param raanOffset - RAAN offset for this orbital plane (radians)
 */
export function satellitePosition(
  t: number,
  phase: number,
  inclination: number,
  radius: number,
  period: number,
  raanOffset: number = 0
): Position3D {
  const omega = (2 * Math.PI) / period; // angular velocity
  const angle = omega * t + phase;

  // Position in orbital plane
  const xOrbit = radius * Math.cos(angle);
  const yOrbit = radius * Math.sin(angle);

  // Rotate by inclination (around x-axis) then RAAN (around z-axis)
  const cosI = Math.cos(inclination);
  const sinI = Math.sin(inclination);
  const cosR = Math.cos(raanOffset);
  const sinR = Math.sin(raanOffset);

  // First rotate by inclination: y stays in orbital plane, z is out of plane
  const xIncl = xOrbit;
  const yIncl = yOrbit * cosI;
  const zIncl = yOrbit * sinI;

  // Then rotate by RAAN around z-axis
  const x = xIncl * cosR - yIncl * sinR;
  const y = xIncl * sinR + yIncl * cosR;
  const z = zIncl;

  return { x, y, z };
}

/**
 * Compute ground station position in ECEF coordinates.
 * Simplified: Earth is a perfect sphere, no rotation for simulation simplicity.
 * (Earth rotation can be added later by rotating by omega_earth * t)
 */
export function groundStationPosition(
  lat: number,   // degrees
  lon: number,   // degrees
): Position3D {
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;

  return {
    x: EARTH_RADIUS_KM * Math.cos(latRad) * Math.cos(lonRad),
    y: EARTH_RADIUS_KM * Math.cos(latRad) * Math.sin(lonRad),
    z: EARTH_RADIUS_KM * Math.sin(latRad),
  };
}

/**
 * Euclidean distance between two 3D positions.
 */
export function distance3D(a: Position3D, b: Position3D): number {
  return Math.sqrt(
    (a.x - b.x) ** 2 +
    (a.y - b.y) ** 2 +
    (a.z - b.z) ** 2
  );
}

/**
 * Check if a satellite is visible from a ground station.
 * Simplified: uses distance threshold instead of elevation angle.
 */
export function isVisible(
  groundPos: Position3D,
  satPos: Position3D,
  maxRange: number
): boolean {
  return distance3D(groundPos, satPos) <= maxRange;
}

/**
 * Estimate propagation delay between two points.
 * Uses speed of light in vacuum (laser ISL).
 */
export function propagationDelay(a: Position3D, b: Position3D): number {
  const dist = distance3D(a, b);
  return dist / SPEED_OF_LIGHT_KMS; // seconds
}

/**
 * Get the RAAN offset for an orbital plane index.
 * Distributes planes evenly across 180 degrees (polar) or 360 degrees.
 */
export function planeRaanOffset(planeIndex: number, totalPlanes: number): number {
  return (planeIndex * Math.PI) / totalPlanes;
}
