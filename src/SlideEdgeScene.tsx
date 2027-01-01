import { mm } from './geometry';
import type { Point, Setup } from './setup';
import { slideProduct, type SlideEdge } from './slideEdge';
import { slideMacs } from './slideMac';
import { slidePlacement, soloPivot, soloSeat } from './slidePlacement';
import { devicePositions } from './tabletop';
import { SlideEdgeHardware } from './SlideEdgeHardware';
import { SlideBaseHardware } from './SlideBaseHardware';
import { SlideMac } from './SlideMacScene';

export function SlideEdgeScene({ setup, dock }: { setup: Setup; dock: SlideEdge }) {
  const { width, depth, thickness } = slideMacs[dock.model];
  if (dock.tier === 'solo') {
    const placement = devicePositions(setup).slideEdge;
    if (!placement) return null;
    const { position: [x, z], y } = placement;
    return <group name="slide-edge" position={[mm(x), mm(y), mm(z)]} userData={{ dragSection: 'slideEdge' }}
      rotation-y={(dock.rotation ?? 0) * Math.PI / 180 - Math.PI / 2}>
      <group position={[0, mm(soloSeat + depth / 2), mm(width / 2 - soloPivot)]}>
        <SlideBaseHardware model={dock.model} />
        {dock.loaded && <SlideMac model={dock.model} side="right" />}
      </group>
    </group>;
  }
  const { center, side, gap } = slidePlacement(setup.deskId, dock);
  return <group name="slide-edge" position={center.map(mm) as Point} scale-x={side}
    userData={{ dragSection: 'slideEdge' }}>
    <SlideEdgeHardware dock={dock} width={width} depth={depth} thickness={thickness}
      color={slideProduct(dock).color} gap={gap} />
    {dock.loaded && <SlideMac model={dock.model} side={dock.side} />}
  </group>;
}
