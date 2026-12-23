import { Disc, Mark, Ring, Shell, graphite, pale } from './Primitives';

export function Dial({
  x,
  y,
  r,
  projection = 10.56,
  halo = false,
}: {
  x: number;
  y: number;
  r: number;
  projection?: number;
  halo?: boolean;
}) {
  const h = projection - 0.56; // Include the raised pointer in the total depth.
  return (
    <group position={[x, y, 0]}>
      <Ring at={[0, 0, 0.8]} r={r + 1.2} t={0.95} color={halo ? '#4bbd8f' : '#808188'} />
      <Disc at={[0, 0, h / 2]} axis="z" r={r} h={h} color={graphite} />
      <Disc at={[0, 0, h]} axis="z" r={r - 0.65} h={0.8} color="#222328" />
      <group rotation-z={0.58}>
        <Shell at={[0, r * 0.68, h + 0.46]} size={[1.1, r * 0.53, 0.2]} color={pale} />
      </group>
    </group>
  );
}
export function Button({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <group position={[x, y, 0]}>
      <Shell at={[0, 0, 1]} size={[10.6, 5.8, 2.3]} r={1} color="#41414a" />
      <Mark at={[0, 0, 2.25]} text={text} w={10} h={3.1} />
    </group>
  );
}
