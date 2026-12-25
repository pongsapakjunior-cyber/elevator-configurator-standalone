# Manufacturer page

Open `?page=manufacturer`, or choose Manufacturer in the staff navigation. Customers do not see it.

- One A3 sheet drawn from the sizes entered for this lift: shaft plan, machine-room or top-floor
  plan, hoistway section and door entrance, each to the scale printed beside its title, with the
  data tables and drawing record. The buttons above the sheet show one view at a time.
- Machine room or machine-room-less, 1:1 or 2:1 roping, one lift or a duplex of two identical
  lifts, new or modernization. Parts that stay in a modernization are drawn grey.
- How a number is known is printed with it: plain = entered for this lift, `*` = usual value from
  shaft drawings of similar lifts, `≈` = not measured, `TBC` = the factory must confirm.
- 26 factory fields can be typed. Everything typed is printed. The 67 offset fields of the earlier
  fixed drawing are no longer asked for, but old links that hold them still print them.
- The distance between two lifts is worked out only after a divider thickness is entered.
- Decoration choices are not on this sheet. Lifting hooks are not drawn.
- The sheet stays in English when the staff page is in Thai.
- Export PDF gives one page. It is a picture, not selectable text; Download SVG stays vector.
- Staff links keep the factory fields. Customer links and QR codes leave them out.

This is a request for the factory to review, not a certified installation drawing. Machine and rail
positions, loads and structure belong to the manufacturer and the reviewing engineer.

Files: `assets/manufacturer.mjs` (page), `factory-geometry.mjs` (positions), `factory-drawing.mjs`
(views), `factory-data.mjs` (usual values), `factory-fields.mjs`, `drawing-pen.mjs`.

Checks: `node --test scripts/manufacturer.test.mjs scripts/lift-entry.test.mjs` and, with the site
running, `node scripts/check-lift-entry.mjs`.
