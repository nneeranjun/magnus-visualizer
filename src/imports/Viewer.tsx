import { useEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ImportedModel } from './ImportedModel';
import type { Asset } from './data';

function Orbit() {
  const { camera, gl, invalidate } = useThree();
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enablePan = false;
    controls.minDistance = 1;
    controls.maxDistance = 6;
    controls.addEventListener('change', () => invalidate());
    return () => controls.dispose();
  }, [camera, gl, invalidate]);
  return null;
}

export function Viewer({ asset }: { asset: Asset }) {
  const [loaded, setLoaded] = useState<boolean>();
  return (
    <>
      <Canvas
        gl={{ antialias: true }}
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ position: [1, 1, 2], fov: 27, near: 0.01, far: 10 }}
      >
        <hemisphereLight intensity={2.2} />
        <directionalLight position={[3, 5, 4]} intensity={2.8} />
        <directionalLight position={[-4, 2, -3]} intensity={1.5} />
        <group scale={1 / Math.hypot(asset.width, asset.height, asset.depth)}>
          <group position-y={-asset.height / 2}>
            <ImportedModel asset={asset} onLoad={setLoaded} />
          </group>
        </group>
        <Orbit />
      </Canvas>
      {!loaded && (
        <img className="import-poster" src={'/__devices/' + asset.id + '/studio.png'} alt="Generated model" />
      )}
      <small>{loaded ? 'Drag to rotate' : loaded === false ? 'Preview unavailable' : 'Loading 3D…'}</small>
    </>
  );
}
