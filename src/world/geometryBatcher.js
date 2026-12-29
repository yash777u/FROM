import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Computes clean box-projected UVs from vertex positions and normals whenever
 * a BufferGeometry has no UV attribute or only degenerate all-zero UVs.
 */
export function ensureBoxProjectedUVs(geometry, uvScale = 0.45) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return geometry;
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const pos = geometry.attributes.position;
  const count = pos.count;
  if (count === 0) return geometry;

  const existingUv = geometry.attributes.uv;
  if (existingUv && existingUv.count === count) {
    // Check whether existing UVs are non-degenerate (not all zeros / identical)
    const arr = existingUv.array;
    const u0 = arr[0];
    const v0 = arr[1];
    let hasSpread = false;
    const step = Math.max(1, Math.floor(count / 24));
    for (let i = 1; i < count; i += step) {
      if (Math.abs(arr[i * 2] - u0) > 1e-4 || Math.abs(arr[i * 2 + 1] - v0) > 1e-4) {
        hasSpread = true;
        break;
      }
    }
    if (!hasSpread) {
      for (let i = 1; i < Math.min(count, 64); i++) {
        if (Math.abs(arr[i * 2] - u0) > 1e-4 || Math.abs(arr[i * 2 + 1] - v0) > 1e-4) {
          hasSpread = true;
          break;
        }
      }
    }
    if (hasSpread) return geometry;
  }

  const norm = geometry.attributes.normal;
  const uvArr = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ax = norm ? Math.abs(norm.getX(i)) : 0;
    const ay = norm ? Math.abs(norm.getY(i)) : 1;
    const az = norm ? Math.abs(norm.getZ(i)) : 0;

    let u;
    let v;
    if (ay >= ax && ay >= az) {
      u = px * uvScale;
      v = pz * uvScale;
    } else if (ax >= ay && ax >= az) {
      u = pz * uvScale;
      v = py * uvScale;
    } else {
      u = px * uvScale;
      v = py * uvScale;
    }
    uvArr[i * 2] = u;
    uvArr[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return geometry;
}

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

      // Keep consistent vertex attributes (position, normal, uv) with real box-projected UVs
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }
      ensureBoxProjectedUVs(g, 0.48);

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
