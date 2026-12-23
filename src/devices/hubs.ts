import { rearConnector, type DeviceSpec } from './spec';

// Port centers are estimates relative to the rear panel, viewed from behind.
interface HubSpec extends DeviceSpec {
  scope: 'overall';
  orientation: 'flat' | 'upright';
  power: { x: number; y: number };
}

export const hubs = {
  element: {
    sourceKind: 'manufacturer',
    scope: 'overall',
    orientation: 'flat',
    power: { x: 36, y: -1 },
    name: 'CalDigit Element Hub · Thunderbolt 4',
    width: 114,
    depth: 70,
    height: 18,
    note: 'Host port on the right. Port spacing and feet estimated.',
    source: 'https://downloads.caldigit.com/TBT4-USB4-Element-Hub/CalDigit_TB4_Element_Hub_manual_EN.pdf#page=15',
  },
  owc: {
    sourceKind: 'manufacturer',
    scope: 'overall',
    orientation: 'flat',
    power: { x: -39, y: -1 },
    name: 'OWC Thunderbolt 5 Hub',
    width: 178,
    depth: 78,
    height: 22,
    note: 'Port spacing, power button and feet estimated.',
    source: 'https://www.owc.com/solutions/thunderbolt-5-hub',
  },
  ts4: {
    sourceKind: 'manufacturer',
    scope: 'overall',
    orientation: 'upright',
    power: { x: 9, y: -44 },
    name: 'CalDigit TS4 · upright dock',
    width: 42,
    depth: 113.4,
    height: 141,
    note: 'Upright. Depth follows the English manual (CalDigit lists 113.0 mm on its support page). Fins and port centers are estimated.',
    source: 'https://downloads.caldigit.com/TS4/CalDigit_TS4_Manual.pdf#page=17',
  },
} as const satisfies Record<string, HubSpec>;
export type HubModel = keyof typeof hubs;

export function hubGeometry(model: HubModel) {
  const spec = hubs[model];
  const upright = spec.orientation === 'upright';
  const panelY = (spec.height + (upright ? 0 : 1)) / 2;
  const inset = upright ? 0.4 : 0.32;
  const panelZ = spec.depth / 2 - inset;
  return { panelY, panelZ, power: spec.power, lead: rearConnector(panelY, -panelZ, spec.power, inset) };
}
