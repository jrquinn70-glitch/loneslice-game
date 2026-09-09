# LoneSlice Score & Bake console

The approved single-cut proof remains in `proofs/expansion-cut/`. The previous console, including the interrupted pre-proof edits, is preserved in `archive/console-v5-before-integration.html` and Git history.

## Implemented scope

- Live WebGL 2 displaced dough surface, textured raw/baked materials, pointed cut endpoints, depth-dependent opening and bloom. The two nearest distinct incisions can merge at intersections without drawn borders.
- 20 original geometric practice overlays inspired by traditional motifs, grouped into Essentials, Botanical, and Geometric. Guides are overlays, not pre-scored loaves.
- Separate template designer with freehand, lines, circles, rotation repeat, mirroring, score and stencil-opening layers, export/import, and printable pattern sheets.
- Two-pointer string endpoint manipulation and dwell-to-impress; mouse endpoint controls and a press button. String is a shallow surface impression, not an expansion cut.
- Ten flour stencils plus custom openings; placement, translation, rotation, size, flour amount, dust-through-mask and lift. Flour maps follow skin coordinates as cuts expand.
- Undo/redo, erasure by layer, zoom, rotation, viewing angle, raw/baked comparison, and image downloads.
- D1-backed saved designs, shared loaf records, and audience ratings; R2 stores rendered loaf images. Anonymous secure browser sessions own records. Ratings are unique per entry/browser identity and editable; self-rating is blocked. This is casual community voting, not verified-person or prize-contest integrity.
- Share links open the named loaf. Share pages use that loaf's existing image and metadata. Optional remix permission controls access to design geometry. Gallery latest, audience favorites, rolling seven-day view, owner view, and challenge filters.

## Review and publication

The downloadable console is an offline review build. It supports the creative workflow and design-file import/export. It explicitly keeps shared saving, gallery entries, and voting unavailable instead of inventing local vote totals. The backend is ready for hosting but requires deployment and public Site access for followers. No access changes or deployments are part of this build request.

Browser cookies identify a baker's saved designs and ownership on the shared service. Clearing cookies loses that identity; exported design files are a portable backup. No accounts, email collection, or external messages are introduced.

## Reference sources

- https://www.kingarthurbaking.com/blog/2017/10/20/bread-scoring-techniques — expansion versus decoration, re-scoring, and common patterns.
- https://www.kingarthurbaking.com/blog/2026/01/28/sourdough-designs — string layout impressions and decorative planning.
- https://www.kingarthurbaking.com/blog/2016/08/10/artisan-bread-stenciling — negative cutout masks, flour dusting, careful lifting, and scoring around stencils.

The model is art-directed. Speed is mapped to depth as a game control; it does not measure real blade depth or simulate fermentation, hydration, dough rheology, or an oven. The twenty overlays are original geometry based on common motifs, not copies of another publisher's artwork.

## Source layout

`public/` holds the console, rendering, pattern, mask, interaction, and community modules. `worker/` holds the shared service. `db/schema.ts` and generated `drizzle/` own schema changes. `scripts/build.mjs` embeds the static files into a Worker and produces an offline review HTML. Logical DB/BUCKET bindings are declared in `.openai/hosting.json`; Sites supplies their resources.

## Verification

`npm test` exercises the pattern and depth model, generated SQLite schema, shared API with D1-compatible prepared statements and R2 fixtures, and console component events in Node. It covers stencil placement/dust/lift, two-pointer string pressing, designer-to-practice, mode restoration, bake comparison, undo/redo, cancellation, and exportable draft structure. Component tests use a stub GPU; they are not browser or mobile-device tests.

The production GLSL was also compiled and rendered with native Mesa/EGL. Raw, baked, crossing scores, wheat decoration, and raw/baked stencil masks were inspected. The standalone review includes the same shaders and materials. Actual browser/device performance and the live shared service still need verification after publishing. No live deployment occurred during this build.
