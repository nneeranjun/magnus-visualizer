import { Laptop, SlidersHorizontal, Usb } from 'lucide-react';
import { defineDevice } from './definition';
import { hubs, hubGeometry } from './hubs';
import { interfaces, interfaceGeometry } from './interfaces';
import { deskLaptops, laptopFootprint } from './laptops';

// New models belong in these existing families. Keys are stable saved setup fields.
type SupportedFamily = 'audioInterface' | 'hub' | 'laptop';

// The scene imports the corresponding components separately to keep the models lazy.
export const registry = {
  audioInterface: defineDevice({
    label: 'Audio interface',
    icon: SlidersHorizontal,
    groupName: 'audioInterface',
    since: 22,
    models: interfaces,
    defaultModel: 'scarlett',
    mount: { type: 'surface', riser: true, rearInset: 34 },
    side: 'right',
    edgeInset: 32,
    footprint: (model) => interfaceGeometry(model).footprint,
    rearLead: (model) => ({ type: 'usb', name: 'audio-interface-usb-lead', port: interfaceGeometry(model).lead }),
  }),
  hub: defineDevice({
    label: 'Thunderbolt hub or dock',
    icon: Usb,
    groupName: 'hub',
    since: 23,
    models: hubs,
    defaultModel: 'element',
    mount: { type: 'surface', riser: true, rearInset: 34 },
    side: 'left',
    edgeInset: 32,
    rearLead: (model) => ({ type: 'dc', name: 'dock-dc-lead', port: hubGeometry(model).lead }),
  }),
  laptop: defineDevice({
    label: 'Laptop stand',
    modelLabel: 'Laptop model',
    icon: Laptop,
    groupName: 'desk-laptop',
    since: 25,
    models: deskLaptops,
    defaultModel: 'macbook14',
    mount: { type: 'surface', riser: true, rearInset: 45 },
    side: 'right',
    edgeInset: 44,
    footprint: laptopFootprint,
  }),
} satisfies Record<SupportedFamily, unknown>;
