// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Ground Station
// Fixed position on Earth's surface with visibility cone.
// ═══════════════════════════════════════════════════════════════

import type { Position3D, GroundStationConfig } from '../../../shared/types.js';
import { groundStationPosition, isVisible } from './orbit-math.js';
import type { Satellite } from './satellite.js';

export class GroundStation {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly maxRange: number;
  private position: Position3D;

  constructor(config: GroundStationConfig) {
    this.id = config.id;
    this.lat = config.lat;
    this.lon = config.lon;
    this.maxRange = config.maxRange;
    this.position = groundStationPosition(config.lat, config.lon);
  }

  /** Get ground station 3D position */
  getPosition(): Position3D {
    return this.position;
  }

  /** Check if a satellite is visible from this ground station at time t */
  canSee(satellite: Satellite, t: number): boolean {
    if (!satellite.isOnline()) return false;
    const satPos = satellite.positionAt(t);
    return isVisible(this.position, satPos, this.maxRange);
  }

  /** Get all visible satellites at time t */
  visibleSatellites(satellites: Satellite[], t: number): Satellite[] {
    return satellites.filter((sat) => this.canSee(sat, t));
  }
}
