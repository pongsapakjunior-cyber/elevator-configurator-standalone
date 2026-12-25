# Schneider Lift Engineering Sizing Layout

Standalone 3D elevator configurator for preparing and sharing an initial engineering sizing layout and cabin-decoration schedule with customers.

## Use

- Open the hosted page to configure the lift dimensions and project details.
- Use **Model & dimensions** to set car width, depth and height, choose one- or two-side openings, use either one common floor height or individual floor-by-floor heights, and independently show or hide the floor-by-floor callouts in customer output.
- Use **Decoration** to choose a Schneider cabin collection and select individual ceiling, floor and handrail cards with cleaned product previews.
- Use **Copy customer link** to create a read-only presentation URL with `panel=0`.
- Use **QR customer link** to display the same customer URL as a QR code or download it as a print-ready SVG.
- Both pages and all selections are stored in the URL, so no customer or project data is sent to a backend.

## Deployment

This static site can be published from the repository root with Vercel or GitHub Pages. It has no build step. For local review, run `node scripts/serve.mjs` and open `http://127.0.0.1:4173`.

The app currently loads Three.js 0.184.0 from unpkg. The Schneider logo, fonts, cabin collection images and individual transparent finish assets are included with the site. QR codes are generated locally with the vendored MIT-licensed `qrcode-generator` 2.0.4 module. The cleaned finish sheets can be split again with `scripts/split-finish-sheets.ps1`.

Cabin collection names and images are based on the Schneider Lift Thailand design collection. Final finishes should be confirmed with physical samples before manufacture.

## 3D model (Model & dimensions step)

The schematic from `index.html` keeps every dimension; these files only change how it looks and is framed. None of them writes a setting or a URL.

- `assets/model-realism.mjs`: real surfaces, the customer's own cabin and door finishes, and the modelled machine-room parts (`assets/studio/parts/machine-room.glb`).
- `assets/model-light.mjs`: soft traced daylight and smooth edges. It measures the device first: fast devices show it all the time, slower ones once the picture rests, very slow ones keep the plain view. It stops drawing when nothing moves.
- `assets/model-dimensions.mjs`: dimension lines and labels, placed beside the lift and above the controls.
- `assets/model-presentation.mjs`, `model-presentation.css`: views, framing, floor buttons and layout.

Check: with the site running, `node scripts/check-model-light.mjs`.

## 3D cabin (Decoration step)

The Decoration step opens on a 3D cabin built at the quoted car size; **Photo** switches to the collection photograph. In the customer view (`panel=0`) finishes can be changed, while size, load, speed and floors stay as quoted.

- `assets/cabin-studio-data.mjs`: cabin looks, door layout, ride timing and link data (no DOM). `RIDE` holds the door times, acceleration and jerk used by both the cabin ride and the model page.
- `assets/cabin-studio.mjs`, `cabin-studio-parts.mjs`, `cabin-studio-ui.mjs`, `cabin-studio.css`: the viewer, the Blender parts and the finish picker.
- `b=` in a customer link stores the quoted finishes, so "Back to quoted" still works after changes. It is added only once something differs; links without it behave as before.
- Curved and full-glass cabins (`SSE-210`, `SSE-240`, `SC-H206`, `SSE-260`) have no 3D cabin and show their photograph. The photograph is also the fallback when the 3D cabin cannot start. Inside the dashboard the photograph opens first.

Ceilings, handrails, operating panels, door frames, sills and trims are modelled in Blender by script. They follow the catalogue pictures by eye and are not manufacturing data. To change one, edit the script and rebuild:

```bash
pip install bpy==5.3.1 numpy pillow          # Python 3.13
python scripts/blender/build_parts.py cd-004 # shapes -> assets/studio/parts
python scripts/blender/bake_light.py cd-004  # how that ceiling lights the cabin -> assets/studio/light
python scripts/build-studio-textures.py      # floors, doors, panel faces and thumbnails
```

Checks: `node --test scripts/cabin-studio.test.mjs` and, with the site running, `node scripts/check-cabin-studio.mjs`.
