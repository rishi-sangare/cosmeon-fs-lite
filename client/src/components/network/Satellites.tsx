import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm } from '../../config/constellation';
import { SCENE_SCALE, COLORS } from '../../config/theme';

const STATUS_COLORS: Record<string, THREE.Color> = {
  online:   new THREE.Color(COLORS.sat.online),
  offline:  new THREE.Color(COLORS.sat.offline),
  degraded: new THREE.Color(COLORS.sat.degraded),
  relay:    new THREE.Color(COLORS.sat.relay),
};

export function SatelliteMeshes() {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorArray = useMemo(() => new Float32Array(SATELLITES.length * 3), []);
  const positionsRef = useRef<THREE.Vector3[]>(SATELLITES.map(() => new THREE.Vector3()));

  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);

  useFrame(() => {
    if (!meshRef.current) return;

    SATELLITES.forEach((sat, i) => {
      const raan = planeRaanOffset(sat.plane, NUM_PLANES);
      const pos = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);

      // Scale to scene units
      const sx = pos.x * SCENE_SCALE;
      const sy = pos.y * SCENE_SCALE;
      const sz = pos.z * SCENE_SCALE;

      positionsRef.current[i].set(sx, sy, sz);

      dummy.position.set(sx, sy, sz);
      dummy.scale.setScalar(0.03);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      // Color by status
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

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, SATELLITES.length]}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshBasicMaterial vertexColors toneMapped={false} />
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
      return {
        id: sat.id,
        name: sat.name,
        x: pos.x * SCENE_SCALE,
        y: pos.y * SCENE_SCALE,
        z: pos.z * SCENE_SCALE,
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
