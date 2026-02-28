// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Constellation Config (frontend mirror)
// ═══════════════════════════════════════════════════════════════

export const EARTH_RADIUS_KM = 6371;
export const ORBITAL_RADIUS_KM = 6921;
export const ORBITAL_PERIOD_S = 5400; // 90 minutes
export const INCLINATION_RAD = 53 * (Math.PI / 180);

export interface SatelliteDef {
  id: string;
  name: string;
  plane: number;
  phase: number;
  inclination: number;
  radius: number;
  period: number;
}

export const SATELLITES: SatelliteDef[] = [
  { id: 'sat-p0-0', name: 'Alpha',   plane: 0, phase: 0,                    inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
  { id: 'sat-p0-1', name: 'Beta',    plane: 0, phase: (2 * Math.PI) / 3,    inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
  { id: 'sat-p0-2', name: 'Gamma',   plane: 0, phase: (4 * Math.PI) / 3,    inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
  { id: 'sat-p1-0', name: 'Delta',   plane: 1, phase: Math.PI / 3,          inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
  { id: 'sat-p1-1', name: 'Epsilon', plane: 1, phase: Math.PI,              inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
  { id: 'sat-p1-2', name: 'Zeta',    plane: 1, phase: (5 * Math.PI) / 3,    inclination: INCLINATION_RAD, radius: ORBITAL_RADIUS_KM, period: ORBITAL_PERIOD_S },
];

export const GROUND_STATION = {
  id: 'ground-0',
  lat: 28.6139,
  lon: 77.2090,
  name: 'New Delhi',
};

export const NUM_PLANES = 2;

/** Compute RAAN offset for a plane */
export function planeRaanOffset(planeIndex: number, totalPlanes: number): number {
  return (planeIndex * Math.PI) / (2 * totalPlanes);
}

/** Compute satellite position at time t (returns km, needs scene scaling) */
export function satellitePositionKm(
  t: number,
  phase: number,
  inclination: number,
  radius: number,
  period: number,
  raanOffset: number
): { x: number; y: number; z: number } {
  const angle = phase + (2 * Math.PI * t) / period;

  // Position in orbital plane
  const xOrb = radius * Math.cos(angle);
  const yOrb = radius * Math.sin(angle);

  // Apply inclination (rotate around x-axis)
  const xInc = xOrb;
  const yInc = yOrb * Math.cos(inclination);
  const zInc = yOrb * Math.sin(inclination);

  // Apply RAAN (rotate around z-axis)
  const cosR = Math.cos(raanOffset);
  const sinR = Math.sin(raanOffset);
  return {
    x: xInc * cosR - yInc * sinR,
    y: xInc * sinR + yInc * cosR,
    z: zInc,
  };
}

/** Ground station ECEF position in km */
export function groundStationPositionKm(lat: number, lon: number): { x: number; y: number; z: number } {
  const latRad = lat * (Math.PI / 180);
  const lonRad = lon * (Math.PI / 180);
  return {
    x: EARTH_RADIUS_KM * Math.cos(latRad) * Math.cos(lonRad),
    y: EARTH_RADIUS_KM * Math.cos(latRad) * Math.sin(lonRad),
    z: EARTH_RADIUS_KM * Math.sin(latRad),
  };
}
