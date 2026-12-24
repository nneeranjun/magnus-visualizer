import { describe, expect, it } from 'vitest';
import { curvedGeometry } from '../prototypes/import-lab/geometry/curves';

describe('loft sampling', () => {
  it('resolves small corner arcs even on long, thin faces', () => {
    const geometry = curvedGeometry({
      loft: [
        [-0.1, 0, 0, 120, 20, 1],
        [0.1, 0, 0, 120, 20, 1],
      ],
    });
    const pos = geometry.attributes.position;
    const samples = new Set<number>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i);
      if (x > 59 && y > 9) {
        expect(Math.hypot(x - 59, y - 9)).toBeCloseTo(1, 4);
        samples.add(x);
      }
    }
    expect(samples.size).toBeGreaterThan(6);
  });

  it('preserves a linear taper through intermediate sections', () => {
    const geometry = curvedGeometry({
      loft: [
        [0, 0, 0, 10, 10, 1],
        [5, 0, 0, 20, 10, 1],
        [10, 0, 0, 30, 10, 1],
      ],
    });
    const pos = geometry.attributes.position;
    const radii = new Map<number, number>();
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      radii.set(z, Math.max(pos.getX(i), radii.get(z) ?? 0));
    }
    expect(radii.size).toBeGreaterThan(3);
    for (const [z, x] of radii) expect(x).toBeCloseTo(5 + z, 5);
  });
});
