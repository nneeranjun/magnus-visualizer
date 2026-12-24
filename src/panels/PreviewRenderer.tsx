import { Component, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Box3, OrthographicCamera, Vector3, type Group } from 'three';
import { PeripheralModel } from '../TabletopScene';
import { productKey, type Product } from '../peripherals';

type Props = { products: Product[]; previews: Map<string, string>; save: (key: string, url: string) => void };

// One temporary canvas for the whole library. Render one model per frame,
// then release the scene and reuse its transparent stills across panels.
function Still({ product, done }: { product: Product; done: (url: string) => void }) {
  const root = useRef<Group>(null);
  const captured = useRef(false);

  useFrame(({ gl, scene }) => {
    if (!root.current || captured.current) return;
    const box = new Box3().setFromObject(root.current);
    if (box.isEmpty()) return;
    const center = box.getCenter(new Vector3());
    const { kind, model } = product;
    const view =
      kind === 'laptop'
        ? [1, 0.32, 0.5]
        : kind === 'keyboard'
          ? [0.04, 1, 0.44]
          : kind === 'mouse'
            ? [0.55, 1, 0.46]
            : [0.36, 0.49, 1];
    const camera = new OrthographicCamera(-160, 160, 82, -82, 1, 5000);
    camera.position.set(view[0], view[1], view[2]).multiplyScalar(1200).add(center);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const size = box.applyMatrix4(camera.matrixWorldInverse).getSize(new Vector3());
    // Keep similarly shaped keyboards and laptops at comparable scales.
    const span = kind === 'keyboard' ? 465 : kind === 'laptop' ? 690 : model === 'element' ? 170 : 0;
    camera.zoom = Math.min(300 / Math.max(size.x, span), 150 / size.y);
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    captured.current = true;
    done(gl.domElement.toDataURL());
  }, 1);
  return (
    <group ref={root}>
      <PeripheralModel item={product} deskId="magnus-pro" />
    </group>
  );
}

// Keep the catalog usable if the browser cannot create another WebGL context.
export default class PreviewRenderer extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : <Gallery {...this.props} />;
  }
}

function Gallery({ products, save, previews }: Props) {
  const [, advance] = useState(0);
  const product = products.find((p) => !previews.has(productKey(p)));
  if (!product) return null;
  return (
    <div className="preview-renderer" aria-hidden="true">
      <Canvas dpr={1} gl={{ alpha: true, antialias: true }} frameloop="demand">
        <hemisphereLight intensity={2.1} />
        <directionalLight position={[350, 600, 550]} intensity={2.5} />
        <directionalLight position={[-450, 300, -400]} intensity={3} />
        <Still
          key={productKey(product)}
          product={product}
          done={(url) => {
            save(productKey(product), url);
            advance((n) => n + 1);
          }}
        />
      </Canvas>
    </div>
  );
}
