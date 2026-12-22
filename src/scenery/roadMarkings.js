import * as THREE from 'three';
import { LINE_WHITE, SOLID, rubbed } from './ground/lines.js';
import { roadCrownY } from './roadwork.js';

// Paint follows the same camber as the carriageway. A flat plane across a
// crowned road floats at the edges, especially in low trackside cameras.
// `line` is how far from the middle the cars run here, for the rubber on it.
export function roadMarkingGeometry(frame, width, length, halfRoad, lateral = 0, along = 0, { kind = SOLID, color = LINE_WHITE, line = null } = {}) {
  const columns = Math.max(1, Math.ceil(width / 0.5));
  const positions = [], lay = [], axis = [], colors = [], indices = [];
  for (let i = 0; i <= columns; i++) {
    const across = (i / columns - 0.5) * width, lat = lateral + across;
    for (const direction of [-1, 1]) {
      const distance = along + direction * length / 2;
      positions.push(frame.pos.x + frame.left.x * lat + frame.tan.x * distance,
        0.013 + roadCrownY(lat, halfRoad),
        frame.pos.z + frame.left.z * lat + frame.tan.z * distance);
      lay.push(across, direction * length / 2, width / 2, length / 2);
      axis.push(frame.left.x, frame.left.z, kind, line === null ? 0 : rubbed(lat - line));
      colors.push(...color);
    }
    if (i) {
      const a = (i - 1) * 2, b = i * 2;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 4));
  geometry.setAttribute('axis', new THREE.Float32BufferAttribute(axis, 4));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
