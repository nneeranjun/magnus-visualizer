import { deskLaptops } from './tabletopLaptop';

// Closed envelope in mm from Apple’s Size and Weight tables. Each cutout is
// previewed with one representative generation, since ports vary by year.
// USB-C centres (mm up from the hinge) and the offset towards the underside
// are estimates shared by the laptop shell and the mating dock connectors.
export const slideMacs = {
  pro14: {
    ...deskLaptops.macbook14, thickness: deskLaptops.macbook14.height,
    ports: [43, 58], portX: -1.4,
  },
  pro16: {
    ...deskLaptops.macbook16, thickness: deskLaptops.macbook16.height,
    ports: [47, 62], portX: -1.4,
  },
  pro13: {
    name: 'MacBook Pro 13-inch (M2)', width: 304.1, depth: 212.4, thickness: 15.6,
    source: 'https://support.apple.com/en-us/111869', ports: [27, 42], portX: -1.4,
  },
  air13: {
    name: 'MacBook Air 13-inch (M4)', width: 304.1, depth: 215, thickness: 11.3,
    source: 'https://support.apple.com/en-us/122209', ports: [40, 55], portX: -1,
  },
  air15: {
    name: 'MacBook Air 15-inch (M4)', width: 340.4, depth: 237.6, thickness: 11.5,
    source: 'https://support.apple.com/en-us/122210', ports: [42, 57], portX: -1,
  },
  neo: {
    name: 'MacBook Neo', width: 297.5, depth: 206.4, thickness: 12.7,
    source: 'https://support.apple.com/en-us/126322', ports: [27, 42], portX: -1.1,
  },
} as const;

export type SlideMacId = keyof typeof slideMacs;
