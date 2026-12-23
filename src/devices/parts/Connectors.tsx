import { Disc, Profile, Ring, Shell, graphite, silver } from './Primitives';

const voidColor = '#08090c';

// Local +Z faces out of the panel. The rim, recess and tongue occupy 0.32 mm.
export function Port({
  x,
  y = 0,
  type = 'c',
  vertical = false,
  blue = false,
}: {
  x: number;
  y?: number;
  type?: 'a' | 'c' | 'dp' | 'lan';
  vertical?: boolean;
  blue?: boolean;
}) {
  const [w, h, r] = { a: [14, 6.8, 0.6], c: [9.6, 4.2, 2], dp: [17, 6.5, 0.6], lan: [14, 13, 0.7] }[type];
  return (
    <group position={[x, y, 0]} rotation-z={vertical ? Math.PI / 2 : 0}>
      <Profile w={w} h={h} r={r} depth={0.1} color={silver} metal={0.6} />
      <Profile w={w - 0.7} h={h - 0.7} r={r - 0.35} depth={0.2} color={voidColor} />
      {type === 'lan' ? (
        <>
          <Shell at={[0, -5, 0.26]} size={[6, 3, 0.12]} r={0.05} color={graphite} />
          {Array.from({ length: 8 }, (_, i) => (
            <Shell key={i} at={[i - 3.5, 4, 0.25]} size={[0.45, 2, 0.12]} r={0.04} color="#e6bd6c" />
          ))}
        </>
      ) : (
        <Shell
          at={[0, type === 'a' ? 1 : 0, 0.26]}
          size={[w - 3, type === 'a' ? 2.2 : 0.85, 0.12]}
          r={0.05}
          color={blue ? '#1374ac' : '#565961'}
        />
      )}
    </group>
  );
}

export function Socket({ x, y = 0, power = false }: { x: number; y?: number; power?: boolean }) {
  const r = power ? 4.3 : 2.7;
  return (
    <group position={[x, y, 0]} userData={{ cableSocket: power }}>
      <Disc r={r} h={0.14} at={[0, 0, 0.08]} axis="z" color={voidColor} />
      <Ring r={r - 0.3} t={0.16} at={[0, 0, 0.2]} color={power ? graphite : silver} />
      {power && <Disc r={1.1} h={0.16} at={[0, 0, 0.2]} axis="z" color={silver} />}
    </group>
  );
}

export function Jack({ x, y, xlr = false }: { x: number; y: number; xlr?: boolean }) {
  return (
    <group position={[x, y, 0]}>
      <Disc at={[0, 0, 0.5]} axis="z" r={xlr ? 11.4 : 5} h={2} color={xlr ? graphite : silver} />
      <Disc at={[0, 0, 1.6]} axis="z" r={xlr ? 9.4 : 3.18} h={0.5} color="#08080b" />
      {xlr && (
        <>
          <Ring at={[0, 0, 2]} r={3.7} t={0.6} color="#717279" />
          {[0, 1, 2].map((n) => (
            <Disc
              key={n}
              at={[6.4 * Math.cos(n * 2.094 + 0.52), 6.4 * Math.sin(n * 2.094 + 0.52), 2]}
              axis="z"
              r={1.35}
              h={0.5}
              color="#64666d"
            />
          ))}
        </>
      )}
    </group>
  );
}
