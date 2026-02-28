// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Configuration Constants
// ═══════════════════════════════════════════════════════════════

import type { ConstellationConfig } from '../../shared/types.js';

// --- Engine Defaults ---
export const CHUNK_SIZE = 256 * 1024; // 256KB
export const DEFAULT_ERASURE_K = 4;
export const DEFAULT_ERASURE_M = 2;
export const VIRTUAL_NODES_PER_SAT = 150;
export const HASH_RING_SIZE = 2 ** 32;

// --- Orbital Defaults ---
export const EARTH_RADIUS_KM = 6371;
export const DEFAULT_ALTITUDE_KM = 550;
export const DEFAULT_ORBITAL_RADIUS_KM = EARTH_RADIUS_KM + DEFAULT_ALTITUDE_KM; // 6921
export const DEFAULT_ORBITAL_PERIOD_S = 5400; // 90 minutes
export const DEFAULT_INCLINATION_DEG = 53;
export const DEFAULT_INCLINATION_RAD = DEFAULT_INCLINATION_DEG * (Math.PI / 180);

// --- ISL Defaults ---
// With 3 sats per plane at 120° spacing, chord distance ≈ 2·r·sin(60°) ≈ 11,988 km
// ISL_MAX_RANGE_KM × ISL_INTRA_MULTIPLIER must exceed this for intra-plane links
export const ISL_MAX_RANGE_KM = 5000;
export const ISL_INTRA_MULTIPLIER = 3.0;
// Ground visibility: at 550km altitude, geometric horizon ≈ 2700km
export const GROUND_MAX_RANGE_KM = 3500;
export const CONTACT_SCAN_STEP_S = 30; // seconds between contact plan scan steps

// --- Simulation ---
export const SIM_DURATION_S = 5400; // one full orbit
export const SPEED_OF_LIGHT_KMS = 299792; // km/s

// --- Latency estimates (seconds) ---
export const LATENCY_GROUND_SAT_S = 0.005;   // 5ms
export const LATENCY_INTRA_PLANE_S = 0.010;  // 10ms
export const LATENCY_CROSS_PLANE_S = 0.015;  // 15ms

// --- Server ---
export const SERVER_PORT = Number(process.env.PORT) || 4000;
export const UPLOAD_MAX_SIZE = 50 * 1024 * 1024; // 50MB

// --- Storage paths ---
export const DB_PATH = './data/cosmeon.db';
export const STORAGE_ROOT = './data/storage/nodes';

// --- Default Constellation (6 satellites, 2 planes) ---
export const DEFAULT_CONSTELLATION: ConstellationConfig = {
  satellites: [
    // Plane 0: 3 satellites evenly spaced (120 degrees apart)
    {
      id: 'sat-p0-0', name: 'Alpha',
      orbital: { plane: 0, phase: 0, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
    {
      id: 'sat-p0-1', name: 'Beta',
      orbital: { plane: 0, phase: (2 * Math.PI) / 3, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
    {
      id: 'sat-p0-2', name: 'Gamma',
      orbital: { plane: 0, phase: (4 * Math.PI) / 3, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
    // Plane 1: 3 satellites, RAAN offset by 60 degrees
    {
      id: 'sat-p1-0', name: 'Delta',
      orbital: { plane: 1, phase: Math.PI / 3, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
    {
      id: 'sat-p1-1', name: 'Epsilon',
      orbital: { plane: 1, phase: Math.PI, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
    {
      id: 'sat-p1-2', name: 'Zeta',
      orbital: { plane: 1, phase: (5 * Math.PI) / 3, inclination: DEFAULT_INCLINATION_RAD, radius: DEFAULT_ORBITAL_RADIUS_KM, period: DEFAULT_ORBITAL_PERIOD_S },
      status: 'online',
    },
  ],
  groundStation: {
    id: 'ground-0',
    lat: 28.6139,   // New Delhi
    lon: 77.2090,
    elevationMin: 10,
    maxRange: GROUND_MAX_RANGE_KM,
  },
  islMaxRange: ISL_MAX_RANGE_KM,
  islIntraMultiplier: ISL_INTRA_MULTIPLIER,
  erasure: { k: DEFAULT_ERASURE_K, m: DEFAULT_ERASURE_M },
};
