import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WireframeEarth } from './WireframeEarth';
import { OrbitalPaths } from './OrbitalPaths';
import { SatelliteMeshes, SatelliteLabels } from './Satellites';
import { ISLLinks } from './ISLLinks';
import { GroundStationMarker } from './GroundStation';
import { TransferParticles } from './TransferParticles';

export function NetworkView() {
  return (
    <div className="w-full h-full bg-space">
      <Canvas
        camera={{ position: [0, 0, 3.5], fov: 45 }}
        gl={{ antialias: true, alpha: false }}
        style={{ background: '#0a0a1a' }}
      >
        <ambientLight intensity={0.3} />
        <WireframeEarth />
        <OrbitalPaths />
        <SatelliteMeshes />
        <SatelliteLabels />
        <ISLLinks />
        <GroundStationMarker />
        <TransferParticles />
        <OrbitControls
          enableDamping
          dampingFactor={0.1}
          minDistance={1.5}
          maxDistance={8}
        />
      </Canvas>
    </div>
  );
}
