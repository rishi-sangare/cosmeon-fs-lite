import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, groundStationPositionKm, GROUND_STATION } from '../../config/constellation';
import { SCENE_SCALE, SAT_VISUAL_RADIUS } from '../../config/theme';

const MAX_BEAMS = 8;
const _yAxis = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export function UplinkBeam() {
  const groupRef = useRef<THREE.Group>(null!);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const transfers = useCosmeonStore((s) => s.transfers);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const timeRef = useRef(0);

  // Find ALL active ground_sat transfers
  const groundTransfers = useMemo(() => {
    return transfers.filter((t) => t.active && t.hopType === 'ground_sat').slice(0, MAX_BEAMS);
  }, [transfers]);

  useFrame((_, delta) => {
    timeRef.current += delta;

    for (let b = 0; b < MAX_BEAMS; b++) {
      const mesh = meshRefs.current[b];
      if (!mesh) continue;

      const transfer = groundTransfers[b];
      if (!transfer) {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;

      const gsPos = groundStationPositionKm(GROUND_STATION.lat, GROUND_STATION.lon);
      const from = new THREE.Vector3(
        gsPos.x * SCENE_SCALE,
        gsPos.y * SCENE_SCALE,
        gsPos.z * SCENE_SCALE
      );

      // Find the satellite target
      const satId = transfer.fromId === GROUND_STATION.id || transfer.fromId.startsWith('ground')
        ? transfer.toId
        : transfer.fromId;
      const sat = SATELLITES.find((s) => s.id === satId);
      if (!sat) {
        mesh.visible = false;
        continue;
      }

      const raan = planeRaanOffset(sat.plane, NUM_PLANES);
      const satPos = satellitePositionKm(orbitalTime, sat.phase, sat.inclination, sat.radius, sat.period, raan);
      // Scale to visual radius
      _dir.set(satPos.x * SCENE_SCALE, satPos.y * SCENE_SCALE, satPos.z * SCENE_SCALE).normalize();
      const to = new THREE.Vector3(
        _dir.x * SAT_VISUAL_RADIUS,
        _dir.y * SAT_VISUAL_RADIUS,
        _dir.z * SAT_VISUAL_RADIUS
      );

      // Position at midpoint
      const direction = to.clone().sub(from);
      const length = direction.length();
      const midpoint = from.clone().lerp(to, 0.5);

      mesh.position.copy(midpoint);

      // Orient cylinder along beam direction using quaternion
      _dir.copy(direction).normalize();
      _quat.setFromUnitVectors(_yAxis, _dir);
      mesh.quaternion.copy(_quat);
      mesh.scale.set(1, length, 1);

      // Pulsing opacity
      const pulse = 0.15 + 0.1 * Math.sin(timeRef.current * 6 + b * 1.5);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = pulse;
    }
  });

  return (
    <group ref={groupRef}>
      {Array.from({ length: MAX_BEAMS }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => { meshRefs.current[i] = el; }}
          visible={false}
        >
          <cylinderGeometry args={[0.002, 0.015, 1, 8, 1, true]} />
          <meshBasicMaterial
            color="#00f0ff"
            transparent
            opacity={0.15}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}
