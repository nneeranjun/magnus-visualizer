# Hybrid device drawings

These are GPT-6 assisted, individually reviewed photo studies. They exercise a common [drawing language](../drawings/Guide.md) and five component libraries. They do not add catalog entries, change saved setups, or run a cloud model. Render a JSON drawing from the repository root after the import lab dependencies are installed.

```sh
output=$(mktemp -d)
cp prototypes/import-lab/devices/element.json "$output/recipe.json"
node prototypes/import-lab/render.cjs "$output"
```

Each drawing supplies a palette and a list of parts. Omit family for an experimental device that needs only primitives and shared components. Specify a registered family to enable its specialist parts. This option applies only inside the prototype and does not register a device with the public catalog. The compiler resolves a component against the shared library and its family. The resulting primitives go through the same transform, triangle, nesting and size checks as explicit parts. A drawing can replace a component with ordinary geometry. Components never load external code or assets.

For example, use this part within a hub drawing to place four USB-A sockets on the front face. The origin is the middle of the row at the base of the sockets.

```json
{"component":"bank","args":[4,23,0],"at":[0,9.4,34.27]}
```

| Scope | Component parameters in mm unless noted |
|---|---|
| Shared | usb_a and usb_c take no arguments. jack takes aperture radius. dial takes radius and depth. |
| audio | xlr takes no arguments. halo takes ring radius and includes a dial. |
| hub | bank takes count, pitch and connector type (0 for USB-A, 1 for USB-C). |
| speaker | driver takes outer radius and dust cap fraction. waveguide takes half-width. |
| webcam | lens takes outer radius. |
| keyboard | keycap takes width in 19.05 mm units and a tone index (0, 1 or 2). |

Look up the palette identifiers in [the component builders](../geometry/modules). Each drawing can change their finishes. Missing materials, unknown families and mismatched components are rejected. A box accepts a radius capped at half the smallest dimension. A lathe revolves [radius, axial position] points around Z. Optional squareFrom gradually changes the circular section to a rounded square above that radius. A label takes plain printable ASCII and a size [width, height]. The browser paints the label before GLB export. The limit is 128 labels. Text approximates the markings with system type.

## Evidence and limitations

| Example | W × H × D in mm | Basis |
|---|---|---|
| [Scarlett 2i2, 4th generation](https://userguides.focusrite.com/hc/en-gb/articles/19640392541202-Scarlett-2i2-4th-Gen-Specifications) | 180 × 47.5 × 117 | Overall envelope. Knob offsets and illuminated meter states are illustrative. |
| [CalDigit Element Hub](https://www.caldigit.com/thunderbolt-4-element-hub/) | 114 × 18 × 70 | Long face across the desk. Port spacing, grooves and feet are estimated. |
| [Kanto ORA](https://kantoaudio.com/en-us/products/ora) | 100 × 175 × 141 | One powered speaker. Rear controls inferred from a different finish. Driver contours and connector projections are estimates. |
| [Brio 500](https://www.logitech.com/assets/66219/4/brio-500.pdf#page=10) | 110 × 51.5 × 45 | Includes clip. The drawing uses a compact pose. The installed open clip and cable clearance require separate measurements. |
| [Keychron Q4](https://www.keychron.com/products/keychron-q4-qmk-via-custom-mechanical-keyboard) | 303 × approximately 41.89 × 121 | Published front and back case heights are 19.7 and 33.8 mm without caps. The assembled target includes an estimated cap profile above the slope. |

The envelope check compares reloaded GLB dimensions to these drawing targets. It does not measure visual fidelity, prove mechanical clearance or validate installation. Production models are kept separate. Review before use in the application.
