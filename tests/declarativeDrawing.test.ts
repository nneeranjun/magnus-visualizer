import { describe, expect, it } from 'vitest';
import { Box3, Raycaster, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { buildDrawing, type Drawing, type Part } from '../prototypes/import-lab/geometry';

function drawing(...parts: Part[]): Drawing {
  return {
    version: 2,
    name: 'Test',
    source: 'https://example.org',
    published: { width: 10, height: 10, depth: 2 },
    materials: { metal: ['#444444', 0.5, 0.2, 1] },
    definitions: {},
    parts,
  };
}
const plate: Part = { mat: 'metal', at: [0, 5, 0], box: [10, 10, 2] };
describe('declarative chassis', () => {
  it.each([
    ['h9', 315, 506, 481],
    ['y70', 320, 470, 470],
    ['torrent', 242, 530, 544],
    ['nr200p', 185, 292, 376],
    ['5000d', 245, 520, 520],
  ] as const)('grounds and centres %s at published size', (key, w, h, d) => {
    const file = new URL('../prototypes/import-lab/drawings/' + key + '.json', import.meta.url);
    const model = buildDrawing(JSON.parse(readFileSync(file, 'utf8')));
    const bounds = new Box3().setFromObject(model, true);
    const actual = [...bounds.min.toArray(), ...bounds.max.toArray()];
    [-w / 2, 0, -d / 2, w / 2, h, d / 2].forEach((mm, i) =>
      expect(actual[i] * 1000).toBeCloseTo(mm, 2),
    );
  });
  it('rotates local repetition axes and resolves a reusable part', () => {
    const doc = drawing({
      group: [{ use: 'bar', at: [-4, 0, 0], repeat: [5, 2, 0, 0, 0, 0, 0] }],
      rot: [0, 0, 90],
      at: [0, 5, 0],
    });
    doc.definitions.bar = [{ box: [2, 10, 2], mat: 'metal' }];
    const group = buildDrawing(doc);
    expect(group.children.map((m) => m.position.y)).toEqual([1, 3, 5, 7, 9]);
  });
  it('cuts real holes through a panel', () => {
    const model = buildDrawing(
      drawing({
        profile: [
          [-5, 0],
          [5, 0],
          [5, 10],
          [-5, 10],
        ],
        depth: 2,
        cutouts: [[0, 5, 4, 4]],
        mat: 'metal',
      }),
    );
    const probe = (x: number) =>
      new Raycaster(new Vector3(x, 0.005, 1), new Vector3(0, 0, -1)).intersectObject(model);
    expect(probe(0)).toHaveLength(0);
    expect(probe(0.004).length).toBeGreaterThan(0);
  });
  it('rejects cyclic references and excessive work before expanding it', () => {
    const doc = drawing({ use: 'loop' });
    doc.definitions.loop = [{ use: 'loop' }];
    expect(() => buildDrawing(doc)).toThrow(/circular/);
    expect(() =>
      buildDrawing(drawing({ grid: [10, 10, 256, 256, 0.8], pattern: 'round', mat: 'metal' })),
    ).toThrow(/budget/);
    expect(() =>
      buildDrawing(
        drawing({
          group: [{ ...plate, repeat: [256, 0, 0, 0, 0, 0, 0] }],
          repeat: [256, 0, 0, 0, 0, 0, 0],
        }),
      ),
    ).toThrow(/budget/);
  });
  it('rejects unknown instructions, invalid transforms, and envelope drift', () => {
    for (const change of [
      { shader: 'test' },
      { mat: 'unknown' },
      { box: [10, 10, -1] },
      { at: [0, 6, 0] },
      { rot: [Infinity, 0, 0] },
      { use: 'other' },
      { repeat: [1.2, 0, 0, 0, 0, 0, 0] },
    ])
      expect(() => buildDrawing(drawing({ ...plate, ...change } as Part))).toThrow(
        /Invalid drawing/,
      );
  });
});

describe('curved drawing primitives', () => {
  it('lofts laterally offset sections with different fillets without overshooting', () => {
    const model = buildDrawing(
      drawing({
        mat: 'metal',
        loft: [
          [-1, 1, 5, 8, 8, 4],
          [0, 0, 5, 10, 10, 3],
          [1, -1, 5, 8, 6, 1],
        ],
      }),
    );
    const bounds = new Box3().setFromObject(model, true);
    expect(bounds.max.x).toBeCloseTo(0.005, 7);
    expect(bounds.min.y).toBeCloseTo(0, 7);
    const ray = new Raycaster(new Vector3(0, 0.005, 0.01), new Vector3(0, 0, -1));
    expect(ray.intersectObject(model)[0].point.z).toBeCloseTo(0.001, 7);
    ray.ray.origin.set(0.00495, 0.00995, 0.01);
    expect(ray.intersectObject(model)).toHaveLength(0);
  });

  it('sweeps a closed round profile along a spline with end caps', () => {
    const model = buildDrawing(
      drawing(plate, {
        mat: 'metal',
        sweep: [
          [-4, 4, 0],
          [0, 6, 0],
          [4, 4, 0],
        ],
        radius: 0.4,
      }),
    );
    model.updateMatrixWorld();
    const ray = new Raycaster(new Vector3(0, 0.006, 0.01), new Vector3(0, 0, -1));
    expect(ray.intersectObject(model.children[1])[0].point.z).toBeCloseTo(0.0004, 6);
    const tube = buildDrawing(
      drawing({
        mat: 'metal',
        sweep: [
          [0, 5, -1],
          [0, 5, 1],
        ],
        radius: 5,
      }),
    );
    tube.updateMatrixWorld();
    expect(ray.intersectObject(tube)[0].point.z).toBeCloseTo(0.001, 7);
  });

  it('rejects invalid sections, unbounded splines and over-budget expansions', () => {
    const bad: Part[] = [
      {
        mat: 'metal',
        loft: [
          [0, 0, 0, 1, 1, 0.6],
          [1, 0, 0, 1, 1, 0.1],
        ],
      },
      {
        mat: 'metal',
        loft: [
          [0, 0, 0, 1, 1, 0],
          [0, 0, 0, 1, 1, 0],
        ],
      },
      {
        mat: 'metal',
        sweep: [
          [0, 0, 0],
          [0, 0, 0],
        ],
        radius: 1,
      },
      {
        mat: 'metal',
        sweep: [
          [0, 0, 0],
          [1, 1, 1],
        ],
        radius: NaN,
      },
      { mat: 'metal', sweep: Array(33).fill([0, 0, 0]), radius: 1 },
    ];
    for (const part of bad) expect(() => buildDrawing(drawing(plate, part))).toThrow();
    expect(() =>
      buildDrawing(
        drawing(plate, {
          mat: 'metal',
          sweep: Array.from({ length: 32 }, (_, i) => [i, 0, 0]),
          radius: 1,
          repeat: [100, 0, 0, 0, 0, 0, 0],
        }),
      ),
    ).toThrow(/budget/);
  });
});
