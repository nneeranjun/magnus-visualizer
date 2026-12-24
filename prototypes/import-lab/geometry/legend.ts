import * as T from 'three';
// Rasterize only during browser export. Physical geometry remains testable in Node.
export function addLegends(root: T.Group) {
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.userData.legend) return;
    const canvas = document.createElement('canvas');
    const label = mesh.userData.legend;
    canvas.width = Math.min(256, Math.max(48, label.length * 38));
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.font = 'bold 52px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    const width = ctx.measureText(label).width;
    ctx.scale((canvas.width * 0.94) / width, 1);
    ctx.fillText(label, width / 1.88, 34);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    mesh.material = new T.MeshBasicMaterial({
      color: mesh.material.color,
      map,
      transparent: true,
      depthWrite: false,
    });
  });
}
