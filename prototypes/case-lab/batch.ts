import { BoxGeometry, Group, Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Keep component groups and the movable glass intact. Combine coplanar-detail
// draw calls (vents, fins and traces) without duplicating curved geometry.
export function batchPanels(root: Group) {
  function visit(parent: Group) {
    const batches = new Map<string, Mesh[]>();
    for (const child of parent.children) {
      if (child instanceof Group) visit(child);
      if (
        !(child instanceof Mesh) ||
        !(child.geometry instanceof BoxGeometry) ||
        child.material.transparent ||
        child.userData.panel
      )
        continue;
      // Rounded boxes are non-indexed and cannot merge with indexed boxes.
      const key = child.material.uuid + (child.geometry.index ? ':indexed' : ':flat');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key)!.push(child);
    }
    for (const parts of batches.values()) {
      if (parts.length < 2) continue;
      const geometry = mergeGeometries(
        parts.map((part) => {
          part.updateMatrix();
          return part.geometry.clone().applyMatrix4(part.matrix);
        }),
      );
      if (!geometry) throw Error('Could not batch case panels');
      parent.remove(...parts);
      parent.add(new Mesh(geometry, parts[0].material));
    }
  }
  visit(root);
  return root;
}
