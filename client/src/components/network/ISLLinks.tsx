import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm } from '../../config/constellation';
import { SCENE_SCALE, SAT_VISUAL_RADIUS } from '../../config/theme';

const ISL_MAX_RANGE_SCENE = 5000 * SCENE_SCALE;
const ISL_INTRA_MULT = 3.0;

const _dir = new THREE.Vector3();

export function ISLLinks() {
  const idleLineRef = useRef<THREE.LineSegments>(null!);
  const idleGeomRef = useRef<THREE.BufferGeometry>(null!);
  const activeLineRef = useRef<THREE.LineSegments>(null!);
  const activeGeomRef = useRef<THREE.BufferGeometry>(null!);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);
  const transfers = useCosmeonStore((s) => s.transfers);

  useFrame(() => {
    if (!idleGeomRef.current || !activeGeomRef.current) return;

    // Build set of active node pairs from transfers
    const activeLinks = new Set<string>();
    for (const t of transfers) {
      if (t.active) {
        activeLinks.add(`${t.fromId}:${t.toId}`);
        activeLinks.add(`${t.toId}:${t.fromId}`);
      }
    }

    const idlePositions: number[] = [];
    const activePositions: number[] = [];

    for (let i = 0; i < SATELLITES.length; i++) {
      const satA = SATELLITES[i];
      const stateA = satellites.find((s) => s.id === satA.id);
      if (stateA?.status === 'offline') continue;

      const raanA = planeRaanOffset(satA.plane, NUM_PLANES);
      const posA = satellitePositionKm(orbitalTime, satA.phase, satA.inclination, satA.radius, satA.period, raanA);
      // Apply visual radius scaling
      _dir.set(posA.x * SCENE_SCALE, posA.y * SCENE_SCALE, posA.z * SCENE_SCALE).normalize();
      const sxA = _dir.x * SAT_VISUAL_RADIUS;
      const syA = _dir.y * SAT_VISUAL_RADIUS;
      const szA = _dir.z * SAT_VISUAL_RADIUS;

      for (let j = i + 1; j < SATELLITES.length; j++) {
        const satB = SATELLITES[j];
        const stateB = satellites.find((s) => s.id === satB.id);
        if (stateB?.status === 'offline') continue;

        const raanB = planeRaanOffset(satB.plane, NUM_PLANES);
        const posB = satellitePositionKm(orbitalTime, satB.phase, satB.inclination, satB.radius, satB.period, raanB);
        _dir.set(posB.x * SCENE_SCALE, posB.y * SCENE_SCALE, posB.z * SCENE_SCALE).normalize();
        const sxB = _dir.x * SAT_VISUAL_RADIUS;
        const syB = _dir.y * SAT_VISUAL_RADIUS;
        const szB = _dir.z * SAT_VISUAL_RADIUS;

        const dist = Math.sqrt(
          (sxA - sxB) ** 2 + (syA - syB) ** 2 + (szA - szB) ** 2
        );

        const samePlane = satA.plane === satB.plane;
        const maxRange = samePlane
          ? ISL_MAX_RANGE_SCENE * ISL_INTRA_MULT
          : ISL_MAX_RANGE_SCENE;

        // Scale the max range proportionally to the visual radius increase
        const rangeScale = SAT_VISUAL_RADIUS / (6921 * SCENE_SCALE);

        if (dist <= maxRange * rangeScale) {
          const linkKey = `${satA.id}:${satB.id}`;
          const isActive = activeLinks.has(linkKey) || activeLinks.has(`${satB.id}:${satA.id}`);

          if (isActive) {
            activePositions.push(sxA, syA, szA, sxB, syB, szB);
          }
          idlePositions.push(sxA, syA, szA, sxB, syB, szB);
        }
      }
    }

    idleGeomRef.current.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(idlePositions, 3)
    );
    idleGeomRef.current.attributes.position.needsUpdate = true;

    activeGeomRef.current.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(activePositions, 3)
    );
    activeGeomRef.current.attributes.position.needsUpdate = true;
  });

  return (
    <group>
      {/* Idle links - visible */}
      <lineSegments ref={idleLineRef}>
        <bufferGeometry ref={idleGeomRef} />
        <lineBasicMaterial color="#00f0ff" transparent opacity={0.25} />
      </lineSegments>
      {/* Active links - glowing */}
      <lineSegments ref={activeLineRef}>
        <bufferGeometry ref={activeGeomRef} />
        <lineBasicMaterial
          color="#00f0ff"
          transparent
          opacity={0.6}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
