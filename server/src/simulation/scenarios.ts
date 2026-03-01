// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Scenario Presets
// 6 pre-configured scenarios from BACKEND-PLAN.md Section 9
// ═══════════════════════════════════════════════════════════════

import type { ScenarioConfig } from '../../../shared/types.js';

export const SCENARIOS: Record<string, ScenarioConfig> = {
  golden_path: {
    id: 'golden_path',
    name: 'Golden Path',
    description: 'Perfect conditions — all satellites online, all links active',
    failures: [],
  },

  partial_eclipse: {
    id: 'partial_eclipse',
    name: 'Partial Eclipse',
    description: "2 satellites lose power in Earth's shadow",
    failures: [
      {
        type: 'IMPACT',
        ts: 1200,
        event: 'eclipse',
        affectedSats: ['sat-p0-2', 'sat-p1-1'],
        description: "Satellites enter Earth's shadow — power loss",
      },
    ],
  },

  solar_flare: {
    id: 'solar_flare',
    name: 'Solar Flare',
    description: 'Solar flare disables 2 satellites — erasure coding saves the day',
    failures: [
      {
        type: 'IMPACT',
        ts: 800,
        event: 'solar_flare',
        affectedSats: ['sat-p0-1', 'sat-p1-2'],
        description: 'Sudden radiation event knocks out 2 satellites',
      },
    ],
  },

  cascade_failure: {
    id: 'cascade_failure',
    name: 'Cascade Failure',
    description: 'Cascading hardware failure across orbital planes',
    failures: [
      {
        type: 'IMPACT',
        ts: 600,
        event: 'hardware',
        affectedSats: ['sat-p0-2'],
        description: 'Hardware malfunction takes satellite offline',
      },
      {
        type: 'IMPACT',
        ts: 900,
        event: 'cascade',
        affectedSats: ['sat-p1-0'],
        description: 'Neighboring satellite fails due to cascade effect',
      },
    ],
  },

  orbital_shift: {
    id: 'orbital_shift',
    name: 'Orbital Shift',
    description: 'Satellite orbital correction changes ISL topology',
    failures: [],
    modifications: [
      { ts: 400, sat: 'sat-p0-1', newPhase: 1.2 },
    ],
  },

  data_mule: {
    id: 'data_mule',
    name: 'Data Mule',
    description: 'Most satellites out of range — data must physically orbit to you',
    failures: [
      {
        type: 'IMPACT',
        ts: 0,
        event: 'geometry',
        affectedSats: ['sat-p0-1', 'sat-p0-2', 'sat-p1-2'],
        description: 'Multiple satellites out of range at simulation start',
      },
    ],
  },

  satellite_recovery: {
    id: 'satellite_recovery',
    name: 'Satellite Recovery',
    description: 'A random offline satellite reboots and comes back online',
    failures: [],
    isRecovery: true,
  },
};

export function getScenario(id: string): ScenarioConfig | undefined {
  return SCENARIOS[id];
}

export function listScenarios(): ScenarioConfig[] {
  return Object.values(SCENARIOS);
}
