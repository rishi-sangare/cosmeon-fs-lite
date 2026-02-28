import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_RADIUS } from '../../config/theme';

// Procedural earth texture generated via canvas
function createEarthTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep ocean base
  ctx.fillStyle = '#0a1628';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  oceanGrad.addColorStop(0, '#0e2a4a');
  oceanGrad.addColorStop(0.3, '#0c2244');
  oceanGrad.addColorStop(0.5, '#0a1e3e');
  oceanGrad.addColorStop(0.7, '#0c2244');
  oceanGrad.addColorStop(1, '#0e2a4a');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Continent shapes
  const continents = [
    // Eurasia-ish
    { x: 0.52, y: 0.25, w: 0.35, h: 0.2, r: 60 },
    { x: 0.55, y: 0.35, w: 0.15, h: 0.15, r: 40 },
    // Africa-ish
    { x: 0.5, y: 0.45, w: 0.08, h: 0.2, r: 30 },
    // Americas-ish
    { x: 0.2, y: 0.2, w: 0.1, h: 0.15, r: 35 },
    { x: 0.22, y: 0.35, w: 0.04, h: 0.05, r: 15 },
    { x: 0.24, y: 0.42, w: 0.08, h: 0.2, r: 30 },
    // Australia-ish
    { x: 0.78, y: 0.55, w: 0.07, h: 0.06, r: 25 },
    // India-ish
    { x: 0.62, y: 0.42, w: 0.04, h: 0.08, r: 15 },
  ];

  for (const c of continents) {
    const cx = c.x * canvas.width;
    const cy = c.y * canvas.height;
    const rx = c.w * canvas.width / 2;
    const ry = c.h * canvas.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();

    // Irregular blob shape
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const noise = 0.7 + 0.3 * Math.sin(a * 3.7) * Math.cos(a * 2.3);
      const px = Math.cos(a) * rx * noise;
      const py = Math.sin(a) * ry * noise;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    // Darker land fill so cyan outlines pop
    const landGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    landGrad.addColorStop(0, '#0f3a1e');
    landGrad.addColorStop(0.5, '#0c2e18');
    landGrad.addColorStop(1, '#092412');
    ctx.fillStyle = landGrad;
    ctx.fill();

    // Glowing continental outlines
    ctx.strokeStyle = '#00e0ff';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // Ice caps
  ctx.fillStyle = 'rgba(200, 220, 240, 0.3)';
  ctx.fillRect(0, 0, canvas.width, canvas.height * 0.06);
  ctx.fillRect(0, canvas.height * 0.94, canvas.width, canvas.height * 0.06);

  // Subtle cloud-like noise overlay
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const r = Math.random() * 15 + 5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function EarthGlobe() {
  const globeRef = useRef<THREE.Group>(null!);
  const earthTexture = useMemo(() => createEarthTexture(), []);

  useFrame((_, delta) => {
    if (globeRef.current) {
      globeRef.current.rotation.y += delta * 0.02;
    }
  });

  return (
    <group ref={globeRef}>
      {/* Layer 1: Textured Earth */}
      <mesh rotation={[0, 0, 0.41]}>
        <sphereGeometry args={[EARTH_RADIUS, 64, 48]} />
        <meshStandardMaterial
          map={earthTexture}
          emissive="#0a1628"
          emissiveIntensity={0.3}
          roughness={0.8}
          metalness={0.1}
        />
      </mesh>

      {/* Layer 2: Cyan wireframe overlay — finer grid, higher opacity */}
      <mesh rotation={[0, 0, 0.41]}>
        <sphereGeometry args={[EARTH_RADIUS * 1.002, 48, 32]} />
        <meshBasicMaterial
          color="#00f0ff"
          wireframe
          transparent
          opacity={0.15}
        />
      </mesh>
    </group>
  );
}
