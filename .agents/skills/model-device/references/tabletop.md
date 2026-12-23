# Desk peripherals and front-edge attachments

Paths are relative to the repository root. Use the smallest working example with the same physical behavior.

| Product behavior | Specification and fit | Renderer in `src/devices/models/` |
| --- | --- | --- |
| Self-contained hub or dock | `src/devices/hubs.ts` | `ThunderboltHub.tsx` |
| Asymmetric knobs, rear connectors and feet | `src/devices/interfaces.ts` | `AudioInterface.tsx` |
| Rotated chassis with a separate support | `src/devices/laptops.ts` | `DeskLaptopScene.tsx` |
| Keyboard and mouse dragged together | `src/desktopDevices.ts` | Separate `src/DesktopDevicesScene.tsx` |

## Dimensions and frames

Use `DeviceSpec` from `src/devices/spec.ts` for catalog entries. Retain literal IDs with `as const satisfies Record<string, FamilySpec>`. Add family-specific data such as port coordinates to the family type. Keep `sourceKind`, measurement `scope` and a plain-language `note` with each entry. Extend the type if an actual product uses a different measurement basis.

`TabletopScene` scales all of its children by `mm(1)` once. The scene's parent already applies desk lift. Within the device, +X is right, +Y is up, +Z faces the seated user. Start at the bottom of the feet, centered in X and Z unless the placement reference requires another origin. A Three.js box takes **[width, height, depth]**. Product listings often use a different order.

- **Overall dimensions** — `centeredFootprint` works for the hubs. On the Scarlett, subtract the front dial and rear rim before drawing the shell. Shift the shell by half the difference so the whole product remains centered.
- **Enclosure dimensions** — the M2 has a 107.95 mm shell. The example adds 3.15 mm behind and 13.56 mm in front for 124.66 mm of modeled depth. The feet add 2 mm to its height. These projections are estimates specific to the model.
- **Supported assembly** — the BookArc holds the MacBook upright and front to back. The laptop's published width runs along Z. Its installed height is the seat height plus the closed laptop's depth. `Footprint.support` describes only the stand on the shelf. Keep the full laptop envelope for collisions.

A footprint stores positive left, right, back and front distances from the origin. A placement rectangle stores signed desk coordinates. Reuse `devicePositions` and `moveTableDevice` in `src/tabletop.ts` to resolve both. A saved riser offset is relative to the shelf center. A rendered placement is desk-relative and includes Y. Do not add the shelf or mat height twice.

## Parts and cables

Import the parts you need from `src/devices/parts/`.

| Module | Reuse | Local convention |
| --- | --- | --- |
| `Primitives.tsx` | `Shell`, `Disc`, `Ring`, `Profile`, `Mark`, palette | Shell and disc are centered. Profile extrudes from zero toward +Z. Ring and mark face +Z unless flat. |
| `Connectors.tsx` | `Port` for USB-A, USB-C, DisplayPort and LAN, `Socket` for DC or small audio sockets, `Jack` for the audio interface | Author panel coordinates as viewed straight on. Match the actual opening and projection before reusing. |
| `Controls.tsx` | `Dial` and `Button` | Dial projection includes the pointer. Feed the same value to the envelope calculation. |

Rotate the rear panel by π about Y. Use `rearConnector` for a rear-facing lead. A port at panel X = 36 mm exits at device X = −36 mm. Keep the actual socket and lead center in one family geometry function. Point the first cable segment out of the panel before bending it. Mark the routed socket group with `userData.cableSocket` for mesh verification. For a side or moving socket, transform its own normal and position instead of assuming rear exit.

`src/tabletopCableRoutes.ts` returns millimetre paths and separate tray-only sections. `src/TabletopCables.tsx` renders the plug and `CableTube`. The existing hub DC and interface USB runs end in the tray. Do not invent a connected host. The upright laptop is intentionally unwired.

## Integration

Extend an existing product family only. The registered families are Thunderbolt hubs and docks, audio interfaces and laptop stands. The keyboard and mouse pair uses its own existing controls. For other supported equipment, see the [attachment guide](attachments.md). If the product needs a new category, stop before modeling.

1. Find the family in `src/devices/registry.ts`. Extend its catalog and renderer. Keep the family key, existing model IDs, default model, placement priority and menu intact.
2. Check the installed footprint, support, finish options and cable exit for the new model. Preserve placement when switching variants. Verify the actual desk and riser support before offering either surface.
3. Preserve the existing family's `since` version and the frozen link dictionary. Test an earlier share link and a round trip with the new model. Version incompatible setup changes separately.
4. Add independent installed dimensions in `tests/tabletopScale.test.tsx`. Transparent label planes count toward mesh bounds. Check the existing family budget, a blocked placement and a mixed desk. Verify any purchase mapping separately.

The registry supplies the existing picker, hover and drag identity, placement, cable routing when declared, history, setup parsing, sharing and export. The synthetic families in registration tests exercise the machinery only. They are outside the public catalog.
