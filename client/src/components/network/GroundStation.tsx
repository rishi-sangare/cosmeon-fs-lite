import { Html } from '@react-three/drei';
import { GROUND_STATION, groundStationPositionKm } from '../../config/constellation';
import { SCENE_SCALE } from '../../config/theme';

const gsPos = groundStationPositionKm(GROUND_STATION.lat, GROUND_STATION.lon);
const position: [number, number, number] = [
  gsPos.x * SCENE_SCALE,
  gsPos.y * SCENE_SCALE,
  gsPos.z * SCENE_SCALE,
];

export function GroundStationMarker() {
  return (
    <group position={position}>
      {/* Ground station dot */}
      <mesh>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshBasicMaterial color="#22c55e" toneMapped={false} />
      </mesh>
      {/* Pulsing ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.04, 16]} />
        <meshBasicMaterial color="#22c55e" transparent opacity={0.4} side={2} />
      </mesh>
      {/* Label */}
      <Html position={[0, -0.05, 0]} center style={{ pointerEvents: 'none' }}>
        <div className="text-[9px] font-mono text-green-400 whitespace-nowrap">
          GND ({GROUND_STATION.name})
        </div>
      </Html>
    </group>
  );
}
