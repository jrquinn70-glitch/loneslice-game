# LoneSlice: one expansion-cut proof

This directory is intentionally outside `dist/`. It does not change the game or its deployed output.

- `renderer.mjs`: deterministic textured triangle rasterizer, shared by Node and the browser worker. No stroke-path or outline API is used. The two crust banks and exposed interior are separate connected mesh regions. A depth field controls both raw separation and baked expansion.
- `proof.template.html`: standalone comparison and fixed-cut retrace interaction. Only crossed depth samples increase. A full-pass button is provided for keyboard users.
- `export.mjs`: exports the three actual renderer frames, a labeled comparison, and a self-contained offline HTML proof.
- `test.mjs`: geometry, retrace, isolation, and export checks.
- `assets/`: copies of the existing project's generated texture assets. They are surface textures, not pre-generated loaf outcomes.

Run `node proofs/expansion-cut/export.mjs /absolute/output/path`, then `node proofs/expansion-cut/test.mjs /absolute/output/path`. The export uses the runtime's installed `sharp` dependency.

Acceptance intent: pointed raw endpoints; opening greatest through the middle; retracing deepens the same incision; a baked opening with fine golden texture and an asymmetrically lifted crust bank; no closed dark border.

Limits: this is an art-directed single-incision model, not calibrated physical dough simulation. It does not demonstrate arbitrary freehand paths, interacting cuts, multiple loaf types, or performance in the full game. Its visual acceptance remains with the user. No deployment or integration is included.
