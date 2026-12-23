# Mounted, articulated and specialized devices

Choose a parent and a local origin from the existing assembly. Draw the mounting sequence from the desk outward. At each joint, share a pure calculation for the pivot, axis, travel, attachment surface and transformed cable exit. Include the actual clamp, adapter or pad in the contact volume. Record uncertainty on inferred pivots and stops.

| Task | Starting points under `src/` | Verify |
| --- | --- | --- |
| Monitor or arm | `monitors.ts` → `screenRig`, `MonitorScene.tsx`, `contact.ts`, `monitorSnap.ts` | VESA offsets, bend radius, post and elbow travel, neighboring screens, shelf, clamps and lid |
| Webcam or monitor light | `webcams.ts` → `webcamFit`, `ergoArch.ts`, `WebcamScene.tsx` | Parent light height, clip contact with magnetic adapter and combined load. Preserve the existing unlit light and omitted webcam lead. |
| Speaker and stand | `audioAccessories.ts`, `AudioAccessoriesScene.tsx`, `CompactSpeaker.tsx`, `EdifierMr3Scene.tsx`, `speakerCables.ts` → `portsFor` | Cabinet versus full depth, active and passive sides, inward yaw, tilt, sliding clamps, stand channel and speaker contact with other devices |
| Microphone and boom | `microphones.ts`, `MicrophoneScene.tsx`, `audioAccessories.ts`, `AudioAccessoriesScene.tsx` | Yoke clearance, actual socket type, folded pose, rear and side mounting, mic adjustment during folding |
| PC and holder | `pcMount.ts`, `CaseParts.tsx`, `EvoCase.tsx`, `MidTowerCase.tsx`, `pcCables.ts` | Dimensions including feet, rated mass, load pads, floor clearance, glass side and borders, GPU and PSU outlets |
| Headset and hanger | `hanger.ts`, `HangerScene.tsx`, `HeadsetScene.tsx` | Band resting on the hanger, earcup clearance, side-to-front transitions, legs and PC |
| Desk and cable accessories | `geometry.ts`, `riser.ts`, `riserFit.ts`, `powerStrip.ts`, `trayLead.ts`, `CableTube.tsx` | Cross section, tray slot, opening arc, fasteners, riser columns, both cable endpoints and slack |

## Match existing conventions

- Check units at the parent boundary. `CompactSpeaker` uses a millimetre group. `WebcamScene` converts individual coordinates to metres. `CableTube` takes a path and radius in millimetres and performs the conversion internally. Double conversion produces a thousandfold error.
- For moving hardware, update the relevant bodies and guards in `contact.ts`. Sweep through intermediate poses as well as endpoints. Test a blocked path with a clear destination. Keep menu changes and direct manipulation subject to the same limits. Test both directions and confirm that unrelated geometry remains movable.
- For dense details, reuse the keyboard's instanced keycaps, the C920s combined grille geometry, or the case's generated texture approach. Reuse `SideGlass` for suitable case panels. Check the product's actual border, opacity and visible interior. Use `TubeGeometry` for swept supports like the BookArc and extruded sections for constant profiles.
- Use the closest existing physical finish. Keep preview lighting separate from material color. Check the scene and the downloadable snapshot because custom shaders have export fallbacks. Dispose owned geometries and textures when replaced or unmounted. Keep drag-only handles out of exports.
