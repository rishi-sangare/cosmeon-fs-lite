import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm } from '../../config/constellation';
import { SCENE_SCALE } from '../../config/theme';

const ISL_MAX_RANGE_SCENE = 5000 * SCENE_SCALE;
const ISL_INTRA_MULT = 3.0;

export function ISLLinks() {
  const lineRef = useRef<THREE.LineSegments>(null!);
  const geomRef = useRef<THREE.BufferGeometry>(null!);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);

  useFrame(() => {
    if (!geomRef.current) return;

    const positions: number[] = [];

    for (let i = 0; i < SATELLITES.length; i++) {
      const satA = SATELLITES[i];
      const stateA = satellites.find((s) => s.id === satA.id);
      if (stateA?.status === 'offline') continue;

      const raanA = planeRaanOffset(satA.plane, NUM_PLANES);
      const posA = satellitePositionKm(orbitalTime, satA.phase, satA.inclination, satA.radius, satA.period, raanA);
      const sxA = posA.x * SCENE_SCALE;
      const syA = posA.y * SCENE_SCALE;
      const szA = posA.z * SCENE_SCALE;

      for (let j = i + 1; j < SATELLITES.length; j++) {
        const satB = SATELLITES[j];
        const stateB = satellites.find((s) => s.id === satB.id);
        if (stateB?.status === 'offline') continue;

        const raanB = planeRaanOffset(satB.plane, NUM_PLANES);
        const posB = satellitePositionKm(orbitalTime, satB.phase, satB.inclination, satB.radius, satB.period, raanB);
        const sxB = posB.x * SCENE_SCALE;
        const syB = posB.y * SCENE_SCALE;
        const szB = posB.z * SCENE_SCALE;

        const dist = Math.sqrt(
          (sxA - sxB) ** 2 + (syA - syB) ** 2 + (szA - szB) ** 2
        );

        const samePlane = satA.plane === satB.plane;
        const maxRange = samePlane
          ? ISL_MAX_RANGE_SCENE * ISL_INTRA_MULT
          : ISL_MAX_RANGE_SCENE;

        if (dist <= maxRange) {
          positions.push(sxA, syA, szA, sxB, syB, szB);
        }
      }
    }

    geomRef.current.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3)
    );
    geomRef.current.attributes.position.needsUpdate = true;
  });

  return (
    <lineSegments ref={lineRef}>
      <bufferGeometry ref={geomRef} />
      <lineBasicMaterial color="#00f0ff" transparent opacity={0.25} />
    </lineSegments>
  );
}
