import { roundedCable } from '../src/monitorCables';
import { slideCableRoutes } from '../src/slideCables';
import { describe, expect, it } from 'vitest';
import { deskIds, getDesk } from '../src/catalog';
import { contacts, guardHanger, guardSlideEdge } from '../src/contact';
import { preview, sideFrameGeometry, trayGeometry } from '../src/geometry';
import { defaultHanger } from '../src/hanger';
import { defaultSetup, parseSetup } from '../src/setup';
import { sharedSetup, shareHash } from '../src/sharing/links';
import { secretlabCart } from '../src/shop/cart';
import { defaultSlideEdge, normalizeSlideEdge, slideProduct, type SlideEdge } from '../src/slideEdge';
import { slideMacs } from '../src/slideMac';
import { slidePlacement, soloFootprint } from '../src/slidePlacement';
import { devicePositions, moveTableDevice } from '../src/tabletop';

const magnet = defaultSlideEdge;
const solo: SlideEdge = { ...magnet, tier: 'solo', position: [0, 100], rotation: 90 };

describe('No-drill laptop docks', () => {
  it.each(deskIds)('keeps all MacBooks clear of the tray and overhang on %s', deskId => {
    const frame = sideFrameGeometry(deskId, trayGeometry(deskId));
    for (const model of slideProduct(magnet).models) {
      for (const side of ['left', 'right'] as const) for (const offset of [-1, 1]) {
        const dock = { ...magnet, side, offset, model };
        const { center: [x, , z], bottom } = slidePlacement(deskId, dock);
        expect(Math.abs(x) - slideMacs[model].thickness / 2).toBeGreaterThan(getDesk(deskId).width / 2);
        expect(bottom + 52).toBe(-getDesk(deskId).thickness - preview.sideRailHeight);
        expect(z - slideMacs[model].width / 2 - 21).toBeGreaterThanOrEqual(frame.mountFront - 1e-6);
        expect(z + slideMacs[model].width / 2).toBeLessThanOrEqual(frame.railFront + 1e-6);
        expect(contacts({ ...defaultSetup, deskId, slideEdge: dock })).toEqual([]);
      }
    }
  });
  it('blocks a shared rail overlap from either control', () => {
    const hanger = { ...defaultHanger, edge: 'left' as const, offset: 0 };
    expect(guardHanger({ ...defaultSetup, slideEdge: magnet }, hanger).hit).toBeDefined();
    expect(guardSlideEdge({ ...defaultSetup, hanger }, magnet).hit).toBeDefined();
    expect(guardSlideEdge({ ...defaultSetup, hanger }, { ...magnet, side: 'right' }).hit).toBeUndefined();
  });
  it('swivels around the ring and keeps the laptop inside the desktop', () => {
    const straight = soloFootprint({ ...solo, rotation: 0 });
    expect(soloFootprint(solo).front).toBeCloseTo(straight.left);
    expect(straight.left).toBeGreaterThan(straight.right);
    const setup = { ...defaultSetup, slideEdge: solo };
    const moved = moveTableDevice(setup, 'slideEdge', [5000, 5000]);
    expect(moved!.position[1] + soloFootprint(solo).front).toBeLessThan(350);
    const shelf = { ...setup, riser: { id: 'magnus-desk-riser' as const, x: 0 } };
    expect(devicePositions(shelf).slideEdge?.surface).toBe('desk');
    expect(normalizeSlideEdge({ ...solo, tier: 'magnet' })).toEqual(magnet);
  });
  it('preserves shared setups, excludes third-party products from the cart and rejects invalid data', () => {
    for (const slideEdge of [solo, { ...magnet, offset: -0.3, loaded: false }]) {
      const setup = { ...defaultSetup, slideEdge };
      expect(sharedSetup(shareHash(setup))?.slideEdge).toEqual(slideEdge);
      expect(secretlabCart(setup).items).toEqual(secretlabCart(defaultSetup).items);
      expect(secretlabCart(setup).manual[0].url).toEqual(slideProduct(slideEdge).url);
    }
    expect(parseSetup({ ...defaultSetup, version: 25 }).slideEdge).toBeUndefined();
    for (const patch of [{ tier: 'screw' }, { offset: 2 }, { model: 'invalid' }, { position: [0, NaN] }, { rotation: 181 }]) {
      expect(() => parseSetup({ ...defaultSetup, slideEdge: { ...magnet, ...patch } })).toThrow();
    }
  });
});

describe('Laptop dock USB-C routing', () => {
  it.each(deskIds)('terminates both leads inside the tray on %s', deskId => {
    const tray = trayGeometry(deskId);
    const docks: SlideEdge[] = [
      { ...magnet, offset: -1 }, { ...magnet, side: 'right', offset: 1 },
      ...[-180, -90, -45, 0, 45, 90, 180].map(rotation => ({ ...solo, rotation })),
    ];
    for (const slideEdge of docks) {
      const setup = { ...defaultSetup, deskId, slideEdge, cover: 100 };
      const routes = slideCableRoutes(setup);
      expect(routes).toHaveLength(2);
      expect(routes[1].port.y - routes[0].port.y).toBeCloseTo(15);
      expect(Math.abs(routes[1].inside[0].x - routes[0].inside[0].x)).toBeGreaterThan(4);
      for (const route of routes) {
        const { path, inside, port, direction } = route;
        expect(path[1].clone().sub(port).normalize().dot(direction)).toBeCloseTo(1);
        expect(path.slice(-inside.length)).toEqual(inside);
        const end = inside.at(-1)!;
        expect(Math.abs(end.x)).toBeLessThan(tray.length / 2);
        expect(end.y).toBeGreaterThan(tray.floor);
        expect(end.y).toBeLessThan(tray.rim);
        expect(end.z).toBeGreaterThan(tray.back);
        expect(end.z).toBeLessThan(tray.back + getDesk(deskId).tray.depth);
        expect(roundedCable(path).every(v => v.toArray().every(Number.isFinite))).toBe(true);
      }
    }
  });
  it('tracks the connector through swivel, removal and sharing', () => {
    const setup = { ...defaultSetup, slideEdge: { ...solo, rotation: 0, leads: 1 as const } };
    const routes = slideCableRoutes(sharedSetup(shareHash(setup))!);
    expect(routes).toHaveLength(1);
    expect(routes[0].port.x).toBeCloseTo(107.45);
    expect(slideCableRoutes({ ...defaultSetup, slideEdge: solo })[0].port.z).toBeCloseTo(100 - 107.45);
    expect(slideCableRoutes(defaultSetup)).toEqual([]);
  });
});
