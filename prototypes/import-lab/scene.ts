import { addLegends } from './geometry/legend';
import { buildDrawing, type Drawing } from './geometry';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildCase } from '../case-lab/generate';
import { batchPanels } from '../case-lab/batch';
import type { Recipe } from '../case-lab/architecture';

export async function inspect(spec: Recipe | Drawing) {
  const model = batchPanels('parts' in spec ? buildDrawing(spec) : buildCase(spec));
  addLegends(model);
  const bytes = (await new GLTFExporter().parseAsync(model, { binary: true })) as ArrayBuffer;
  const { scene: asset } = await new GLTFLoader().parseAsync(bytes, '');
  const size = new THREE.Box3()
    .setFromObject(asset, true)
    .getSize(new THREE.Vector3())
    .multiplyScalar(1000)
    .toArray();
  const { width, height, depth } = spec.published;
  if (size.some((n, i) => !Number.isFinite(n) || Math.abs(n - [width, height, depth][i]) > 0.05))
    throw Error('Export dimensions changed');
  let triangles = 0;
  asset.traverse((m) => {
    if (m instanceof THREE.Mesh)
      triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  });
  const scene = new THREE.Scene(),
    pivot = new THREE.Group();
  asset.position.y = -height / 2000;
  pivot.add(asset);
  scene.add(pivot, new THREE.HemisphereLight(0xffffff, 0xadb4c4, 1.6));
  for (const [x, y, z, i] of [
    [-3, 5, 4, 2.35],
    [4, 2, -3, 1.25],
  ]) {
    const light = new THREE.DirectionalLight(0xffffff, i);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const camera = new THREE.OrthographicCamera(-0.37, 0.37, 0.37, -0.37, 0.01, 5);
  if ('parts' in spec && (spec.family || Math.max(width, height, depth) < 350)) {
    camera.zoom = 660 / Math.hypot(width, height, depth);
    camera.updateProjectionMatrix();
  }
  camera.position.z = 2;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(640, 640);
  renderer.setClearColor(0xcfd2d5);
  const images: Record<string, string> = {};
  for (const [name, angles] of Object.entries({
    studio: [0.26, 0.68],
    front: [0, 0],
    side: [0, Math.PI / 2],
    rear: [0, Math.PI],
    top: [Math.PI / 2, 0],
  })) {
    pivot.rotation.set(angles[0], angles[1], 0);
    renderer.render(scene, camera);
    images[name] = renderer.domElement.toDataURL('image/png').split(',')[1];
  }
  const glb = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(new Blob([bytes]));
  });
  renderer.dispose();
  return { images, glb, metrics: { size, triangles, bytes: bytes.byteLength } };
}
