import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, groundStationPositionKm, GROUND_STATION } from '../../config/constellation';
import { SCENE_SCALE, EARTH_RADIUS, SAT_VISUAL_RADIUS } from '../../config/theme';

const POOL_SIZE = 20;
const DOTS_PER_STREAM = 8;
const TOTAL_INSTANCES = POOL_SIZE * DOTS_PER_STREAM; // 160
const DOT_SIZE = 0.015;
const FLOW_SPEED = 0.4;

// Dark red color — all transfers use this
const STREAM_COLOR = new THREE.Color('#cc1100');

// Dots occupy ~35% of the path length, leaving 65% as visible gaps
const STREAM_LENGTH = 0.35;
const DOT_GAP = STREAM_LENGTH / DOTS_PER_STREAM;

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
  const timeRef = useRef(0);
  const transfers = useCosmeonStore((s) => s.transfers);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);

  useFrame((_state, delta) => {
    if (!meshRef.current) return;
    timeRef.current += delta;

    for (let i = 0; i < TOTAL_INSTANCES; i++) {
      const transferIdx = Math.floor(i / DOTS_PER_STREAM);
      const dotIdx = i % DOTS_PER_STREAM;
      const t = transfers[transferIdx];

      if (!t || !t.active) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
        colorArray[i * 3] = 0;
        colorArray[i * 3 + 1] = 0;
        colorArray[i * 3 + 2] = 0;
        continue;
      }

      const from = getNodePosition(t.fromId, orbitalTime);
      const to = getNodePosition(t.toId, orbitalTime);

      // Stream head sweeps 0→1 over time, dots trail behind it in a tight cluster
      const head = (timeRef.current * FLOW_SPEED) % 1.0;
      const dotProgress = head - dotIdx * DOT_GAP;

      // Wrap into 0–1 range for continuous looping
      const wrapped = ((dotProgress % 1.0) + 1.0) % 1.0;

      const pos = from.clone().lerp(to, wrapped);
      dummy.position.copy(pos);
      dummy.scale.setScalar(DOT_SIZE);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      // Dark red — leading dots brighter, trailing dimmer
      const fade = 1.0 - (dotIdx / DOTS_PER_STREAM) * 0.4;
      colorArray[i * 3]     = STREAM_COLOR.r * fade;
      colorArray[i * 3 + 1] = STREAM_COLOR.g * fade;
      colorArray[i * 3 + 2] = STREAM_COLOR.b * fade;
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.geometry.setAttribute(
      'color',
      new THREE.InstancedBufferAttribute(colorArray, 3)
    );
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, TOTAL_INSTANCES]}>
      <sphereGeometry args={[1, 6, 6]} />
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
