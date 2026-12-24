import { buildDrawing, type Drawing } from '../prototypes/import-lab/geometry';
import { describe, it, expect } from 'vitest';
import { Mesh, Raycaster, Vector3, DoubleSide, MeshBasicMaterial } from 'three';
import { blendedBody } from '../prototypes/import-lab/geometry/blend';
import { curvedGeometry } from '../prototypes/import-lab/geometry/curves';

const loft: [number, number, number, number, number, number][] = [
  [-6, 0, 0, 40, 24, 3],
  [6, 0, 0, 40, 24, 3],
];
describe('recessed loft faces', () => {
  it('reaches the floors from either face, with solid material between them', () => {
    const g = curvedGeometry({
      loft,
      pockets: [
        [-9, 0, 10, 10, 5, 4, 2],
        [9, 0, 12, 8, 1, -3, 0],
      ],
    });
    const mesh = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide }));
    const height = (x: number, side = 1) =>
      new Raycaster(new Vector3(x, 0, side * 20), new Vector3(0, 0, -side)).intersectObject(mesh)[0]
        .point.z;
    expect(height(-9)).toBeCloseTo(2);
    expect(height(-5)).toBeCloseTo(4);
    expect(height(0)).toBeCloseTo(6);
    expect(height(9, -1)).toBeCloseTo(-3);
    expect(height(-9, -1)).toBeCloseTo(-6);
    expect(height(9)).toBeCloseTo(6);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
  });
  it('rejects wall breaks, overlapping holes and blind pockets that break through', () => {
    expect(() => curvedGeometry({ loft, pockets: [[18, 0, 8, 6, 1, 3, 1]] })).toThrow(/inside/);
    expect(() =>
      curvedGeometry({
        loft,
        pockets: [
          [0, 0, 8, 6, 1, 8, 1],
          [1, 1, 6, 6, 2, -5, 0],
        ],
      }),
    ).toThrow(/Overlapping/);
    expect(() => curvedGeometry({ loft, pockets: [[0, 0, 8, 6, 1, 12, 1]] })).toThrow(/depth/);
  });
});
describe('blended surfaces', () => {
  it('fuses lobes without internal walls and preserves asymmetric extents', () => {
    const g = blendedBody({
      blend: [
        [-5, 0, 0, 8, 7, 6],
        [6, 0, 0, 9, 8, 5],
      ],
      smooth: 2,
    });
    g.computeBoundingBox();
    expect(g.boundingBox!.min.toArray()).toEqual([-13, -8, -6]);
    expect(g.boundingBox!.max.toArray()).toEqual([15, 8, 6]);
    const mesh = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide }));
    const hits = new Raycaster(new Vector3(-20, 0.15, 0.34), new Vector3(1, 0, 0)).intersectObject(
      mesh,
    );
    expect(hits.length).toBe(2);
    expect(hits[0].normal!.x).toBeLessThan(-0.9);
  });
  it('limits sampled volume complexity', () => {
    expect(() => blendedBody({ blend: Array(13).fill([0, 0, 0, 2, 2, 2]), smooth: 1 })).toThrow();
    expect(() => blendedBody({ blend: [[0, 0, 0, 200, 1, 1]], smooth: 1 })).toThrow();
  });
});

describe('surface drawing integration', () => {
  const data: Drawing = {
    version: 2,
    name: 'Test face',
    source: 'https://example.org',
    published: { width: 40, height: 24, depth: 12 },
    materials: { face: ['#cccccc', 0.5, 0.1, 1] },
    definitions: {},
    parts: [
      { loft, pockets: [[0, 0, 10, 10, 5, 4, 2]], mat: 'face', at: [0, 12, 0] },
      { box: [1, 1, 1], mat: 'face', at: [8, 12, 0] },
    ],
  };
  it('isolates vertex shading and measures a recessed cap after placement in metres', () => {
    const group = buildDrawing(data);
    group.updateMatrixWorld(true);
    const hits = new Raycaster(
      new Vector3(0.001, 0.012, 0.1),
      new Vector3(0, 0, -1),
    ).intersectObject(group);
    expect(hits[0].point.z).toBeCloseTo(0.002, 6);
    expect((group.children[0] as Mesh).geometry.hasAttribute('color')).toBe(true);
    expect((group.children[1] as Mesh).geometry.hasAttribute('color')).toBe(false);
  });
  it('continues to reject extraneous and mixed operation fields', () => {
    const mixed = JSON.parse(JSON.stringify(data));
    mixed.parts[0].smooth = 3;
    expect(() => buildDrawing(mixed)).toThrow(/unexpected property/);
  });
});
