import { act, createRoot, extend } from '@react-three/fiber';
import type { ReactNode } from 'react';
import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { expect, vi } from 'vitest';
import type { DimensionsMm } from '../../src/devices/spec';

extend({
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
});

// Mount the production meshes without a GPU. The canvas stub only handles text labels.
// Keep these tests sequential since the DOM stubs are process globals.
export async function withModelScene(element: ReactNode, check: (scene: Scene) => void | Promise<void>) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillText() {} }) }) });
  const scene = new Scene();
  const root = createRoot({} as HTMLCanvasElement);
  try {
    await root.configure({
      scene,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
      gl: { render() {}, setSize() {}, setPixelRatio() {} } as unknown as WebGLRenderer,
    });
    await act(async () => {
      root.render(element);
    });
    scene.updateMatrixWorld(true);
    await check(scene);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
}

// Use actual transformed vertices, not the enlarged bounding boxes of rotated parts.
export function boundsMm(object: Object3D) {
  const box = new Box3().setFromObject(object, true);
  expect(box.isEmpty(), object.name).toBe(false);
  box.min.multiplyScalar(1000);
  box.max.multiplyScalar(1000);
  return box;
}

export function expectMm(actual: number, expected: number, label: string, tolerance = 0.05) {
  expect(Math.abs(actual - expected), `${label}: ${actual} mm, expected ${expected} mm`).toBeLessThan(tolerance);
}

export function expectDimensions(box: Box3, expected: DimensionsMm) {
  const size = box.getSize(new Vector3());
  expectMm(size.x, expected.width, 'width');
  expectMm(size.y, expected.height, 'height');
  expectMm(size.z, expected.depth, 'depth');
}

// Count expanded meshes in a modelSnapshot. This measures export complexity,
// not GPU draw calls (instancing and material groups can change the latter).
export function meshCost(snapshot: Object3D) {
  let meshes = 0;
  let triangles = 0;
  snapshot.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const geometry = part.geometry;
    meshes++;
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  });
  return { meshes, triangles };
}
