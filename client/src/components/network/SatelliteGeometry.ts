import * as THREE from 'three';

/**
 * Creates a wireframe satellite mesh geometry:
 * Rectangular body + 2 solar panel wings
 */
export function createSatelliteGeometry(): THREE.BufferGeometry {
  const group = new THREE.Group();

  // Body: a box
  const body = new THREE.BoxGeometry(0.6, 0.3, 0.3);
  const bodyMesh = new THREE.Mesh(body);
  group.add(bodyMesh);

  // Left solar panel
  const panelL = new THREE.BoxGeometry(0.7, 0.02, 0.5);
  const panelLMesh = new THREE.Mesh(panelL);
  panelLMesh.position.set(-0.65, 0, 0);
  group.add(panelLMesh);

  // Right solar panel
  const panelR = new THREE.BoxGeometry(0.7, 0.02, 0.5);
  const panelRMesh = new THREE.Mesh(panelR);
  panelRMesh.position.set(0.65, 0, 0);
  group.add(panelRMesh);

  // Merge into one geometry
  const mergedPositions: number[] = [];
  const mergedIndices: number[] = [];
  let indexOffset = 0;

  group.children.forEach((child) => {
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    const idx = geom.getIndex();

    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      v.add(mesh.position);
      mergedPositions.push(v.x, v.y, v.z);
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        mergedIndices.push(idx.getX(i) + indexOffset);
      }
    }

    indexOffset += pos.count;
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(mergedPositions, 3));
  merged.setIndex(mergedIndices);
  merged.computeVertexNormals();

  return merged;
}
