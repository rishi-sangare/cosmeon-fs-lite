// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Contact Plan Builder
// Pre-computes all communication windows between satellite pairs
// and between ground station and satellites.
// From UPGRADE-RESEARCH.md Section 3.2-3.3
// ═══════════════════════════════════════════════════════════════

import type { Contact } from '../../../shared/types.js';
import type { Satellite } from '../orbital/satellite.js';
import type { GroundStation } from '../orbital/ground-station.js';
import { distance3D } from '../orbital/orbit-math.js';
import { CONTACT_SCAN_STEP_S, SIM_DURATION_S } from '../config.js';

/**
 * Build a complete contact plan for the constellation.
 * Scans time at fixed intervals and records all contact windows.
 */
export function buildContactPlan(
  satellites: Satellite[],
  groundStation: GroundStation,
  islMaxRange: number,
  islIntraMultiplier: number,
  simDuration: number = SIM_DURATION_S,
  scanStep: number = CONTACT_SCAN_STEP_S
): Contact[] {
  const contacts: Contact[] = [];
  const intraRange = islMaxRange * islIntraMultiplier;

  // --- Satellite-to-Satellite contacts ---
  for (let i = 0; i < satellites.length; i++) {
    for (let j = i + 1; j < satellites.length; j++) {
      const satA = satellites[i];
      const satB = satellites[j];
      const samePlane = satA.plane === satB.plane;
      const maxRange = samePlane ? intraRange : islMaxRange;
      const linkType = samePlane ? 'intra_plane' as const : 'cross_plane' as const;
      const dataRate = samePlane ? 10_000_000 : 5_000_000;

      let inContact = false;
      let contactStart = 0;

      for (let t = 0; t <= simDuration; t += scanStep) {
        const dist = distance3D(satA.positionAt(t), satB.positionAt(t));
        const connected = dist <= maxRange;

        if (connected && !inContact) {
          inContact = true;
          contactStart = t;
        } else if ((!connected || t >= simDuration) && inContact) {
          inContact = false;
          const duration = t - contactStart;
          if (duration >= scanStep) { // minimum contact duration
            // Bidirectional contacts
            contacts.push({
              source: satA.id,
              dest: satB.id,
              tStart: contactStart,
              tEnd: t,
              linkType,
              dataRateBps: dataRate,
            });
            contacts.push({
              source: satB.id,
              dest: satA.id,
              tStart: contactStart,
              tEnd: t,
              linkType,
              dataRateBps: dataRate,
            });
          }
        }
      }

      // Handle contact that extends to end of simulation
      if (inContact) {
        const duration = simDuration - contactStart;
        if (duration >= scanStep) {
          contacts.push({
            source: satA.id, dest: satB.id,
            tStart: contactStart, tEnd: simDuration,
            linkType, dataRateBps: dataRate,
          });
          contacts.push({
            source: satB.id, dest: satA.id,
            tStart: contactStart, tEnd: simDuration,
            linkType, dataRateBps: dataRate,
          });
        }
      }
    }
  }

  // --- Ground-to-Satellite contacts ---
  const gsPos = groundStation.getPosition();

  for (const sat of satellites) {
    let inContact = false;
    let contactStart = 0;

    for (let t = 0; t <= simDuration; t += scanStep) {
      const dist = distance3D(gsPos, sat.positionAt(t));
      const connected = dist <= groundStation.maxRange;

      if (connected && !inContact) {
        inContact = true;
        contactStart = t;
      } else if ((!connected || t >= simDuration) && inContact) {
        inContact = false;
        const duration = t - contactStart;
        if (duration >= scanStep) {
          contacts.push({
            source: groundStation.id,
            dest: sat.id,
            tStart: contactStart,
            tEnd: t,
            linkType: 'ground_sat',
            dataRateBps: 20_000_000,
          });
          contacts.push({
            source: sat.id,
            dest: groundStation.id,
            tStart: contactStart,
            tEnd: t,
            linkType: 'ground_sat',
            dataRateBps: 20_000_000,
          });
        }
      }
    }

    if (inContact) {
      const duration = simDuration - contactStart;
      if (duration >= scanStep) {
        contacts.push({
          source: groundStation.id, dest: sat.id,
          tStart: contactStart, tEnd: simDuration,
          linkType: 'ground_sat', dataRateBps: 20_000_000,
        });
        contacts.push({
          source: sat.id, dest: groundStation.id,
          tStart: contactStart, tEnd: simDuration,
          linkType: 'ground_sat', dataRateBps: 20_000_000,
        });
      }
    }
  }

  return contacts.sort((a, b) => a.tStart - b.tStart);
}
