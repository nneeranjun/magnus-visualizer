import { act, createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import TabletopScene, { Cube } from '../src/TabletopScene';
import { defaultSetup } from '../src/setup';

import { footprint } from '../src/tabletop';

const { Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, CylinderGeometry, TorusGeometry, PlaneGeometry } =
  THREE;
extend({ Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, CylinderGeometry, TorusGeometry, PlaneGeometry });

function sizeMm(object: THREE.Object3D) {
  return new THREE.Box3().setFromObject(object, true).getSize(new THREE.Vector3()).multiplyScalar(1000).toArray();
}
function matches(actual: number[], expected: number[]) {
  expected.forEach((value, i) => expect(Math.abs(actual[i] - value)).toBeLessThan(0.05));
}

afterEach(() => vi.unstubAllGlobals());

test('tabletop models use metre-scale geometry', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillText() {} }) }) });
  const scene = new THREE.Scene();
  const root = createRoot({} as HTMLCanvasElement);
  await root.configure({
    scene,
    frameloop: 'never',
    size: { width: 100, height: 100, top: 0, left: 0 },
    gl: { render() {}, setSize() {}, setPixelRatio() {} } as unknown as THREE.WebGLRenderer,
  });
  try {
    for (const [charger, audioInterface] of [
      ['belkin', 'scarlett'],
      ['anker', 'm2'],
    ] as const) {
      const setup = { ...defaultSetup, charger: { model: charger }, audioInterface: { model: audioInterface } };
      await act(async () => {
        root.render(
          <>
            <TabletopScene setup={setup} />
            <group name="folded" scale={0.001}>
              <Cube folded />
            </group>
          </>,
        );
      });
      scene.updateMatrixWorld(true);
      matches(sizeMm(scene.getObjectByName('folded')!), [58.42, 63.25, 58.42]);
      for (const name of ['charger', 'audioInterface'] as const) {
        const group = scene.getObjectByName(name)!;
        const bounds = new THREE.Box3().setFromObject(group, true);
        const { x, z } = group.getWorldPosition(new THREE.Vector3());
        const f = footprint(setup, name)!;
        matches(
          [x - bounds.min.x, bounds.max.x - x, z - bounds.min.z, bounds.max.z - z, bounds.min.y, bounds.max.y].map(
            (v) => v * 1000,
          ),
          [f.left, f.right, f.back, f.front, 0, f.height],
        );
        const model = setup[name].model;
        if (model === 'm2') {
          const parts: number[][] = [];
          group.traverse((child) => {
            if (child instanceof Mesh) parts.push(sizeMm(child));
          });
          matches(parts.sort((a, b) => b[0] - a[0])[0], [190.5, 45, 108]);
        }
        matches(
          sizeMm(group),
          {
            belkin: [133.73, 143.64, 133.73],
            scarlett: [180, 47.5, 117],
            anker: [93.71, 100, 62.37],
            m2: [190.5, 47, 124.71],
          }[model],
        );
      }
    }
  } finally {
    await act(async () => root.unmount());
  }
});
