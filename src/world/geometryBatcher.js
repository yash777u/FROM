import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Traverses a static Three.js Group, groups all non-dynamic Mesh geometries by
 * material + shadow flags, merges them into single BufferGeometries in local group space,
 * and replaces hundreds of small child draw-calls with 1 Mesh per unique material!
 *
 * Any sub-tree flagged with `obj.userData.dynamic = true` (e.g. hinged doors,
 * spinning ceiling fans, waving flag, or culled sub-groups) is preserved untouched.
 */
export function batchStaticGroup(rootGroup) {
  rootGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();

  const buckets = new Map();
  const toRemove = [];

  function walk(node) {
    if (node !== rootGroup && node.userData && node.userData.dynamic) {
      return; // Skip dynamic subtrees (animated doors, fans, waving flag, etc.)
    }

    if (node.isMesh && !Array.isArray(node.material) && node.geometry) {
      const mat = node.material;
      const isGlow = Boolean(mat.emissive && mat.emissiveIntensity > 0.4) || mat.transparent;
      const cast = !isGlow && Boolean(node.castShadow);
      const recv = !isGlow;
      const key = `${mat.uuid}|${cast ? 1 : 0}|${recv ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material: mat,
          castShadow: cast,
          receiveShadow: recv,
          geoms: [],
        };
        buckets.set(key, bucket);
      }

      // Clone geometry & bake transform relative to rootGroup
      let g = node.geometry.clone();
      if (g.index) {
        g = g.toNonIndexed();
      }
      const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, node.matrixWorld);
      g.applyMatrix4(relMatrix);

      // Keep consistent vertex attributes (position, normal, uv) so mergeGeometries never fails
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }
      if (!g.attributes.uv) {
        const count = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      // Strip tangent/color extras if inconsistent across primitives
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          g.deleteAttribute(attrName);
        }
      }

      bucket.geoms.push(g);
      toRemove.push(node);
    }

    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i]);
    }
  }

  walk(rootGroup);

  // Detach original unmerged child meshes
  for (let i = 0; i < toRemove.length; i++) {
    const m = toRemove[i];
    if (m.parent) {
      m.parent.remove(m);
    }
  }

  // Clean up now-empty non-dynamic intermediate groups
  const pruneEmpty = (parent) => {
    for (let i = parent.children.length - 1; i >= 0; i--) {
      const ch = parent.children[i];
      if (ch.userData && ch.userData.dynamic) continue;
      pruneEmpty(ch);
      if (!ch.isMesh && !ch.isLight && !ch.isLine && ch.children.length === 0) {
        parent.remove(ch);
      }
    }
  };
  pruneEmpty(rootGroup);

  // Add merged batch meshes (1 draw call per unique material!)
  let mergedMeshes = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geoms.length === 0) continue;
    const mergedGeo =
      bucket.geoms.length === 1 ? bucket.geoms[0] : mergeGeometries(bucket.geoms, false);
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingSphere();

    const batchMesh = new THREE.Mesh(mergedGeo, bucket.material);
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    batchMesh.name = `Batched_${bucket.material.uuid.slice(0, 6)}`;
    rootGroup.add(batchMesh);
    mergedMeshes++;

    if (bucket.geoms.length > 1) {
      for (const g of bucket.geoms) g.dispose();
    }
  }

  return { removedCount: toRemove.length, mergedCount: mergedMeshes };
}
