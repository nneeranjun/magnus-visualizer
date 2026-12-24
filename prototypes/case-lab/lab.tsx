import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import { Box3, Group, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { deskIds } from '../../src/catalog';
import { defaultPcMount, pcCases, pcMountGeometry } from '../../src/pcMount';
import { Panel, SideGlass } from '../../src/CaseParts';
import MidTowerCase from '../../src/MidTowerCase';
import { batchPanels } from './batch';
import { buildCase } from './generate';
import { corsair4000D } from './corsair';
import { h5Flow } from './h5';
import { sidePanel } from './exterior';
import north from './north.json';
import { evoTrial } from './evo-trial';
import EvoCase from '../../src/EvoCase';

const selected = new URLSearchParams(location.search).get('case');
const evo = selected === 'evo',
  h5 = selected === 'h5-flow',
  corsair = selected === '4000d-airflow';
const id = evo ? 'o11d-evo' : h5 ? 'h5-flow' : corsair ? '4000d-airflow' : 'north';
const spec = evo ? evoTrial : h5 ? h5Flow : corsair ? corsair4000D : north;
const standard = id !== 'north';
document.title = pcCases[id].name + ' · Case study';

const views = {
  Studio: [0.68, 0.26],
  Front: [0, 0],
  Glass: [Math.PI / 2, 0],
  Rear: [Math.PI, 0],
  Top: [0, Math.PI / 2],
};
function measure(root: Object3D) {
  const bounds = new Box3().setFromObject(root, true);
  let triangles = 0,
    meshes = 0;
  root.traverse((m) => {
    if (m instanceof Mesh) {
      meshes++;
      triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
    }
  });
  return {
    meshes,
    triangles,
    size: bounds
      .getSize(new Vector3())
      .multiplyScalar(1000)
      .toArray()
      .map((v) => Number(v.toFixed(3))),
  };
}
type Metrics = ReturnType<typeof measure>;
// Use the catalog fixture on both sides so the support plane is identical.
// This is a visual check, not automatic attachment registration.
function Holder() {
  const { tower, parts } = pcMountGeometry(deskIds[0], {
    ...defaultPcMount,
    model: id,
    ...pcCases[id].dimensions,
  });
  return (
    <group scale={0.001} position={[-tower.at[0] / 1000, -tower.at[1] / 1000, -tower.at[2] / 1000]}>
      {parts.map((part, i) => (
        <Panel key={i} p={part.at} s={part.size} c={part.color} />
      ))}
    </group>
  );
}
// The catalog shader assumes the camera orbits a stationary tower. This
// orthographic lab rotates both towers instead, so supply the local eye vector.
function GlassView({ pose, open, asset }: { pose: number[]; open: boolean; asset?: Object3D }) {
  const { scene, invalidate } = useThree();
  useLayoutEffect(() => {
    const [yaw, pitch] = pose;
    scene.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof ShaderMaterial)) return;
      o.visible = !open;
      const mat = o.material;
      if (!mat.uniforms.labEye) {
        mat.uniforms.labEye = { value: new Vector3() };
        mat.fragmentShader =
          'uniform vec3 labEye;\n' +
          mat.fragmentShader.replace('normalize(cameraPosition - worldPoint)', 'labEye');
        mat.needsUpdate = true;
      }
      mat.uniforms.labEye.value.set(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      );
    });
    invalidate();
  }, [scene, pose, open, asset, invalidate]);
  return null;
}
function PreviewTower({ model, mode }: { model: Object3D; mode: string }) {
  const { published: p, estimated: e } = spec;
  const { depth, center, height, vertical, horizontal } = sidePanel(spec);
  useLayoutEffect(() => {
    model.traverse((o) => {
      if (o.userData.panel) o.visible = mode === 'glb' || (mode === 'studio' && o.name === 'Front_glass');
    });
  }, [model, mode]);
  return (
    <group position-y={-p.height / 2000}>
      <primitive object={model} />
      {mode === 'studio' && (
        <group scale={0.001}>
          <SideGlass
            at={[-p.width / 2, center, p.depth / 2 - p.bodyDepth + depth / 2]}
            depth={depth}
            height={height}
            white={false}
            trim={[vertical, horizontal]}
            paint={e.frame}
          />
        </group>
      )}
    </group>
  );
}
function Camera() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.zoom = Math.min(size.width / 1.46, size.height / 0.68);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}
function Original({ onMeasure }: { onMeasure: (m: Metrics) => void }) {
  const ref = useRef<Group>(null);
  useEffect(() => {
    onMeasure(measure(ref.current!.clone(true)));
  }, [onMeasure]);
  return (
    <group ref={ref}>
      {id === 'o11d-evo' ? (
        <EvoCase finish="black" at={[0, 0, 0]} />
      ) : (
        <MidTowerCase model={id} finish="black" at={[0, 0, 0]} />
      )}
    </group>
  );
}
function Stats({ m }: { m?: Metrics }) {
  return (
    <div className="value">
      {m && (
        <>
          {m.size.join(' × ')} mm · {m.meshes} meshes · {m.triangles.toLocaleString('en-US')} triangles
        </>
      )}
    </div>
  );
}
function dispose(model: Object3D) {
  model.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
}
function Lab() {
  const [rgb, setRgb] = useState(true);
  const [mode, setMode] = useState(standard ? 'glb' : 'studio');
  const [mounted, setMounted] = useState(false);
  const [pose, move] = useState(standard ? views.Studio : views.Glass);
  const [original, record] = useState<Metrics>();
  const [asset, save] = useState<{ url: string; model: Object3D; stats: Metrics; bytes: number }>();
  const [error, fail] = useState(false);
  const source = useMemo(() => batchPanels(buildCase(spec, rgb)), [rgb]);
  const drag = useRef<number[] | null>(null);
  useEffect(() => {
    let loaded: Object3D | undefined;
    let url = '',
      alive = true;
    async function exportModel() {
      const bytes = (await new GLTFExporter().parseAsync(source, { binary: true })) as ArrayBuffer;
      const { scene } = await new GLTFLoader().parseAsync(bytes, '');
      loaded = scene;
      if (!alive) {
        dispose(scene);
        return;
      }
      for (const name of [
        'ATX_motherboard',
        'Graphics_card',
        'DDR_memory',
        'Liquid_cooler',
        'Power_supply',
        'Power_leads',
      ]) {
        if (!scene.getObjectByName(name)) throw Error('Missing component ' + name);
      }
      if (h5 || corsair) {
        for (const name of h5 ? ['Front_grille', 'PSU_intake'] : ['Front_grille']) {
          const vent = scene.getObjectByName(name);
          if (!(vent instanceof Mesh) || !vent.material.map?.image) throw Error('Missing mesh texture');
        }
        if (h5 && !scene.getObjectByName('Manufacturer_label')) throw Error('Missing front lettering');
      }
      const stats = measure(scene);
      if (JSON.stringify(measure(source)) !== JSON.stringify(stats)) throw Error('GLB mismatch');
      url = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
      save({ url, model: scene, stats, bytes: bytes.byteLength });
    }
    save(undefined);
    fail(false);
    exportModel().catch(() => {
      if (alive) fail(true);
    });
    return () => {
      alive = false;
      URL.revokeObjectURL(url);
      dispose(source);
      if (loaded) dispose(loaded);
    };
  }, [source]);
  return (
    <>
      <header>
        <div>
          <small>
            MAGNUS STUDIO　 /　 IMPORT EXPERIMENT　 {evo ? '04' : corsair ? '08' : h5 ? '06' : '02'}
          </small>
          <h1>{pcCases[id].name}</h1>
        </div>
        <nav>
          {Object.entries(views).map(([k, v]) => (
            <button key={k} aria-pressed={pose === v} onClick={() => move(v)}>
              {k}
            </button>
          ))}
          <button aria-pressed={mounted} onClick={() => setMounted(!mounted)}>
            Mount
          </button>
        </nav>
      </header>
      <div className="row controls">
        <nav aria-label="Glass treatment">
          {Object.entries({ studio: 'Studio glass', glb: 'GLB glass', open: 'Panel off' }).map(
            ([id, label]) => (
              <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
                {label}
              </button>
            ),
          )}
        </nav>
        <button aria-pressed={rgb} onClick={() => setRgb(!rgb)}>
          RGB {rgb ? 'on' : 'off'}
        </button>
      </div>
      <div
        className="stage"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = [e.clientX, e.clientY, ...pose];
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d)
            move([
              d[2] + (e.clientX - d[0]) * 0.01,
              Math.max(-1.57, Math.min(1.57, d[3] + (e.clientY - d[1]) * 0.01)),
            ]);
        }}
      >
        <Canvas
          orthographic
          camera={{ position: [0, 0, 2], near: 0.01, far: 5, zoom: 650 }}
          dpr={[1, 2]}
          flat
          frameloop="demand"
        >
          <Camera />
          <GlassView pose={pose} open={mode === 'open'} asset={asset?.model} />
          <hemisphereLight intensity={1.6} groundColor="#adb4c4" />
          <directionalLight position={[-3, 5, 4]} intensity={2.35} />
          <directionalLight position={[4, 2, -3]} intensity={1.25} />
          {[-1, 1].map((side) => (
            <group
              key={side}
              position-x={side * 0.365}
              position-y={mounted ? -0.045 : 0}
              rotation={[pose[1], pose[0], 0, 'XYZ']}
            >
              {mounted && <Holder />}
              {side === -1 ? (
                <Original onMeasure={record} />
              ) : (
                asset && <PreviewTower model={asset.model} mode={mode} />
              )}
            </group>
          ))}
        </Canvas>
      </div>
      <div className="grid">
        <div className="card">
          <span className="tag">A　/　CATALOG</span>
          <h2>Existing model</h2>
          <Stats m={original} />
          <p>
            {evo
              ? 'Catalog EVO · Dual chamber, glass front and side, ten fans and base I/O.'
              : h5
                ? 'Perforated front, shorter side glass and vented base. Sample build with three front fans.'
                : corsair
                  ? 'Alternating diagonal pairs and three front fans in the catalog build.'
                  : '11 slats · Sample ATX build, simulated glass reflections and textured grilles.'}
          </p>
        </div>
        <div className="card">
          <span className="tag">B　/　IMPORTED GLB</span>
          <h2>Generated from specifications</h2>
          <Stats m={asset?.stats} />
          <p>
            {evo
              ? 'Panoramic · Ten fans, 360 mm radiator, triple-fan GPU and a separate PSU chamber.'
              : h5
                ? 'Mesh front, exposed PSU vent and rectangular feet. One front fan as supplied by NZXT.'
                : corsair
                  ? 'Triangular lattice estimated from Corsair’s front photo. One front fan.'
                  : '10 slats · Sample ATX build, triple-fan GPU, liquid cooling and sleeved power cables.'}
          </p>
        </div>
      </div>
      <footer className="row">
        <p>
          Drag either case to rotate both. Dimensions show width × height × depth.
          <br />
          {corsair
            ? 'Body, trim and perforations are estimates. Vertical slots and sail emblem omitted.'
            : h5
              ? 'Trim, lettering, feet and perforations are estimates. Internal hardware is illustrative.'
              : 'GLB glass shows the exported tint on the right. Internal parts are illustrative.'}
        </p>
        <nav>
          <a href={standard ? spec.source : spec.source + '#page=6'} target="_blank" rel="noreferrer">
            {evo ? 'Lian Li' : corsair ? 'Corsair' : h5 ? 'NZXT' : 'Fractal'} specifications ↗
          </a>
          {asset ? (
            <a
              download={evo ? 'evo.glb' : corsair ? '4000d-airflow.glb' : h5 ? 'h5-flow.glb' : 'north-tg.glb'}
              href={asset.url}
            >
              Download GLB · {Math.round(asset.bytes / 1024)} KiB
            </a>
          ) : error ? (
            'GLB verification failed'
          ) : (
            'Checking GLB…'
          )}
        </nav>
      </footer>
    </>
  );
}
createRoot(document.getElementById('app')!).render(<Lab />);
