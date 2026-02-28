// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Constellation Manager
// Manages all satellites + ground station as a unit.
// ═══════════════════════════════════════════════════════════════

import type { ConstellationConfig, Position3D } from '../../../shared/types.js';
import { Satellite } from './satellite.js';
import { GroundStation } from './ground-station.js';

export interface SatelliteSnapshot {
  id: string;
  name: string;
  plane: number;
  status: string;
  position: Position3D;
}

export class Constellation {
  readonly satellites: Satellite[];
  readonly groundStation: GroundStation;
  private totalPlanes: number;

  constructor(config: ConstellationConfig) {
    // Determine number of unique planes
    const planes = new Set(config.satellites.map((s) => s.orbital.plane));
    this.totalPlanes = planes.size;

    this.satellites = config.satellites.map(
      (s) => new Satellite(s, this.totalPlanes)
    );
    this.groundStation = new GroundStation(config.groundStation);
  }

  /** Get all satellite positions at time t */
  positionsAt(t: number): SatelliteSnapshot[] {
    return this.satellites.map((sat) => ({
      id: sat.id,
      name: sat.name,
      plane: sat.plane,
      status: sat.status,
      position: sat.positionAt(t),
    }));
  }

  /** Get satellites visible from ground at time t */
  visibleSatellites(t: number): Satellite[] {
    return this.groundStation.visibleSatellites(this.satellites, t);
  }

  /** Get online satellites */
  onlineSatellites(): Satellite[] {
    return this.satellites.filter((s) => s.isOnline());
  }

  /** Get satellite by ID */
  getSatellite(id: string): Satellite | undefined {
    return this.satellites.find((s) => s.id === id);
  }

  /** Take satellites offline by IDs */
  failSatellites(ids: string[]): void {
    for (const id of ids) {
      const sat = this.getSatellite(id);
      if (sat) sat.goOffline();
    }
  }

  /** Recover satellites by IDs */
  recoverSatellites(ids: string[]): void {
    for (const id of ids) {
      const sat = this.getSatellite(id);
      if (sat) sat.goOnline();
    }
  }
}
