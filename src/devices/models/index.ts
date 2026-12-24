import type { Asset } from '../../imports/data';
import type { ComponentType } from 'react';
import type { Finish } from '../../catalog';
import type { DeviceKind, DeviceModel } from '..';
import AudioInterface from './AudioInterface';
import DeskLaptopScene from './DeskLaptopScene';
import ThunderboltHub from './ThunderboltHub';

// This is part of the lazy scene bundle. Every family must render all its model IDs.
export const deviceModels: {
  [K in DeviceKind]: ComponentType<{ model: DeviceModel<K>; finish: Finish; asset?: Asset }>;
} = {
  audioInterface: AudioInterface,
  hub: ThunderboltHub,
  laptop: DeskLaptopScene,
};
