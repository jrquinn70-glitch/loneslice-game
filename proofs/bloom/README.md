# Rounded bloom review — September 10, 2026

This proof compares the preserved version-7 renderer with the revised production renderer, using the owner supplied `0.png` reference (local upload `01-0.png`). Public deployment remains version 7 until separately requested.

## Implemented
- Raw profile and raw shading are preserved. Native rendered single-cut and stencil raw frames match version 7 byte-for-byte.
- Baked exposed bread adds a positive, tapered dome above the existing crown, with a separate asymmetric raised crust lip. Crossing openings suppress internal lips and select the raised union rather than a lower trench.
- Ten photographic material finishes vary crust tone, mottling, scale, and seeded placement without replacing the baker's score pattern or requiring ten new image downloads. A shuffled bag gives all ten before repeating; a fixed finish/seed is retained in a saved or shared loaf. New template practice creates a new loaf.
- Automatic retracing waits for path-following movement instead of capturing every pointer-down near a cut. Shared endpoints, outward extensions, crossings, and close parallel cuts can start independent paths. A New cut override supports still finer details, and Deepen mode explicitly targets an existing incision.

## Validation
- Production GLSL compiled and rendered in native Mesa without GL errors, covering a single incision, wheat, crossing cuts, and stencils.
- Ten finishes produced distinct rendered frames; switching finishes leaves the raw frame unchanged.
- Actual GPU profile sample at depth .65 returned positive center displacement .11633896, compared with the former baked recess.
- Pointer-handler component tests draw a four-edge diamond sharing endpoints, two nearby parallel cuts, deliberately retrace an edge, and draw an overlapping new cut with the override.
- Backend tests verify finish/seed survives sharing and retrieval. Existing console and ownership tests pass.

This is an art-directed displacement model, not a calibrated dough simulation or a capacity test for thousands of concurrent players. The mesh does not model a fully overhanging curled flap. Visual approval belongs to the owner. No browser UI or physical-device performance testing was performed.

## Reproduce the proof
`node proofs/bloom/export.mjs OUTPUT_HTML OWNER_REFERENCE_PNG`

The HTML embeds its renderer, three existing photo textures, and the exact owner reference. It has no live-service dependency. The accompanying full-console review exercises the close-cut fix.
