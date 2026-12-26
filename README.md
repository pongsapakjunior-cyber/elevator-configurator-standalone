# Schneider Lift Engineering Sizing Layout

Standalone 3D elevator configurator for preparing and sharing an initial engineering sizing layout and cabin-decoration schedule with customers.

## Use

- Open the hosted page to configure the lift dimensions and project details.
- Use **Model & dimensions** to set car width, depth and height, choose one- or two-side openings, use either one common floor height or individual floor-by-floor heights, and independently show or hide the floor-by-floor callouts in customer output.
- Use **Decoration** to choose a Schneider cabin collection and select individual ceiling, floor and handrail cards with cleaned product previews.
- **Door height** sits beside door width; empty or missing means 2,100 mm.
- **Job** records single or duplex, new or modernization, machine room or machine-room-less, and 1:1 or 2:1 roping.
- **Not all floors measured** keeps one usual floor height and lets staff enter only the floors that were measured. The drawing marks the others `≈`.
- **Specification** takes a brochure link and a safety checklist. Customers see only what staff ticked.
- **Save** keeps the lift on this phone or computer, and a lift opened from a quotation is saved by itself. **Saved lifts** searches them. Nothing is sent to a server, so another device does not see them.
- **ไทย / EN** switches the staff page to Thai. The factory drawing stays in English.
- Use **Copy customer link** to create a read-only presentation URL with `panel=0`.
- Use **QR customer link** to display the same customer URL as a QR code or download it as a print-ready SVG.
- Both pages and all selections are stored in the URL, so no customer or project data is sent to a backend.

## Deployment

This static site can be published from the repository root with Vercel or GitHub Pages. It has no build step. For local review, run `node scripts/serve.mjs` and open `http://127.0.0.1:4173`.

The app currently loads Three.js 0.184.0 from unpkg. The Schneider logo, fonts, cabin collection images and individual transparent finish assets are included with the site. QR codes are generated locally with the vendored MIT-licensed `qrcode-generator` 2.0.4 module. The cleaned finish sheets can be split again with `scripts/split-finish-sheets.ps1`.

Cabin collection names and images are based on the Schneider Lift Thailand design collection. Final finishes should be confirmed with physical samples before manufacture.

## 3D model (Model & dimensions step)

The layout in `index.html` keeps every dimension; these files only change how it looks and is framed. None of them writes a setting or a URL.

- `assets/model-realism.mjs`: real surfaces, the customer's own cabin and door finishes, and the modelled machine-room parts (`assets/studio/parts/machine-room.glb`).
- `assets/lift-parts.mjs`: puts the Blender-modelled shaft, car frame, door gear, counterweight, pit and drive parts (`assets/studio/parts/lift.glb`) where the layout placed the plain shapes, at the same sizes. Lifts above 12 floors keep simple landings and brackets so phones stay quick.
- `assets/model-light.mjs`: soft traced daylight and smooth edges. It measures the device first: fast devices show it all the time, slower ones once the picture rests, very slow ones keep the plain view. It stops drawing when nothing moves.
- `assets/model-dimensions.mjs`: dimension lines and labels, placed beside the lift and above the controls.
- `assets/model-presentation.mjs`, `model-presentation.css`: views, framing, floor buttons and layout.

The parts are typical lift equipment, not one manufacturer's exact product. To change one, edit `scripts/blender/build_lift.py` and rebuild (see the next section for the setup):

```bash
cd scripts/blender && python build_lift.py   # -> assets/studio/parts/lift.glb
```

Check: with the site running, `node scripts/check-model-light.mjs`.

## Factory drawing (Manufacturer page)

`assets/manufacturer.mjs` draws plan, section and data sheets from the current lift (`factory-geometry.mjs`, `factory-drawing.mjs`, `factory-data.mjs`, `drawing-pen.mjs`). A plain number was entered, `*` is a usual value, `≈` was not measured and `TBC` is unknown. It is a request to the factory, not an approved drawing.

Offered speeds, loads and persons are in `assets/lift-range.mjs`.

Checks: `node --test scripts/lift-entry.test.mjs scripts/manufacturer.test.mjs` and, with the site running, `node scripts/check-lift-entry.mjs`.

## 3D cabin (Decoration step)

The Decoration step opens on a 3D cabin built at the quoted car size; **Photo** switches to the collection photograph. The customer view (`panel=0`) is a confirmation of the quotation: it lists the chosen finishes and nothing can be changed. Staff change finishes on the staff page.

- `assets/cabin-studio-data.mjs`: cabin looks, door layout, ride timing and link data (no DOM). `RIDE` holds the door times, acceleration and jerk used by both the cabin ride and the model page.
- `assets/cabin-studio.mjs`, `cabin-studio-parts.mjs`, `cabin-studio-ui.mjs`, `cabin-studio.css`: the viewer, the Blender parts and the list of chosen finishes.
- `assets/cabin-studio-walls.mjs`: wall layouts, stones and inlaid floors of the SC-C and SC-H cabins from the website's collection; `assets/cabin-etch.mjs`: their etched patterns, shared with the website.
- Glass cabins (`SSE-…`, `SC-H206`, `SC-H224` to `SC-H227` and the four `GLASS-…`) open from the outside and can be seen from inside, looking out and from the landing. Their outside shells come from `scripts/blender/build_glass_cabins.py` and the city they look out on from `scripts/blender/render_outlook.py`. The names of the `GLASS-…` cabins are placeholders until the factory codes are known; `render_glass_cabins.py` makes their pictures.
- The photograph is the fallback when the 3D cabin cannot start. Inside the dashboard the photograph opens first.

Ceilings, handrails, operating panels, door frames, sills and trims are modelled in Blender by script. They follow the catalogue pictures by eye and are not manufacturing data. To change one, edit the script and rebuild:

```bash
pip install bpy==5.3.1 numpy pillow          # Python 3.13
python scripts/blender/build_parts.py cd-004 # shapes -> assets/studio/parts
python scripts/blender/bake_light.py cd-004  # how that ceiling lights the cabin -> assets/studio/light
python scripts/blender/build_walls.py c001    # wall panels, joints and light lines -> assets/studio/parts/wall-*
python scripts/stones.py carrara              # marbles, granites and photographed feature panels -> assets/studio/stone (needs numpy, opencv)
python scripts/blender/build_glass_cabins.py sse-240  # outside of a glass cabin -> assets/studio/parts
python scripts/blender/render_outlook.py     # view out of the glass -> assets/studio/outlook.webp
python scripts/build-studio-textures.py      # floors, doors, panel faces and thumbnails
```

Checks: `node --test scripts/cabin-studio.test.mjs` and, with the site running, `node scripts/check-cabin-studio.mjs`.
