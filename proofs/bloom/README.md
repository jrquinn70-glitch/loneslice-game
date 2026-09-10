# Procedural crumb review — September 10, 2026

The proof compares the preserved version-9 browned-bloom renderer with seeded procedural exposed crumb. Previous HTML proofs remain separate saved artifacts. This revision is saved without public deployment.

- Two jittered, asymmetric pore layers use a full uint32 per-bake seed. Larger pores concentrate centrally; smaller pores remain near crust walls. Soft internal shading and one-sided highlights suggest cavity depth without outlined rings.
- Opening-direction tensors stretch the pores and blend at intersections. Centers stay anchored in loaf coordinates while turning the camera. Rare fine strands and sheltered-fold sheen complement the existing torn material boundary.
- Every actual bake renews the crumb seed. Comparison, saving and sharing retain it. Older designs fall back to their bake seed. Seed matching is deterministic in the same renderer; cross-device floating-point shader differences can affect exact pixels.
- Geometry and raw materials remain unchanged from version 9. Browning and ten crust finishes are retained. This is a procedural material approximation, not resolved internal dough geometry or calibrated baking physics.
- Native GLSL tests cover seed repeatability and variation, raw independence, single/wheat/crossing openings, ten distinct finishes and positive bloom displacement. Component tests cover bake/rebake identity and saved-design stability; service tests cover full uint32 sharing round trips.
- No browser UI, physical-device performance or concurrency audit was performed. Owner visual review remains the acceptance gate.

## Reproduce
`node proofs/bloom/export.mjs OUTPUT_HTML OWNER_REFERENCE_PNG`

The self-contained proof embeds the existing textures and owner reference. Bake another crumb changes only the procedural seed; turning, raw comparison and finish controls preserve it.
