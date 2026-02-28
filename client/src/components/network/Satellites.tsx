import { useRef, useMemo, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm } from '../../config/constellation';
import { SCENE_SCALE, COLORS, SAT_VISUAL_RADIUS } from '../../config/theme';
import { createSatelliteGeometry } from './SatelliteGeometry';

const STATUS_COLORS: Record<string, THREE.Color> = {
  online:   new THREE.Color(COLORS.sat.online),
  offline:  new THREE.Color(COLORS.sat.offline),
  degraded: new THREE.Color(COLORS.sat.degraded),
  relay:    new THREE.Color(COLORS.sat.relay),
};

const _dir = new THREE.Vector3();

export function SatelliteMeshes() {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorArray = useMemo(() => new Float32Array(SATELLITES.length * 3), []);
  const positionsRef = useRef<THREE.Vector3[]>(SATELLITES.map(() => new THREE.Vector3()));
  const satGeometry = useMemo(() => createSatelliteGeometry(), []);

  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);
  const setHoveredSatId = useCosmeonStore((s) => s.setHoveredSatId);
  const setSelectedSatId = useCosmeonStore((s) => s.setSelectedSatId);

  useFrame(() => {
    if (!meshRef.current) return;

    SATELLITES.forEach((sat, i) => {
      const raan = planeRaanOffset(sat.plane, NUM_PLANES);
      const pos = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);

      // Compute position and scale to visual radius
      _dir.set(pos.x * SCENE_SCALE, pos.y * SCENE_SCALE, pos.z * SCENE_SCALE).normalize();
      const sx = _dir.x * SAT_VISUAL_RADIUS;
      const sy = _dir.y * SAT_VISUAL_RADIUS;
      const sz = _dir.z * SAT_VISUAL_RADIUS;

      positionsRef.current[i].set(sx, sy, sz);

      dummy.position.set(sx, sy, sz);
      dummy.scale.setScalar(0.025);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      const satState = satellites.find((s) => s.id === sat.id);
      const status = satState?.status ?? 'online';
      const color = STATUS_COLORS[status] ?? STATUS_COLORS.online;
      colorArray[i * 3] = color.r;
      colorArray[i * 3 + 1] = color.g;
      colorArray[i * 3 + 2] = color.b;
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.geometry.setAttribute(
      'color',
      new THREE.InstancedBufferAttribute(colorArray, 3)
    );
  });

  const handlePointerMove = useCallback((e: any) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && e.instanceId < SATELLITES.length) {
      setHoveredSatId(SATELLITES[e.instanceId].id);
    }
  }, [setHoveredSatId]);

  const handlePointerLeave = useCallback(() => {
    setHoveredSatId(null);
  }, [setHoveredSatId]);

  const handleClick = useCallback((e: any) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && e.instanceId < SATELLITES.length) {
      setSelectedSatId(SATELLITES[e.instanceId].id);
    }
  }, [setSelectedSatId]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[satGeometry, undefined, SATELLITES.length]}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
    >
      <meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.85} wireframe />
    </instancedMesh>
  );
}

export function SatelliteLabels() {
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);

  const positions = useMemo(() => {
    return SATELLITES.map((sat) => {
      const raan = planeRaanOffset(sat.plane, NUM_PLANES);
      const pos = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);
      const dir = new THREE.Vector3(pos.x * SCENE_SCALE, pos.y * SCENE_SCALE, pos.z * SCENE_SCALE).normalize();
      return {
        id: sat.id,
        name: sat.name,
        x: dir.x * SAT_VISUAL_RADIUS,
        y: dir.y * SAT_VISUAL_RADIUS,
        z: dir.z * SAT_VISUAL_RADIUS,
      };
    });
  }, [orbitalTime]);

  return (
    <group>
      {positions.map((p) => {
        const satState = satellites.find((s) => s.id === p.id);
        const statusColor = COLORS.sat[satState?.status ?? 'online'] ?? COLORS.sat.online;
        return (
          <Html
            key={p.id}
            position={[p.x, p.y + 0.05, p.z]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              className="text-[9px] font-mono whitespace-nowrap"
              style={{ color: statusColor }}
            >
              {p.name}
            </div>
          </Html>
        );
      })}
    </group>
  );
}
