import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { expect, it, describe } from 'vitest';
import { batchPanels } from '../prototypes/case-lab/batch';
import { buildDrawing, type Drawing } from '../prototypes/import-lab/geometry';
import { expand } from '../prototypes/import-lab/geometry/modules';

function read(id: string): Drawing {
  return JSON.parse(
    readFileSync(new URL('../prototypes/import-lab/devices/' + id + '.json', import.meta.url), 'utf8'),
  );
}
describe('hybrid device compiler', () => {
  it.each([
    ['scarlett', 180, 47.5, 117],
    ['element', 114, 18, 70],
    ['ora', 100, 175, 141],
    ['brio', 110, 51.5, 45],
    ['q4', 303, 41.89, 121],
  ] as const)('keeps the %s envelope through panel batching', (key, w, h, d) => {
    const g = batchPanels(buildDrawing(read(key)));
    const bounds = new Box3().setFromObject(g, true);
    const size = bounds.getSize(new Vector3()).multiplyScalar(1000);
    expect(bounds.min.y).toBeCloseTo(0, 6);
    [w, h, d].forEach((n, i) => expect(size.getComponent(i)).toBeCloseTo(n, 2));
  });
  it('allows shared parts on a family-free drawing, even inside repeated definitions', () => {
    const doc = read('element');
    delete doc.family;
    doc.definitions = { port: [{ component: 'usb_c' }] };
    doc.parts = [
      { mat: 'dark', box: [114, 18, 69.27], at: [0, 9, 0.365] },
      { use: 'port', at: [-12, 9, -34.27], rot: [0, 180, 0], repeat: [2, 24, 0, 0, 0, 0, 0] },
    ];
    const model = buildDrawing(doc);
    expect(model.children.length).toBeGreaterThan(2);
    for (const [part, args] of [
      ['usb_c', []],
      ['usb_a', []],
      ['jack', [3]],
      ['dial', [5, 9]],
    ] as const)
      expect(expand(undefined, part, [...args])).toEqual(expand('audio', part, [...args]));
    doc.definitions.port = [{ component: 'xlr' }];
    expect(() => buildDrawing(doc)).toThrow(/requires a family/);
    doc.definitions.port = [{ component: 'usb_c' }];
    expect(() => buildDrawing({ ...doc, family: 'macropad' } as unknown as Drawing)).toThrow(/family/);
    expect(() => expand(undefined, '__proto__', [])).toThrow();
    expect(() => expand(undefined, 'usb_c', [0])).toThrow();
  });
  it('shares sockets and restricts specialist parts', () => {
    expect(expand('hub', 'usb_c', [])).toEqual(expand('speaker', 'usb_c', []));
    expect(() => expand('webcam', 'keycap', [1, 0])).toThrow();
    expect(() => expand('audio', 'constructor', [])).toThrow();
    expect(() => expand('speaker', '__proto__', [])).toThrow();
    expect(() => expand('hub', 'bank', [4, 12, 0])).toThrow();
    expect(() => expand('hub', 'bank', [12.5, 15, 1])).toThrow();
    expect(() => expand('speaker', 'driver', [Infinity, 0.4])).toThrow();
  });
  it('applies work limits inside components and validates new primitives', () => {
    for (const extra of [
      { component: 'dial', args: [10, 4], repeat: [256, 0, 0, 0, 0, 0, 0], at: [0, 0, 0], bad: true },
      { box: [2, 2, 2], radius: 2, mat: 'dark' },
      { label: '', size: [1, 2], mat: 'dark' },
      {
        lathe: [
          [1, 1],
          [2, 3],
        ],
        squareFrom: 3,
        mat: 'dark',
      },
      { component: 'bank', args: [12, 15, 0], repeat: [256, 0, 0, 0, 0, 0, 0] },
    ]) {
      const d = read('element');
      d.parts.push(extra as Drawing['parts'][number]);
      expect(() => buildDrawing(d)).toThrow();
    }
  });
  it('uses 61 keycaps on the ANSI Q4', () => {
    expect(read('q4').parts.filter((p) => 'component' in p && p.component === 'keycap')).toHaveLength(
      61,
    );
  });
});
