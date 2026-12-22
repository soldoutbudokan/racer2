import * as THREE from 'three';

/** Visit every mesh under `group` that stands up enough to cast a shadow. */
export function eachStanding(group, see) {
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o.castShadow) {
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      // Trees are pictures on a card and bring their own shadow material.
      see(o, material, !!o.customDepthMaterial, material.alphaTest > 0 && !!(material.map || material.alphaMap));
    }
    for (const child of o.children) visit(child);
  };
  visit(group);
}

/** The same thing in the same place, to be drawn once with another material. */
export function standIn(o, geometry, material, culled = true) {
  let twin;
  if (o.isInstancedMesh) {
    twin = new THREE.InstancedMesh(geometry, material, 0);
    if (!o.boundingSphere) o.computeBoundingSphere();
    Object.assign(twin, { instanceMatrix: o.instanceMatrix, instanceColor: o.instanceColor, count: o.count, boundingSphere: o.boundingSphere });
  } else twin = new THREE.Mesh(geometry, material);
  twin.matrixAutoUpdate = false; twin.matrix.copy(o.matrixWorld); twin.frustumCulled = culled;
  return twin;
}
