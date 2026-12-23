import { Disc, Mark, Profile, Ring, Shell, black, graphite, silver } from '../parts/Primitives';
import { Port, Socket } from '../parts/Connectors';
import { hubGeometry, hubs, type HubModel } from '../hubs';

const alloy = '#84878e';

function LowHub({ model }: { model: 'element' | 'owc' }) {
  const { width: w, height: h, depth: d } = hubs[model];
  const owc = model === 'owc';
  const { panelY, panelZ: z, power } = hubGeometry(model);

  return (
    <>
      {[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => (
          <Disc key={a + ':' + b} at={[a * (w / 2 - 9), 0.6, b * (d / 2 - 8)]} r={5.8} h={1.2} />
        )),
      )}
      <group position-y={panelY}>
        {owc ? (
          <group rotation-x={-Math.PI / 2} position={[-0.08, -(h - 1) / 2, 0]}>
            <Profile w={w - 0.16} h={d - 0.64} depth={h - 1} r={8} color={alloy} metal={0.54} />
          </group>
        ) : (
          <Shell at={[-0.16, 0, 0]} size={[w - 0.32, h - 1, d - 1.1]} r={3.8} color={silver} metal={0.54} />
        )}
        {!owc && (
          <>
            <Mark flat at={[0, (h - 1) / 2 + 0.01, 0]} text="CalDigit" color={graphite} w={26} h={8} />
            {[-1, 1].map((i) => (
              <group key={i}>
                <Shell at={[i * 48, (h - 1) / 2 - 0.22, 0]} size={[5, 0.46, d - 1]} color={graphite} r={0.2} />
                <Shell at={[i * 48, (h - 1) / 2 - 0.12, 0]} size={[3.8, 0.28, d - 1]} color={alloy} r={0.12} />
                <group position-z={i * z - (i === 1 ? 5 : 0)}>
                  <Profile w={w - 1.4} h={h - 2} depth={5} color={black} r={4} />
                </group>
              </group>
            ))}
            <group rotation-y={Math.PI / 2} position-x={w / 2 - 0.32}>
              <Port x={0} />
              <Mark at={[0, 4, 0.1]} text="Computer" w={12} h={2} color={black} />
            </group>
          </>
        )}
        <group position-z={z}>
          {owc ? (
            <>
              <Port type="a" x={-70} blue />
              <Mark at={[-70, -6, 0.1]} text="USB 3.2 10Gb/s" w={15} h={2} />
              <Port x={-18} y={-1} />
              <Disc at={[-18, 5, 0.1]} r={0.75} h={0.12} axis="z" color="#85d4ff" />
              <Mark at={[-26, -1, 0.1]} text="ϟ" w={3} h={6} />
              <Mark at={[16, -1, 0.1]} text="OWC" w={15} h={6} />
              <Mark at={[50, -2, 0.1]} text="T H U N D E R B O L T   5   H U B" w={48} h={3} />
            </>
          ) : (
            [-34.5, -11.5, 11.5, 34.5].map((x) => <Port key={x} x={x} type="a" />)
          )}
        </group>
        <group rotation-y={Math.PI} position-z={-z}>
          {(owc ? [-18, 2, 22] : [-38, -18, 2]).map((x) => (
            <group key={x}>
              <Port x={x} y={-1} />
              <Mark at={[x + (owc ? -8 : 9), -1, 0.1]} text="ϟ" w={2.6} h={5} />
              {owc && <Disc r={0.75} h={0.14} axis="z" at={[x, 5, 0.1]} />}
            </group>
          ))}
          <Socket power {...power} />
          <Mark at={[owc ? power.x : 48, owc ? 6 : 0, 0.1]} text="DC IN" w={8} h={2.6} />
          {owc && <Shell at={[-62, 0, 0.14]} size={[3.4, 8, 0.2]} r={0.09} />}
        </group>
        {owc && (
          <group position-x={w / 2 - 0.16} rotation-y={Math.PI / 2}>
            <Ring r={4.5} t={0.16} at={[-15, 0, 0]} color={graphite} />
            <Mark text="⏻" at={[-15, -7, 0.02]} h={3} w={3} />
          </group>
        )}
      </group>
    </>
  );
}

// Panel coordinates estimated from https://downloads.caldigit.com/TS4/TS4-Chassis-Dimension.png
function TS4() {
  const { width: w, height: h, depth: d } = hubs.ts4;
  const { panelY, panelZ, power } = hubGeometry('ts4');
  return (
    <group position-y={panelY}>
      <Shell at={[0, 0, 0]} size={[w - 5, h - 5, d - 9]} color={graphite} r={2} />
      {Array.from({ length: 33 }, (_, i) => (
        <Shell
          key={i}
          at={[0, (i - 16) * 4.06, 0]}
          size={[w - 1, 2.4, d - 11]}
          r={0.85}
          color={alloy}
          metal={0.58}
        />
      ))}
      {[-1, 1].map((i) => (
        <group key={i}>
          <Shell at={[0, i * (h / 2 - 3.5), 0]} size={[w, 7, d]} r={2} color={alloy} metal={0.5} />
          <Shell at={[0, 0, i * (d / 2 - 3)]} size={[w, h, 5.2]} r={2} color={alloy} metal={0.5} />
        </group>
      ))}
      <group position-z={panelZ}>
        <Mark text="CalDigit" at={[0, 60, 0.12]} w={24} h={7} color={black} />
        <Disc at={[0, 50, 0.15]} r={0.8} h={0.2} axis="z" color="#6cccfa" />
        <Shell at={[0, -2, 0.16]} size={[2.6, 26, 0.22]} r={0.1} />
        <Shell at={[4, -8, 0.16]} size={[1.7, 13, 0.22]} r={0.1} />
        <Mark text="SD" at={[-5, -2, 0.14]} w={4} h={3} />
        <Socket x={6} y={-33} />
        <Port x={6} y={-52} vertical type="a" />
        {[-40, -52].map((y) => (
          <Port x={-7} key={y} y={y} vertical />
        ))}
        <Mark text="20W" at={[-7, -61, 0.15]} w={7} h={3} />
      </group>
      <group rotation-y={Math.PI} position-z={-panelZ}>
        {[-1, 1].flatMap((i) =>
          [-1, 1].map((j) => <Disc key={i + ':' + j} at={[i * 17, j * 66, 0.12]} axis="z" r={2.1} h={0.2} />),
        )}
        <Port x={-6} y={49} vertical />
        <Port x={10} y={49} vertical type="dp" />
        {[31, 20].map((y) => (
          <Socket key={y} x={-6} y={y} />
        ))}
        {[26, 4, -18].map((y) => (
          <group key={y}>
            <Port x={10} y={y} vertical />
            <Mark at={[15, y, 0.12]} text="ϟ" w={2} h={4} />
          </group>
        ))}
        {[-10, -2].flatMap((x) => [4, -18].map((y) => <Port key={x + ':' + y} x={x} y={y} type="a" vertical />))}
        <Port x={-8} y={-44} type="lan" />
        <Socket power {...power} />
        <Shell at={[8, -61, 0.1]} size={[9, 3, 0.16]} r={0.07} />
      </group>
    </group>
  );
}

export default function ThunderboltHub({ model }: { model: HubModel }) {
  return model === 'ts4' ? <TS4 /> : <LowHub model={model} />;
}
