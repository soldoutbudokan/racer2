/**
 * Leaf lighting for MeshStandardMaterial.
 *
 * A crown, a tussock or a hedge is not a solid surface, and lighting it as
 * one is most of why the trees read as painted broccoli:
 *
 *   - Light reaches past the geometric terminator of a crown, so the diffuse
 *     term is wrapped instead of cut off at N.L = 0. Without it every clump
 *     had a hard lit half and a flat dark half.
 *   - Leaves pass light. Looking toward a low sun, the thin edges of a crown
 *     and the tips of the grass glow yellow-green: a transmission term,
 *     strongest where the eye looks into the light and at the silhouette
 *     (where the canopy is thin), tinted by the leaf's own colour.
 *   - Foliage is porous, so its own shadow is not total. Both leaf terms take
 *     part of the sun's unshadowed light; otherwise the near trees, which
 *     receive shadows, would black out their backlit side and the
 *     transmission would never show.
 *
 * Only the direct sun changes: no extra lights, passes or textures, just a
 * few instructions in the light loop. Specular is untouched.
 *
 * `foliage` is 1 for a mesh that is all leaves (canopy cards, grass tufts);
 * pass 'attribute' for geometry that carries a per-vertex `foliage` weight
 * (the near trees: 1 on the clumps and tiers, 0 on the bark).
 */
import * as THREE from 'three';

const PARS = /* glsl */`
vec3 leafUnshadowed = vec3( 0.0 );
`;

const DIRECT_DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';

function leafDirect(amount) {
  return /* glsl */`
	float leafAmount = ${amount};
	// Porous: some of the sun gets through the crown's own shadow.
	vec3 leafLight = mix( directLight.color, leafUnshadowed, 0.22 );
	float leafNL = dot( geometryNormal, directLight.direction );
	float leafWrap = saturate( ( leafNL + 0.55 ) / 1.55 );
	// Transmission toward the eye, bent by the normal so it gathers at the rim.
	vec3 leafScatter = normalize( directLight.direction + geometryNormal * 0.35 );
	float leafThrough = pow( saturate( dot( geometryViewDir, - leafScatter ) ), 4.0 );
	float leafRim = 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) );
	vec3 leafTransmit = leafThrough * ( 0.45 + 0.55 * leafRim )
		* mix( directLight.color, leafUnshadowed, 0.35 + 0.4 * leafRim ) * 0.9;
	vec3 leafIrradiance = leafWrap * leafLight + leafTransmit * vec3( 1.05, 1.1, 0.72 );
	reflectedLight.directDiffuse += mix( irradiance, leafIrradiance, leafAmount ) * BRDF_Lambert( material.diffuseColor );`;
}

export function shadeAsFoliage(material, foliage = 1) {
  const perVertex = foliage === 'attribute';
  const amount = perVertex ? 'vFoliage' : Number(foliage).toFixed(3);
  material.onBeforeCompile = (shader) => {
    if (perVertex) {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute float foliage;\nvarying float vFoliage;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFoliage = foliage;');
    }
    // Declared with the light functions that read them, ahead of main().
    const pars = PARS + (perVertex ? 'varying float vFoliage;\n' : '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>',
        pars + THREE.ShaderChunk.lights_physical_pars_fragment.replace(DIRECT_DIFFUSE, leafDirect(amount)))
      .replace('#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n\t\tleafUnshadowed = directLight.color;'));
  };
  material.customProgramCacheKey = () => `foliage:${amount}`;
  return material;
}
