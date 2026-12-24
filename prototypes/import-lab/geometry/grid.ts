import { BufferGeometry, Float32BufferAttribute } from 'three';

// Tile a thin sheet with open cells. Each outer edge and its matching
// inner edge form a quad. The lattice divides a cell into four triangles.
export function grid(
  width: number,
  height: number,
  cols: number,
  rows: number,
  ratio: number,
  pattern: string,
) {
  const positions: number[] = [];
  type Point = [number, number];
  const a: Point = [-1, -1],
    b: Point = [1, -1],
    c: Point = [1, 1],
    d: Point = [-1, 1],
    o: Point = [0, 0];
  const loops: Point[][] =
    pattern === 'lattice'
      ? [
          [a, b, o],
          [b, c, o],
          [c, d, o],
          [d, a, o],
        ]
      : pattern === 'round'
        ? [[a, [0, -1], b, [1, 0], c, [0, 1], d, [-1, 0]]]
        : [[a, b, c, d]];
  const dx = width / cols / 2,
    dy = height / rows / 2;
  for (const loop of loops) {
    const cx = loop.reduce((sum, p) => sum + p[0], 0) / loop.length;
    const cy = loop.reduce((sum, p) => sum + p[1], 0) / loop.length;
    const inner = loop.map(([x, y]): Point => {
      const scale = pattern === 'round' ? ratio / Math.hypot(x, y) : ratio;
      return [cx + (x - cx) * scale, cy + (y - cy) * scale];
    });
    for (let i = 0; i < loop.length; i++) {
      const k = (i + 1) % loop.length;
      const face = [loop[i], loop[k], inner[k], inner[k], inner[i], loop[i]];
      for (let j = 0; j < rows; j++)
        for (let l = 0; l < cols; l++)
          for (const [x, y] of face)
            positions.push((2 * l + 1 - cols + x) * dx, (2 * j + 1 - rows + y) * dy, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
