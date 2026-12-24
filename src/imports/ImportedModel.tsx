import { useEffect, useState } from 'react';
import { Box3, Group, Mesh, Vector3 } from 'three';
import { localImporter, type Asset } from './data';

function dispose(group: Group) {
  group.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    for (const material of [child.material].flat()) {
      material.map?.dispose();
      material.dispose();
    }
  });
}

// A shared setup may reference only an immutable local ID, never an external GLB URL.
export function ImportedModel({ asset, onLoad }: { asset: Asset; onLoad?: (ready: boolean) => void }) {
  const { id, width, height, depth } = asset;
  const [model, setModel] = useState<Group>();
  useEffect(() => {
    if (!localImporter) return;
    let live = true;
    let group: Group | undefined;
    setModel(undefined);
    import('three/addons/loaders/GLTFLoader.js')
      .then(async ({ GLTFLoader }) => {
        const { scene } = await new GLTFLoader().loadAsync('/__devices/' + id + '/case.glb');
        const bounds = new Box3().setFromObject(scene, true);
        const size = bounds.getSize(new Vector3()).multiplyScalar(1000);
        if (!live) return dispose(scene);
        if (size.distanceTo(new Vector3(width, height, depth)) > 0.1) {
          dispose(scene);
          throw Error('Incorrect asset dimensions');
        }
        const center = bounds.getCenter(new Vector3());
        scene.position.sub(new Vector3(center.x, bounds.min.y, center.z));
        group = scene;
        setModel(scene);
        onLoad?.(true);
      })
      .catch(() => {
        if (live) onLoad?.(false);
      });
    return () => {
      live = false;
      if (group) dispose(group);
    };
  }, [id, width, height, depth, onLoad]);
  return model ? (
    <group scale={1000} name={asset.name}>
      <primitive object={model} />
    </group>
  ) : (
    <mesh position-y={height / 2} name="Imported device envelope">
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color="#749cca" transparent opacity={0.48} />
    </mesh>
  );
}
