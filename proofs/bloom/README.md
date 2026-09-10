# Rounded bloom and browning review — September 10, 2026

The current proof compares the preserved version-8 rounded-bloom renderer with the exposure-browning revision, using the owner supplied `0.png` reference (local upload `01-0.png`). The earlier rounded-bloom HTML remains a separate saved artifact. Public deployment remains version 7 until separately requested.

## Exposure-browning revision
- Baked material transitions through cream, gold, amber, and mahogany according to signed position beneath or above the raised ear. The darkening is asymmetric, never a closed perimeter stroke.
- Two scales of surface noise soften and vary the torn material boundary. Cut identity plus the saved loaf seed produces repeatable per-cut tilt and exposure differences, independent of camera or animation frame.
- Merged openings suppress internal lip browning and blend their exposure colors continuously.
- The vertex shader is byte-for-byte identical to version 8; raw single-cut and stencil renders are also byte-for-byte unchanged. The same native rendering checks cover crossings and all ten finishes.
- This is a visual exposure approximation, not a heat-transfer simulation. No browser/device performance audit was performed for this material-only revision.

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
