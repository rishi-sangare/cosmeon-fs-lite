import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, groundStationPositionKm, GROUND_STATION } from '../../config/constellation';
import { SCENE_SCALE, COLORS } from '../../config/theme';

const POOL_SIZE = 40;

const HOP_COLORS: Record<string, THREE.Color> = {
  ground_sat:  new THREE.Color(COLORS.xfer.direct),
  intra_plane: new THREE.Color(COLORS.xfer.relay),
  cross_plane: new THREE.Color(COLORS.xfer.relay),
};

function getNodePosition(nodeId: string, orbitalTime: number): THREE.Vector3 {
  if (nodeId === GROUND_STATION.id || nodeId.startsWith('ground')) {
    const p = groundStationPositionKm(GROUND_STATION.lat, GROUND_STATION.lon);
    return new THREE.Vector3(p.x * SCENE_SCALE, p.y * SCENE_SCALE, p.z * SCENE_SCALE);
  }
  const sat = SATELLITES.find((s) => s.id === nodeId);
  if (!sat) return new THREE.Vector3(0, -100, 0);
  const raan = planeRaanOffset(sat.plane, NUM_PLANES);
  const p = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);
  return new THREE.Vector3(p.x * SCENE_SCALE, p.y * SCENE_SCALE, p.z * SCENE_SCALE);
}

export function TransferParticles() {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const transfers = useCosmeonStore((s) => s.transfers);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);

  useFrame(() => {
    if (!meshRef.current) return;

    for (let i = 0; i < POOL_SIZE; i++) {
      const t = transfers[i];

      if (!t || !t.active) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
      } else {
        const from = getNodePosition(t.fromId, orbitalTime);
        const to = getNodePosition(t.toId, orbitalTime);
        const pos = from.clone().lerp(to, Math.min(t.progress, 1));

        dummy.position.copy(pos);
        dummy.scale.setScalar(0.015);
      }

      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, POOL_SIZE]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color="#00f0ff" toneMapped={false} />
    </instancedMesh>
  );
}
