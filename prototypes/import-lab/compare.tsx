import { createRoot } from 'react-dom/client';
import { useRef, useState, useLayoutEffect, Suspense } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import EvoCase from '../../src/EvoCase';
import MidTowerCase from '../../src/MidTowerCase';
import { pcCases, type CaseModel } from '../../src/pcMount';

declare const samples: Record<
  CaseModel,
  {
    glb: string;
    facts: number[];
    front: string;
    initial: string;
    views: number;
    issues: string[];
    metrics: { triangles: number; bytes: number };
  }
>;
const titles: Record<CaseModel, string> = {
  north: 'North',
  'h5-flow': 'H5 Flow',
  'o11d-evo': 'O11 EVO',
  '4000d-airflow': '4000D',
};
const views = {
  Studio: [0.68, 0.24],
  Front: [0, 0],
  Side: [Math.PI / 2, 0],
  Rear: [Math.PI, 0],
  Top: [0, Math.PI / 2],
};
function Camera({ pose }: { pose: number[] }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    const [yaw, pitch] = pose;
    camera.position
      .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(2);
    camera.lookAt(0, 0, 0);
    camera.zoom = Math.min(size.width / 0.72, size.height / 0.72);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, pose, invalidate]);
  return null;
}
function FromFile({ url, height }: { url: string; height: number }) {
  const file = useLoader(GLTFLoader, url);
  return <primitive object={file.scene} position-y={-height / 2000} />;
}
function Compare() {
  const [id, set] = useState<CaseModel>('north');
  const [pose, move] = useState(views.Studio);
  const anchor = useRef<number[]>([]);
  const item = samples[id];
  const url = 'data:model/gltf-binary;base64,' + item.glb;
  return (
    <>
      <small>MAGNUS Studio　 /　 Local vision benchmark</small>
      <header>
        <h1>{pcCases[id].name}</h1>
        <nav>
          {(Object.keys(samples) as CaseModel[]).map((k) => (
            <button key={k} onClick={() => set(k)} aria-pressed={id === k}>
              {titles[k]}
            </button>
          ))}
        </nav>
      </header>
      <section
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          anchor.current = [e.clientX, e.clientY, ...pose];
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const [x, y, yaw, pitch] = anchor.current;
            move([
              yaw + (e.clientX - x) * 0.012,
              Math.max(-1.56, Math.min(1.56, pitch + (e.clientY - y) * 0.01)),
            ]);
          }
        }}
      >
        {[false, true].map((auto) => (
          <article key={String(auto)}>
            <Canvas orthographic camera={{ near: 0.01, far: 5, position: [0, 0, 2] }} flat frameloop="demand">
              <Camera pose={pose} />
              <hemisphereLight intensity={1.6} groundColor="#adb4c4" />
              <directionalLight position={[-3, 5, 4]} intensity={2.35} />
              <directionalLight position={[4, 2, -3]} intensity={1.25} />
              <Suspense fallback={null}>
                {auto ? (
                  <FromFile url={url} height={item.facts[1]} />
                ) : id === 'o11d-evo' ? (
                  <EvoCase finish="black" at={[0, 0, 0]} />
                ) : (
                  <MidTowerCase key={id} model={id} at={[0, 0, 0]} finish="black" />
                )}
              </Suspense>
            </Canvas>
            <label>{auto ? 'B　 AUTOMATIC IMPORT' : 'A　 CATALOG'}</label>
          </article>
        ))}
      </section>
      <footer>
        <nav>
          {Object.entries(views).map(([k, v]) => (
            <button key={k} aria-pressed={pose === v} onClick={() => move(v)}>
              {k}
            </button>
          ))}
        </nav>
        <a href={url} download={id + '.glb'}>
          Download GLB · {Math.round(item.metrics.bytes / 1024)} KiB
        </a>
      </footer>
      <aside>
        <b>Review required</b>
        <p>
          {item.facts.join(' × ')} mm　 W × H × D　 ·　 {item.views} source images or pages　 ·　{' '}
          {item.metrics.triangles.toLocaleString()} triangles
        </p>
        <p>
          Front classification　{item.initial} → {item.front}　 ·　 Hardware and unmeasured details are
          estimates.
        </p>
        {item.issues.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </aside>
    </>
  );
}
createRoot(document.querySelector('main')!).render(<Compare />);
