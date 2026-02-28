// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Satellite Class
// Wraps orbital parameters with position computation and status.
// ═══════════════════════════════════════════════════════════════

import type { Position3D, SatelliteConfig } from '../../../shared/types.js';
import { satellitePosition, planeRaanOffset } from './orbit-math.js';

export class Satellite {
  readonly id: string;
  readonly name: string;
  readonly plane: number;
  readonly phase: number;
  readonly inclination: number;
  readonly radius: number;
  readonly period: number;
  private raanOffset: number;
  status: 'online' | 'offline' | 'degraded';

  constructor(config: SatelliteConfig, totalPlanes: number = 2) {
    this.id = config.id;
    this.name = config.name;
    this.plane = config.orbital.plane;
    this.phase = config.orbital.phase;
    this.inclination = config.orbital.inclination;
    this.radius = config.orbital.radius;
    this.period = config.orbital.period;
    this.raanOffset = planeRaanOffset(this.plane, totalPlanes);
    this.status = config.status;
  }

  /** Compute 3D position at simulation time t */
  positionAt(t: number): Position3D {
    return satellitePosition(
      t,
      this.phase,
      this.inclination,
      this.radius,
      this.period,
      this.raanOffset
    );
  }

  /** Check if satellite is operational */
  isOnline(): boolean {
    return this.status === 'online';
  }

  /** Take satellite offline */
  goOffline(): void {
    this.status = 'offline';
  }

  /** Bring satellite back online */
  goOnline(): void {
    this.status = 'online';
  }
}
