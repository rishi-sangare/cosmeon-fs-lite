import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, groundStationPositionKm, GROUND_STATION } from '../../config/constellation';
import { SCENE_SCALE, EARTH_RADIUS, SAT_VISUAL_RADIUS } from '../../config/theme';

const POOL_SIZE = 40;
const TRAIL_COPIES = 3;
const TOTAL_INSTANCES = POOL_SIZE * (1 + TRAIL_COPIES); // 160

const HOP_COLORS: Record<string, THREE.Color> = {
  ground_sat:  new THREE.Color('#00f0ff'),
  intra_plane: new THREE.Color('#a855f7'),
  cross_plane: new THREE.Color('#f59e0b'),
};

const _dir = new THREE.Vector3();

function getNodePosition(nodeId: string, orbitalTime: number): THREE.Vector3 {
  if (nodeId === GROUND_STATION.id || nodeId.startsWith('ground')) {
    const p = groundStationPositionKm(GROUND_STATION.lat, GROUND_STATION.lon);
    return new THREE.Vector3(p.x * SCENE_SCALE, p.y * SCENE_SCALE, p.z * SCENE_SCALE);
  }
  const sat = SATELLITES.find((s) => s.id === nodeId);
  if (!sat) return new THREE.Vector3(0, -100, 0);
  const raan = planeRaanOffset(sat.plane, NUM_PLANES);
  const p = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);
  // Scale to visual radius
  _dir.set(p.x * SCENE_SCALE, p.y * SCENE_SCALE, p.z * SCENE_SCALE).normalize();
  return new THREE.Vector3(
    _dir.x * SAT_VISUAL_RADIUS,
    _dir.y * SAT_VISUAL_RADIUS,
    _dir.z * SAT_VISUAL_RADIUS
  );
}

export function TransferParticles() {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorArray = useMemo(() => new Float32Array(TOTAL_INSTANCES * 3).fill(0), []);
  // Smooth interpolated progress per particle
  const smoothProgress = useRef(new Float32Array(POOL_SIZE).fill(0));
  const transfers = useCosmeonStore((s) => s.transfers);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);

  useFrame(() => {
    if (!meshRef.current) return;

    for (let i = 0; i < TOTAL_INSTANCES; i++) {
      const particleIdx = i % POOL_SIZE;
      const trailLevel = Math.floor(i / POOL_SIZE); // 0=main, 1-3=trail
      const t = transfers[particleIdx];

      if (!t || !t.active) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
        colorArray[i * 3] = 0;
        colorArray[i * 3 + 1] = 0;
        colorArray[i * 3 + 2] = 0;
        if (trailLevel === 0) smoothProgress.current[particleIdx] = 0;
        continue;
      }

      // Lerp smooth progress toward target
      if (trailLevel === 0) {
        const target = t.targetProgress ?? t.progress;
        smoothProgress.current[particleIdx] += (target - smoothProgress.current[particleIdx]) * 0.08;
      }

      const from = getNodePosition(t.fromId, orbitalTime);
      const to = getNodePosition(t.toId, orbitalTime);

      // Trail offset: each ghost is slightly behind
      const trailOffset = trailLevel * 0.04;
      const progress = Math.max(0, Math.min(smoothProgress.current[particleIdx] - trailOffset, 1));
      const pos = from.clone().lerp(to, progress);

      dummy.position.copy(pos);

      // Main particle is larger, trails get smaller
      const baseScale = 0.12;
      const trailScale = baseScale * (1 - trailLevel * 0.2);
      dummy.scale.setScalar(trailScale);

      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      // Per-instance color
      const color = HOP_COLORS[t.hopType] ?? HOP_COLORS.ground_sat;
      const fade = 1 - trailLevel * 0.25;
      colorArray[i * 3] = color.r * fade;
      colorArray[i * 3 + 1] = color.g * fade;
      colorArray[i * 3 + 2] = color.b * fade;
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.geometry.setAttribute(
      'color',
      new THREE.InstancedBufferAttribute(colorArray, 3)
    );
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, TOTAL_INSTANCES]}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshBasicMaterial
        vertexColors
        toneMapped={false}
        transparent
        opacity={0.9}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
