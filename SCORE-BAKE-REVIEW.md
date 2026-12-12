# Score & Bake: ideal-bake repair

Base: main at 34188a8. This change repairs the original WebGL workbench. It is not a rewrite or a merge of claude-review. Keep the existing deployment unchanged during review.

## Acceptance check
1. Open the offline review HTML in Chrome or Edge on a desktop. On the oval loaf, draw a sweeping expansion cut. Bake and watch it rise, open and brown. Look for pointed ends on the raw cut, an opening that follows the path and crumb rising inside it. Return to raw and bake again; the image should match.
2. Draw a differently placed expansion cut on a fresh loaf, with a short decorative cut beside it. Bake again. The wide opening should follow the new route, and the decorative detail should remain smaller. Try replaying with different drawing speeds.
3. Save the design file, reopen it through My Designs, then bake the restored editable cuts. Download the pattern SVG and open it to print. Use Share image or Download image for a social post. Offline review does not publish the loaf or connect to the store.
4. Test the same loop on an actual iPhone before considering launch.

## Technical checks
Run `node tests/ideal-bake.mjs` for field, stage, print and projection tests. The existing interaction test is updated for preset tools and editable re-open. The shader was compiled, linked and rendered with OpenGL ES 3 (Mesa/llvmpipe). Raw, early rise, fully baked, moved and decorative cuts, rotation, an unscored control, and pixel-identical replay were checked. This is a repeatable visual approximation of ideal baking, not a calibrated food-science solver. Real-device Safari and the live community/store were not verified.
