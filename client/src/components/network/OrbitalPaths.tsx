import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { ORBITAL_RADIUS, SCENE_SCALE } from '../../config/theme';
import { SATELLITES, NUM_PLANES, planeRaanOffset, INCLINATION_RAD } from '../../config/constellation';

export function OrbitalPaths() {
  const planes = useMemo(() => {
    const result: THREE.Vector3[][] = [];

    for (let p = 0; p < NUM_PLANES; p++) {
      const raan = planeRaanOffset(p, NUM_PLANES);
      const points: THREE.Vector3[] = [];

      for (let a = 0; a <= 360; a += 2) {
        const rad = (a * Math.PI) / 180;
        const r = ORBITAL_RADIUS;

        const xOrb = r * Math.cos(rad);
        const yOrb = r * Math.sin(rad);

        // Inclination rotation
        const xInc = xOrb;
        const yInc = yOrb * Math.cos(INCLINATION_RAD);
        const zInc = yOrb * Math.sin(INCLINATION_RAD);

        // RAAN rotation
        const cosR = Math.cos(raan);
        const sinR = Math.sin(raan);
        points.push(new THREE.Vector3(
          xInc * cosR - yInc * sinR,
          xInc * sinR + yInc * cosR,
          zInc
        ));
      }

      result.push(points);
    }

    return result;
  }, []);

  return (
    <group>
      {planes.map((points, i) => (
        <Line
          key={i}
          points={points}
          color="#ffffff"
          transparent
          opacity={0.08}
          lineWidth={1}
        />
      ))}
    </group>
  );
}
