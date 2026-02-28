import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { EarthGlobe } from './EarthGlobe';
import { WireframeEarth } from './WireframeEarth';
import { OrbitalPaths } from './OrbitalPaths';
import { SatelliteMeshes, SatelliteLabels } from './Satellites';
import { ISLLinks } from './ISLLinks';
import { GroundStationMarker } from './GroundStation';
import { TransferParticles } from './TransferParticles';
import { UplinkBeam } from './UplinkBeam';
import { SatelliteTooltip } from '../ui/SatelliteTooltip';

export function NetworkView() {
  return (
    <div className="w-full h-full bg-space">
      <Canvas
        camera={{ position: [0, 0, 3.5], fov: 45 }}
        gl={{ antialias: true, alpha: false }}
        style={{ background: '#0a0a1a' }}
      >
        <ambientLight intensity={0.4} />
        <directionalLight position={[5, 3, 5]} intensity={1.2} />
        <directionalLight position={[-3, -1, -2]} intensity={0.3} color="#1a3a5c" />
        <Suspense fallback={<WireframeEarth />}>
          <EarthGlobe />
        </Suspense>
        <OrbitalPaths />
        <SatelliteMeshes />
        <SatelliteLabels />
        <ISLLinks />
        <GroundStationMarker />
        <TransferParticles />
        <UplinkBeam />
        <SatelliteTooltip />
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
