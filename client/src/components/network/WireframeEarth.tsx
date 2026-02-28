import { EARTH_RADIUS } from '../../config/theme';

export function WireframeEarth() {
  return (
    <group>
      {/* Main wireframe sphere */}
      <mesh rotation={[0, 0, 0.41]}>
        <sphereGeometry args={[EARTH_RADIUS, 32, 24]} />
        <meshBasicMaterial color="#1a1a2e" wireframe transparent opacity={0.2} />
      </mesh>
      {/* Subtle solid core for depth */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS * 0.98, 16, 12]} />
        <meshBasicMaterial color="#050510" transparent opacity={0.5} />
      </mesh>
    </group>
  );
}
