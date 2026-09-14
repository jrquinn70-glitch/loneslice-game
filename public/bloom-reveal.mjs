// Bake-reveal compositor.
//
// A scored expansion cut opens, in the oven, into a curled flap of crust. This
// module paints that flap over the baked loaf as a deterministic 2D layer built
// from real bread photographs, instead of describing it to an image model.
//
// For every expansion cut it composites, in order:
//   1. a tapered lens / leaf mask from the drawn stroke - wide through the
//      middle, pointed at both ends. The boundary itself is perturbed with
//      small high-frequency jitter (not just a blurred stroke riding on a
//      smooth curve) so it breaks like torn crust - irregular flecks, not a
//      poured-liquid edge. Blur on the strokes that trace it is kept small;
//      the raggedness comes from the geometry, not from softening.
//   1b. the WHOLE opening - both sides and the interior between them, not
//      just a thin strip near an edge - widens at EVERY point along the cut
//      (`dome`, scaled by local half-width: a wide dramatic cut domes more
//      than a thin scratch), so a scored cut reads as risen dough proper,
//      proportional to how deep/wide it was drawn, not a flat photo dropped
//      onto the surface. Critically, this only pushes each edge further from
//      the drawn path along that point's own local perpendicular - the path
//      itself (its start, its end, its length) never moves, so a bigger
//      dome reads as WIDER, not LONGER/more stretched. A loaf has one shared
//      pool of oven-spring expansion funneled entirely through its scores;
//      an interior cut that never nears the loaf's true rim domes just as
//      much as one that does - but it's capped per-point against the loaf's
//      own silhouette, so a cut can widen right up to the true edge but
//      never draw past it into background. Separately, where the mask comes
//      near the loaf's own true silhouette (`opts.silhouette`, the real
//      projected rim of the WebGL mesh, not an approximation), the LIFTED
//      side gets an EXTRA push (`bulge`) PAST that rim into what would
//      otherwise be background - the one deliberate exception to the
//      silhouette cap above, since this is a flap overhanging the edge, not
//      the opening itself widening. The ANCHORED side never gets that extra
//      push, which is what makes the lifted side read as a flap overhanging
//      the edge rather than the whole loaf swelling uniformly. A short,
//      stronger shadow sits right where the flap re-meets the true rim (see
//      _rootShadow), so it reads as lifted there, not just bigger.
//   2. the opening filled with ONE real photo from the curated library in
//      public/assets/textures/ (texture-manifest.mjs, matched by filename
//      prefix - never a hardcoded file list): a crumb_* patch, the opened
//      interior a real torn score exposes - stretched across the WHOLE mask
//      in a SINGLE compositeMinimal call (composite-minimal.mjs), the same
//      polygon used to build the mask's own alpha clip - a clip and a direct
//      draw, nothing else. An earlier version split this into two separate
//      draws (an ear-flap_* patch near the lifted edge, crumb_* for the
//      rest, meeting at an interior seam line) - two different source photos
//      inevitably differ in exposure/tone, so that seam was always visible
//      as a hard boundary splitting the opening in two, not something a
//      blend mode could paper over; consolidated to one photo, one draw.
//      Small/shallow cuts restrict the crumb_* pick to tight-holes variants;
//      only a cut wide enough to count as "dramatic" (crumbDramaticThreshold)
//      is eligible for open-irregular. A gradient wash, a raised-center
//      ridge, and full-length highlight/shadow edge strokes used to layer on
//      top of this fill; real testing (a raw <img> of the same source file,
//      compared directly) proved that stack was what made real photo pixels
//      read as flat and fake, not any failure in loading, decoding, or the
//      compositing itself - so all three were removed outright, not tuned
//      further. What's left of highlight/shadow (BLOOM_DEFAULTS) only feeds
//      _crumbHoles, the fallback for when no real crumb photo is available
//      at all, so a missing asset degrades instead of leaving the interior
//      hollow.
//   3. a soft highlight just OUTSIDE the mask, hugging the lifted edge - the
//      surrounding crust immediately next to the score, pushed up slightly
//      by the same expansion. Everything else here stays inside the mask;
//      this is the one deliberate exception, because a bulge that never
//      touches the crust around it reads as a cut shape sitting on top of
//      the loaf, not as the loaf itself rising.
//   4. a small feather (0.5px) on the mask's own alpha edge, so it isn't
//      razor-hard - low enough to not reintroduce the softness step 2 above
//      removed.
//   5. per-bake jitter on hole placement, drawn a real photo's own crop
//      position, and sheen opacity, driven by a seed so one loaf reproduces
//      exactly while two different bakes never match pixel for pixel.
//
// Everything about the look is in `opts` (see BLOOM_DEFAULTS); nothing is
// hardcoded to one drawn score. `render()` needs only a 2D context and the
// stroke already projected to screen pixels, so it is reusable outside the game.
//
// A loaf with no expansion cut at all has nowhere for that oven-spring to
// vent through and ruptures uncontrolled instead - renderBlowout() covers
// the WHOLE silhouette with a real blowout_* photo (matched to loaf shape,
// same seeded-pick pattern) in place of the per-cut compositing above, since
// there's no cut mask to build one from.

import { compositeMinimal } from './composite-minimal.mjs';
import { pickTexture, getTextureImage } from './texture-select.mjs';

export const BLOOM_DEFAULTS = {
  // --- mask shape -----------------------------------------------------------
  widthScale: 1,             // multiplies the whole mask width
  widthFactor: 0.14,         // half-width as a fraction of stroke length
  // Asymmetric on purpose, not a symmetric lens: full width right at the
  // open/lift end (u=0), tapering monotonically to a true point at the
  // closed end (u=1) where the score line simply ends - see hw's `u`
  // below. Higher = the taper front-loads toward the open end faster
  // (blunter transition) rather than a slow linear falloff.
  lengthTaper: 0.95,
  // Anchored-side half-width as a fraction of the lifted side's - the
  // second asymmetry: NOT mirror-symmetric left-to-right either. A flap
  // that's undercut and lifted free bows out further than the shallow
  // side that stayed rooted to the loaf.
  crossAsymmetry: 0.6,
  depthBias: [0.62, 0.98],   // mask width factor at min / max per-point stroke depth
  grow: [0.16, 1],           // mask size at bake progress 0 / 1
  maxWidth: 52,              // px ceiling on half-width, before growth
  oval: false,               // design.shape === 'oval' - which crust_* variants are eligible
  // Peak half-width as a fraction of maxWidth*widthScale (the same absolute
  // reference every cut shares) at or above which a cut counts as
  // "dramatic" for crumb_* selection - below it, only tight-holes variants
  // are eligible; open-irregular is reserved for cuts that clear this.
  crumbDramaticThreshold: 0.5,
  // --- crust photo backdrop -----------------------------------------------
  // The multiply/lighten exposure gradient this section used to also define
  // was removed for good (not just disabled) - it was proven to wash out a
  // sharp real photo (compositeMinimal, plain <img> comparison), covering
  // the whole sprite regardless of which fill was underneath. photoFlatten
  // still applies to the crust-photo backdrop itself (see _photo()), which
  // stays as the crumb-photo fallback and isn't part of what got removed.
  photoFlatten: 0.3,         // 0 = raw crust-photo contrast, 1 = flat
  // crumbBleed leans on the real crumb photo (not a simulated tone) across
  // most of the interior now, not just a narrow accent near the open end -
  // reference photos show strong, deep real crumb presence inside a torn
  // opening, not a thin bleed. reach: how far past the open end it's visible.
  crumbBleed: 0.5,
  crumbBleedReach: 0.62,

  // --- oven-spring dome (whole-opening WIDTH growth) ------------------------
  // A loaf has one shared pool of oven-spring expansion, funneled entirely
  // through its scores - the ENTIRE opening should read as widened dough,
  // not just get shaded to suggest depth while staying flush. This ONLY
  // pushes the two edges (lifted and anchored) further apart at each point
  // along the cut, along that point's own local perpendicular (`nrm[i]`,
  // the same axis hw/hwAnchored already use) - it must never move a point
  // along the stroke's own tangent/length direction, which would stretch
  // the drawn path itself rather than widen it. Scaled by local half-width
  // so a wide dramatic cut domes more than a thin scratch, and an interior
  // cut that never reaches the loaf's true rim domes just as much as one
  // that does. Capped per-point against the loaf's own silhouette (see
  // rayToSilhouette in render()) so a cut can widen right up to the true
  // edge but never draw past it into background.
  // factor: 0.6 read as barely-there shading under measurement - real
  // oven-spring funnels almost the whole loaf's rise through its score(s),
  // so a well-executed cut's opening should end up reading as roughly
  // DOUBLE its just-scored width, not a subtle nudge. Raised to 3.5 (~6x) to
  // actually hit that; see verification-screenshots for the pixel-measured
  // before/after.
  dome: { enabled: true, factor: 3.5 },

  // --- silhouette-edge displacement ------------------------------------------
  // On top of the dome above: only where a cut comes near opts.silhouette
  // (the loaf's real projected rim - see render()) does the LIFTED edge get
  // an EXTRA push past that true rim, into what would otherwise be
  // background - a flap that reaches the edge overhangs it, one that
  // doesn't stays domed but still bounded by the loaf's own outline.
  // `edgeThreshold` is how close, as a multiple of the mask's local
  // half-width, before it starts pushing; `factor` is how far past the rim
  // it can reach, also relative to the mask's own local half-width.
  bulge: { enabled: true, edgeThreshold: 1.4, factor: 1.15,
           rootShadow: { color: '#492a17', opacity: 0.5, width: 1.1, blur: 3 } },  // CHESTNUT

  // --- torn boundary -------------------------------------------------------
  // Real torn crust breaks in small irregular flecks, not a smooth curve.
  // This perturbs the mask's own edge (and the strokes riding along it), not
  // just their opacity - that's what makes it read as torn rather than
  // melted. `amount` is capped per-point at half the local half-width so it
  // can't fold over on itself near a tapered tip.
  tear: { amount: 1.6, steps: 3 },

  // --- edge lighting (fallback-holes rim shading only) --------------------
  // The ridge (raised-center highlight) and the two full-length edge strokes
  // that used to trace the mask's outer boundary were removed for good -
  // same finding as the gradient: real blur-comparison testing showed they
  // were flattening a sharp real photo underneath, not adding to it. What's
  // left of highlight/shadow below is only consumed by _crumbHoles' per-hole
  // rim shading (the procedural fallback for when no real crumb photo is
  // available at all) - FLOUR_WHITE and CHESTNUT, sampled from real bake
  // reference photos, not picked by eye.
  edgeBias: 0.55,          // still used by the outside sheen below
  highlight: { color: '#e6e5e2', opacity: 0.4,  width: 0.52, blur: 2,   blend: 'screen' },   // FLOUR_WHITE
  shadow:    { color: '#492a17', opacity: 0.4,  width: 0.7,  blur: 2.2, blend: 'multiply' },  // CHESTNUT
  // The outside sheen is deliberately small and fixed-size (not scaled by the
  // mask's own width) - a few pixels of lift on the surrounding crust, not a
  // second highlight band. `offset` is how far outside the mask edge it sits.
  sheen:     { color: '#e6e5e2', opacity: 0.2, width: 5, blur: 5, offset: 2, blend: 'screen' },  // FLOUR_WHITE

  // --- crumb holes -----------------------------------------------------
  // Each hole is a real cropped patch of the crumb photo (see _crumbHoles).
  // `densityBias` spans the FULL length (0..1), not a truncated range - a
  // hard cutoff is what confined holes to one corner before. >1 still
  // weights toward the open end (real torn openings show denser structure
  // there) without excluding the rest of the opening entirely; 1 = uniform.
  // `stretch` elongates holes along the pull direction as they sit nearer
  // the mask's edge (0 at the centerline, full stretch right at the edge).
  // Radius is scaled by the mask's local half-width at each hole (see
  // _crumbHoles), so `radius` here is the size at the mask's WIDEST point;
  // `widthFloor` is how narrow the mask has to get, as a fraction of its own
  // peak width, before a candidate hole is dropped entirely rather than
  // drawn as a shrunken sliver - a thin scratch shouldn't show any interior
  // structure at all. `count` is higher than it looks like it should be
  // because most candidates near tapered ends get dropped by that floor.
  freckles: { count: 22, radius: [2.0, 5.5], sizeScale: 1, densityBias: 1.6, stretch: 1.7, widthFloor: 0.12 },
  // Thin, wavy, semi-translucent strands connecting nearby holes - real
  // crumb is a connected torn web, not a scatter of separate pockets, and
  // that connective structure is what actually reads as "organic," more
  // than any single hole's own shading. Curved (a random bow), never
  // straight; `width` is a fraction of the smaller of the two holes it
  // joins, `maxDist`/`neighbors` keep it local (holes across the opening
  // from each other don't get a strand).
  // A pixel diff proved the FIRST version of this was real but invisible at
  // normal size - opacity/width were too low, and separately `maxDist` was
  // tight enough that most holes found no neighbor at all, so only one
  // strand existed to see anywhere on a whole large cut. Both needed
  // raising; brightening one lone strand wouldn't have made a web appear.
  strand: { color: '#f0dbc0', opacity: [0.5, 0.75], width: 0.32, blur: 0.5, maxDist: 42, neighbors: 3 },

  // --- per-bake variation -----------------------------------------------
  jitter: { freckles: 0.6, strokeOpacity: 0.16, photo: 0.4 },

  feather: 0.5,              // px gaussian blur on the mask alpha edge - kept
                             // low; tested sharp at this value, unlike the
                             // wider blur/gradient stack removed above
  samples: 48,               // resample count along the stroke
  openEnd: 'auto',           // 'auto' | 'start' | 'end' - which end opened first
};

// --- small helpers --------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = t => t * t * (3 - 2 * t);
const bboxOf = points => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
};
const scratch = () => (typeof document !== 'undefined'
  ? document.createElement('canvas')
  : new OffscreenCanvas(8, 8));

// Even arc-length resample of a screen-space polyline, carrying per-point depth.
function resample(points, n) {
  const pts = points.filter((p, i) => i === 0 ||
    Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0.01);
  if (pts.length < 2) return null;
  const seg = [0];
  for (let i = 1; i < pts.length; i++)
    seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = seg[seg.length - 1];
  if (total < 4) return null;
  const out = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * total;
    while (j < pts.length - 1 && seg[j] < target) j++;
    const t = (target - seg[j - 1]) / Math.max(1e-4, seg[j] - seg[j - 1]);
    out.push({
      x: lerp(pts[j - 1].x, pts[j].x, t),
      y: lerp(pts[j - 1].y, pts[j].y, t),
      d: clamp01(lerp(pts[j - 1].d ?? 0.3, pts[j].d ?? 0.3, t)),
    });
  }
  return { pts: out, total };
}

// Unit left-normals per sample, relative to the direction the stroke runs in
// (pts[0] -> pts[n-1]). Deliberately NOT a function of curvature - see the
// "lifted side" note in render(): which side is undercut/lifted comes from
// the blade angle the stroke was drawn with, not from how the path bends.
function frames(pts) {
  const nrm = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b.x - a.x, ty = b.y - a.y, L = Math.hypot(tx, ty) || 1;
    nrm.push({ x: -ty / L, y: tx / L });
  }
  return nrm;
}

// Perturb a smooth offset line into a jagged, torn boundary: extra points
// inserted between each original sample, each nudged along the boundary's
// own outward normal (`nrmOut`) by a small high-frequency random amount.
// This is the boundary itself, not an opacity jitter drawn on top of a
// smooth curve - real torn crust breaks in small irregular flecks. Jitter is
// capped per-point at half the local half-width so it can't fold over on
// itself near a tapered tip. Each output point carries `t` (its fractional
// position along the original line, for fade weighting) and the outward
// normal it was nudged along (for the outside-sheen offset).
function jaggedLine(line, nrmOut, hw, amount, rnd, steps) {
  const out = [], N = line.length;
  for (let i = 0; i < N - 1; i++) {
    const a = line[i], b = line[i + 1], na = nrmOut[i], nb = nrmOut[i + 1];
    const cap = Math.min(amount, ((hw[i] + hw[i + 1]) / 2) * 0.5);
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      const nx = lerp(na.x, nb.x, u), ny = lerp(na.y, nb.y, u);
      const jitter = (rnd() - 0.5) * 2 * cap;
      out.push({
        x: lerp(a.x, b.x, u) + nx * jitter, y: lerp(a.y, b.y, u) + ny * jitter,
        t: (i + u) / (N - 1), nx, ny,
      });
    }
  }
  const last = line[N - 1], lastN = nrmOut[N - 1];
  out.push({ x: last.x, y: last.y, t: 1, nx: lastN.x, ny: lastN.y });
  return out;
}

// Rounded, blunt terminus at the mask's open/lift end - a real ear's open
// end doesn't taper to a point, it curls back wide and round. Sweeps a
// half-circle centered on the stroke's own endpoint, from the lifted side
// (radius r0, at the left-normal angle) through the outward tangent at that
// tip, to the anchored side (radius r1, possibly smaller - crossAsymmetry).
// `sweepSign` picks the rotation direction that actually passes through the
// tip's OUTWARD direction (away from the rest of the stroke) rather than
// back into it: +1 when the open end is the stroke's start (index 0), -1
// when it's the stroke's end - see render() for why those differ.
// silhouette/extraAtR0 cap the SWEEP itself against the loaf's true edge -
// the straight lifted/anchored edges each check their own single direction
// (`nrm`/`-nrm`) against the silhouette, but this sweeps through a whole arc
// of OTHER directions between them (including straight past the tip, along
// the stroke's own tangent) that neither of those single checks covers. r0
// and r1 arriving pre-capped at the two ends of the sweep does not bound the
// interpolated radius in between - a real bug this fixes, not a defensive
// leftover: without it, a wide dome could sweep the cap's midpoint past the
// rim in a direction nothing had checked. `extraAtR0` mirrors the same
// rim-overhang allowance the straight lifted edge gets (`bulge.amt`, r0's
// own end only, tapering to 0 at r1) so the cap doesn't just clamp flush
// with the rim while the adjoining straight edge overhangs past it right
// next to it - a visible discontinuity, not a fix.
function roundCap(center, r0, r1, nrmAtTip, sweepSign, silhouette, extraAtR0 = 0, steps = 10) {
  const startAngle = Math.atan2(nrmAtTip.y, nrmAtTip.x);
  const out = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const angle = startAngle + sweepSign * Math.PI * t;
    let r = lerp(r0, r1, t);
    if (silhouette) {
      const dir = { x: Math.cos(angle), y: Math.sin(angle) };
      const room = rayToSilhouette(center, dir, silhouette) + lerp(extraAtR0, 0, t);
      r = Math.min(r, Math.max(0, room));
    }
    out.push({ x: center.x + Math.cos(angle) * r, y: center.y + Math.sin(angle) * r });
  }
  return out;
}

// An organic torn-blob outline for a crumb hole - a smooth low-frequency
// 3-lobed bulge (so it reads as a rounded pocket, not a thin blade-like
// sliver) plus independent high-frequency jitter per point on top (so its
// own boundary is torn, matching the mask's own jagged edge). Returns both
// the closed Path2D (for clipping) and the raw boundary points (for the
// per-side shadow/highlight strokes in _crumbHoles).
function tornBlob(cx, cy, r, stretch, angle, rnd, points = 16) {
  const bulgePhase = rnd() * Math.PI * 2, bulgeAmt = 0.22 + rnd() * 0.15;
  const radii = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const bulge = 1 + bulgeAmt * Math.sin(a * 3 + bulgePhase);
    const tooth = 1 + (rnd() - 0.5) * 0.4;
    radii.push(r * bulge * tooth);
  }
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const boundary = [];
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2, rr = radii[i % points];
    const lx = Math.cos(a) * rr * stretch, ly = Math.sin(a) * rr;
    boundary.push({ x: cx + lx * cosA - ly * sinA, y: cy + lx * sinA + ly * cosA });
  }
  const path = new Path2D();
  boundary.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  return { path, boundary };
}

// Nearest point on the loaf's own silhouette polygon (screen px) to `p`,
// plus the outward unit direction there and how far INSIDE the loaf `p`
// still is along that direction (positive = inside; shrinks toward/past 0
// as `p` nears or crosses the true rim). Outward is defined relative to
// `centroid` (the silhouette's own average point) rather than the
// polygon's winding, so it's correct regardless of view rotation.
function nearestOnSilhouette(p, silhouette, centroid) {
  let best = null;
  const n = silhouette.length;
  for (let i = 0; i < n; i++) {
    const a = silhouette[i], b = silhouette[(i + 1) % n];
    const abx = b.x - a.x, aby = b.y - a.y, len2 = abx * abx + aby * aby || 1e-6;
    const t = clamp01(((p.x - a.x) * abx + (p.y - a.y) * aby) / len2);
    const qx = a.x + abx * t, qy = a.y + aby * t;
    const dd = (p.x - qx) * (p.x - qx) + (p.y - qy) * (p.y - qy);
    if (!best || dd < best.dd) best = { dd, qx, qy };
  }
  let ox = best.qx - centroid.x, oy = best.qy - centroid.y;
  const ol = Math.hypot(ox, oy) || 1;
  ox /= ol; oy /= ol;
  const insideDist = -((p.x - best.qx) * ox + (p.y - best.qy) * oy);
  return { qx: best.qx, qy: best.qy, ox, oy, insideDist };
}

// Distance from `origin` to the loaf's own silhouette polygon, travelling
// along unit direction `dir` - how far a point INSIDE the loaf can move that
// way before it would cross the true rim. Used to cap the dome's width
// growth (see render()) so an opening can widen right up to the loaf's own
// edge but never draw past it into background. Infinity if the ray never
// meets the polygon (shouldn't happen for an origin inside a closed
// silhouette and `dir` pointing generally outward, but degrades safely).
function rayToSilhouette(origin, dir, silhouette) {
  let best = Infinity;
  const n = silhouette.length;
  for (let i = 0; i < n; i++) {
    const a = silhouette[i], b = silhouette[(i + 1) % n];
    const ex = b.x - a.x, ey = b.y - a.y;
    const denom = ex * dir.y - ey * dir.x;
    if (Math.abs(denom) < 1e-9) continue;
    const t = (ex * (a.y - origin.y) - ey * (a.x - origin.x)) / denom;
    const s = (dir.x * (a.y - origin.y) - dir.y * (a.x - origin.x)) / denom;
    if (t >= 0 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best;
}

export class BloomReveal {
  // assets: { crust, crumb } URLs. Falls back to the game's baked-crust and
  // open-crumb textures, and accepts the app's { baked } key for the crust.
  constructor(assets = {}) {
    this.sources = {
      crust: assets.crust || assets.baked || '/assets/crust-baked-texture.webp',
      crumb: assets.crumb || '/assets/crumb-open-texture.webp',
      // Real open-crumb interior photo composited across the FULL mask
      // (see compositeRealCrumb) - distinct from `crumb` above, which the
      // old procedural fallback still crops small patches from.
      crumbPhoto: assets.crumbPhoto || '/assets/crumb-interior-real.png',
    };
    this.images = { crust: null, crumb: null, crumbPhoto: null };
    this.ready = false;
    this._a = scratch();
    this._b = scratch();
    // Which pixels of a photo a given cut samples is fixed per (seed, photo) the
    // first time it's needed, then reused. If it were re-picked from the current
    // on-screen size each frame (as it was originally), the photo's own grain
    // would visibly crawl/rescale every time the loaf turns - the mask would
    // look attached to the loaf, but the texture inside it would not.
    this._cropCache = new Map();
    // WHICH crumb_* file a fully-baked cut uses, locked in per seed the first
    // time it's rendered at progress>=1 - see render()'s pickedCrumb section
    // for why this exists (the "dramatic" classification is computed from
    // hw in current SCREEN pixels, which legitimately changes with zoom/pan/
    // rotation even though the design itself hasn't, so it could cross the
    // dramatic threshold and flip which candidate pool - and therefore which
    // file - the same rnd() draw resolves to). A baked result must render
    // identically forever after; this is what actually guarantees that,
    // rather than relying on hw happening to stay on the same side of the
    // threshold across every future viewport.
    this._crumbPickCache = new Map();
  }

  // A fixed-size, fixed-position window into `img`, independent of how big the
  // mask is on screen right now - only the destination draw scales with that.
  // Cached per (seed, salt) so it never shifts between frames.
  _cropFor(seed, salt, img) {
    const key = (((seed ?? 1) >>> 0) ^ salt) >>> 0;
    let c = this._cropCache.get(key);
    if (c) return c;
    const rnd = mulberry32(key);
    const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.min(iw, ih) * 0.42;
    c = { sx: (iw - s) * (0.1 + 0.8 * rnd()), sy: (ih - s) * (0.1 + 0.8 * rnd()),
          sw: s, sh: s, rot: (rnd() - 0.5) * 0.5 };
    if (this._cropCache.size > 64) this._cropCache.clear();
    this._cropCache.set(key, c);
    return c;
  }

  async load() {
    await Promise.all(Object.entries(this.sources).map(async ([key, src]) => {
      if (!src) return;
      const img = new Image();
      try { img.crossOrigin = 'anonymous'; } catch {}
      img.src = src;
      try { await img.decode(); } catch { return; }
      if (img.naturalWidth) this.images[key] = img;
    }));
    this.ready = !!this.images.crust;   // crumb is optional
    return this.ready;
  }

  hasCrumbPhoto() { return !!this.images.crumb; }

  // ctx        destination 2D context, already scaled to CSS pixels
  // screenPath [{ x, y, d }] stroke points projected to CSS pixels
  // opts       partial BLOOM_DEFAULTS plus { progress: 0..1, seed: uint32 }
  // returns true if it drew, false if it had nothing to draw.
  render(ctx, screenPath, opts = {}) {
    if (!this.ready) return false;
    const o = {
      ...BLOOM_DEFAULTS, ...opts,
      highlight: { ...BLOOM_DEFAULTS.highlight, ...(opts.highlight || {}) },
      shadow: { ...BLOOM_DEFAULTS.shadow, ...(opts.shadow || {}) },
      sheen: { ...BLOOM_DEFAULTS.sheen, ...(opts.sheen || {}) },
      freckles: { ...BLOOM_DEFAULTS.freckles, ...(opts.freckles || {}) },
      strand: { ...BLOOM_DEFAULTS.strand, ...(opts.strand || {}) },
      dome: { ...BLOOM_DEFAULTS.dome, ...(opts.dome || {}) },
      bulge: { ...BLOOM_DEFAULTS.bulge, ...(opts.bulge || {}),
               rootShadow: { ...BLOOM_DEFAULTS.bulge.rootShadow, ...(opts.bulge?.rootShadow || {}) } },
      jitter: { ...BLOOM_DEFAULTS.jitter, ...(opts.jitter || {}) },
    };
    const progress = clamp01(o.progress ?? 1);
    if (progress <= 0) return false;
    const rnd = mulberry32((o.seed ?? 1) >>> 0);

    // Curated real-photo library picks for this cut, from texture-manifest.mjs
    // by filename prefix - never a hardcoded file list, so adding a new photo
    // and regenerating the manifest is the only step needed for it to start
    // appearing. Seeded off this cut's own `rnd`, so it's reproducible like
    // everything else here. Each returns null (and getTextureImage() then
    // stays null until it loads) rather than throwing if the library has no
    // match or the image hasn't finished loading yet this frame.
    const pickedCrust = getTextureImage(pickTexture('crust_', rnd, { oval: o.oval })) || this.images.crust;
    // crumb pick itself happens below, once hw[] tells us how wide this cut
    // actually gets - see there for why.

    const rs = resample(screenPath, o.samples);
    if (!rs) return false;
    const { pts, total } = rs;
    const n = pts.length;
    const nrm = frames(pts);

    // Which end "opened first" -> dark gradient stop + freckles cluster there.
    const openStart = o.openEnd === 'start' ? true
      : o.openEnd === 'end' ? false
      : (pts[0].d !== pts[n - 1].d ? pts[0].d > pts[n - 1].d : pts[0].y < pts[n - 1].y);
    const darkPt = openStart ? pts[0] : pts[n - 1];
    const palePt = openStart ? pts[n - 1] : pts[0];

    // Half-width profile: asymmetric taper * per-point depth * bake growth.
    // u=0 at the open/lift end (full width, blunt), u=1 at the closed end
    // (tapers to a true point) - NOT the old symmetric hump that peaked in
    // the middle and came to a point at both ends. `openStart` (just above)
    // already says which physical end (t=0 or t=1) is the open one.
    const baseW = Math.min(total * o.widthFactor, o.maxWidth) * o.widthScale
      * lerp(o.grow[0], o.grow[1], ease(progress));
    const hw = pts.map((p, i) => {
      const t = i / (n - 1);
      const u = openStart ? t : 1 - t;
      const taper = Math.pow(Math.max(0, 1 - u), o.lengthTaper);
      return baseW * Math.max(0.02, taper) * lerp(o.depthBias[0], o.depthBias[1], p.d);
    });

    // Small/shallow cuts read as fine, tight crumb; only a cut that actually
    // gets wide (relative to the same absolute maxWidth reference every cut
    // shares - see _crumbHoles for why per-cut-relative was the wrong call
    // before) is dramatic enough to justify the more open, torn look.
    // open-irregular is reserved for that dramatic case; tight-holes files
    // (both plain and oven-kissed) are the only candidates otherwise.
    // `hw` here is in current SCREEN pixels - it legitimately changes with
    // zoom/pan/rotation even for the exact same design, so `dramatic` can
    // flip between renders of an already-baked cut with nothing about the
    // cut itself having changed. pickTexture always consumes exactly one
    // rnd() draw regardless of which candidate pool it's filtering, so the
    // draw itself stays reproducible - but the SAME draw resolves to a
    // DIFFERENT FILE if `dramatic` flipped the pool size out from under it.
    // Always call pickTexture (so the rnd() sequence every later draw in
    // this render - the crop position included - depends on stays fixed
    // regardless of which branch runs), but once a seed has been rendered
    // fully baked, lock in whatever file that first resolved to and reuse
    // it forever after, so a baked result can never re-pick a different
    // photo just because the viewport changed.
    const widthRef = (o.maxWidth * o.widthScale) || 1;
    const dramatic = (Math.max(...hw) / widthRef) >= o.crumbDramaticThreshold;
    const crumbFile = pickTexture('crumb_', rnd, dramatic ? {} : { contains: 'tight-holes' });
    const crumbCacheKey = (o.seed ?? 1) >>> 0;
    let finalCrumbFile = crumbFile;
    if (progress >= 1) {
      if (this._crumbPickCache.has(crumbCacheKey)) finalCrumbFile = this._crumbPickCache.get(crumbCacheKey);
      else if (crumbFile) {
        if (this._crumbPickCache.size > 256) this._crumbPickCache.clear();
        this._crumbPickCache.set(crumbCacheKey, crumbFile);
      }
    }
    const pickedCrumb = getTextureImage(finalCrumbFile) || this.images.crumbPhoto;

    // Outward displacement: `domeAmt` widens the cross-section at EACH point
    // - pushing the two edges further apart along `nrm[i]` (the stroke's own
    // local perpendicular/width axis), same as `hw`/`hwAnchored` themselves -
    // scaled by local half-width so a wide dramatic cut domes more than a
    // thin scratch, and an interior cut domes just as much as one that
    // reaches the true rim. This must NEVER move a point along the stroke's
    // own tangent/length direction: `pts[i]` (the drawn path itself) is
    // untouched by dome - only how far the edges sit from that fixed path,
    // at that same i, changes. A first version pushed along the direction
    // from the loaf's centroid instead, which is only parallel to `nrm[i]`
    // by coincidence at any given point - everywhere else it had a
    // tangential component that stretched the whole shape lengthwise
    // instead of widening it, which read as a bigger slit, not a bloom.
    // Capped per-point (see rayToSilhouette) so a cut can widen right up to
    // the loaf's own true edge but never draw past it into background.
    // `amt` (the pre-existing rim-edge push) is separate and unaffected:
    // still the loaf-outward direction, still lifted-only, still only where
    // a cut actually gets close to the true rim (that one deliberately
    // reads as the flap overhanging the edge, not the cut widening).
    const silhouette = (o.bulge.enabled || o.dome.enabled) ? o.silhouette : null;
    const centroid = silhouette ? silhouette.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }),
      { x: 0, y: 0 }) : null;
    if (centroid) { centroid.x /= silhouette.length; centroid.y /= silhouette.length; }
    const hwAnchored = hw.map(w => w * o.crossAsymmetry);
    const bulge = pts.map((p, i) => {
      const domeAmt = o.dome.enabled ? hw[i] * o.dome.factor * ease(progress) : 0;
      const nrmOut = { x: -nrm[i].x, y: -nrm[i].y };
      const liftedRoom = silhouette ? Math.max(0, rayToSilhouette(p, nrm[i], silhouette) - hw[i]) : Infinity;
      const anchoredRoom = silhouette ? Math.max(0, rayToSilhouette(p, nrmOut, silhouette) - hwAnchored[i]) : Infinity;
      const domeLifted = Math.min(domeAmt, liftedRoom);
      const domeAnchored = Math.min(domeAmt, anchoredRoom);
      if (!silhouette) return { amt: 0, domeLifted, domeAnchored, ox: 0, oy: 0, qx: p.x, qy: p.y };
      const near = nearestOnSilhouette(p, silhouette, centroid);
      const reach = hw[i] * o.bulge.edgeThreshold;
      const t = clamp01((reach - near.insideDist) / Math.max(1e-3, reach));
      return {
        amt: t * hw[i] * o.bulge.factor * ease(progress),
        domeLifted, domeAnchored,
        ox: near.ox, oy: near.oy, qx: near.qx, qy: near.qy,
      };
    });

    // Anchored side is narrower than lifted by crossAsymmetry - the second
    // asymmetry (not mirror-symmetric left-to-right): the shallow side that
    // stayed rooted to the loaf doesn't bow out as far as the undercut side
    // that lifted free. Both sides are still built from `pts[i]` directly -
    // dome only changes the half-width each uses, never the path itself.
    const left = pts.map((p, i) => ({
      x: p.x + nrm[i].x * (hw[i] + bulge[i].domeLifted) + bulge[i].ox * bulge[i].amt,
      y: p.y + nrm[i].y * (hw[i] + bulge[i].domeLifted) + bulge[i].oy * bulge[i].amt,
    }));
    const right = pts.map((p, i) => ({
      x: p.x - nrm[i].x * (hwAnchored[i] + bulge[i].domeAnchored),
      y: p.y - nrm[i].y * (hwAnchored[i] + bulge[i].domeAnchored),
    }));
    const nrmOutRight = nrm.map(v => ({ x: -v.x, y: -v.y }));
    // Always the same side relative to stroke direction - not curvature. A
    // real ear lifts because the blade undercuts one side at a shallow
    // angle; that happens identically on a straight pass and a curved one.
    // Jagged, not smooth: this is the boundary real torn crust actually has.
    // Effective (possibly dome-widened) half-widths, used below both for the
    // jagged-boundary jitter cap and the round cap's radii, so the torn edge
    // and the cap scale with the actual widened opening, not its pre-dome size.
    const liftedHw = hw.map((w, i) => w + bulge[i].domeLifted);
    const anchoredHw = hwAnchored.map((w, i) => w + bulge[i].domeAnchored);
    const lifted = jaggedLine(left, nrm, liftedHw, o.tear.amount, rnd, o.tear.steps);
    const anchored = jaggedLine(right, nrmOutRight, anchoredHw, o.tear.amount, rnd, o.tear.steps);

    // Rounded, blunt cap at the open/lift end only - the closed end already
    // comes to a true point on its own (hw -> 0 there, left/right converge).
    // Centered on the stroke's own (unmoved) endpoint - dome only changes the
    // two radii here, same as it only changes hw/hwAnchored above, never the
    // path itself.
    // sweepSign: which way round the half-circle actually points OUTWARD
    // (past the tip, away from the rest of the stroke) rather than back
    // into it - opposite depending on whether the open end is the stroke's
    // start or its end (see roundCap).
    const openIdx = openStart ? 0 : n - 1;
    const sweepSign = openStart ? 1 : -1;
    const capPoints = roundCap(pts[openIdx], liftedHw[openIdx], anchoredHw[openIdx], nrm[openIdx], sweepSign,
      silhouette, bulge[openIdx].amt);

    const mask = new Path2D();
    const maskBoundary = openStart
      ? [...capPoints.slice().reverse(), ...lifted, ...anchored.slice().reverse()]
      : [...lifted, ...capPoints, ...anchored.slice().reverse()];
    maskBoundary.forEach((p, i) => (i ? mask.lineTo(p.x, p.y) : mask.moveTo(p.x, p.y)));
    mask.closePath();

    // TEMP checkpoint: shape-only preview, no fill/photo/sprite - stroke the
    // real mask boundary directly in screen space so the new asymmetric
    // geometry (blunt rounded lift end, pointed close end, narrower anchored
    // side) can be confirmed before any texture goes back in. Remove this
    // block once the shape itself is approved.
    if (opts.previewOutlineOnly) {
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeStyle = opts.previewColor || '#e0442e';
      ctx.stroke(mask);
      // Mark the open/lift end so it's unambiguous which end is which.
      ctx.fillStyle = opts.previewColor || '#e0442e';
      ctx.beginPath();
      ctx.arc(pts[openIdx].x, pts[openIdx].y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    // Sprite bounds = the jagged boundary + room for blurred strokes, the
    // outside sheen, and the mask feather.
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const p of lifted) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
    for (const p of anchored) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
    // The cap's midpoint sticks out along the tangent, past either lifted's
    // or anchored's own extent at that end - not covered by the two loops
    // above on its own.
    for (const p of capPoints) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
    const pad = Math.ceil(o.sheen.blur + o.feather
      + o.tear.amount + o.sheen.offset + o.sheen.width + 6);
    bx0 = Math.floor(bx0 - pad); by0 = Math.floor(by0 - pad);
    const w = Math.ceil(bx1 + pad - bx0), h = Math.ceil(by1 + pad - by0);
    if (w < 2 || h < 2 || w > 4096 || h > 4096) return false;

    const s = this._a;
    if (s.width < w) s.width = w;
    if (s.height < h) s.height = h;
    const g = s.getContext('2d', { willReadFrequently: true });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s.width, s.height);
    g.save();
    g.translate(-bx0, -by0);              // draw everything in screen coords

    const angle = Math.atan2(pts[n - 1].y - pts[0].y, pts[n - 1].x - pts[0].x);
    const flatten = clamp01(o.photoFlatten + (rnd() - 0.5) * o.jitter.photo * 0.5);

    // Crust-photo backdrop stays first: it's the fallback appearance if the
    // crumb photo isn't loaded yet this frame or unavailable, and gives the
    // mask something real underneath before the fill draws.
    this._photo(g, pickedCrust, bx0, by0, w, h, angle, flatten, o.seed, 0xa1a1);

    // Interior fill: ONE real crumb_* photo, stretched across the WHOLE
    // mask in a single compositeMinimal call - the opened interior a real
    // torn score exposes. An earlier version split this into two separate
    // draws (an ear-flap_* patch near the lifted edge, crumb_* for the
    // rest) that met at an interior seam line - two different source photos
    // inevitably differ in exposure/tone, so that seam always read as a
    // hard boundary splitting the opening into two visibly different
    // panels, not something any blend mode could fix; the two-photo split
    // was the actual bug, not a texture/blend problem, so it's gone rather
    // than patched. compositeMinimal clips to the polygon and draws the
    // photo directly - no gradient, blend mode, blur, or sharpening on top
    // of it; that stack was proven (real <img> comparison) to flatten a
    // sharp real photo into exactly the "looks fake" softness this whole
    // approach was meant to fix, so it was removed for good rather than
    // re-added here. getImageData ignores the canvas transform, so this
    // runs against an identity transform with coordinates shifted into the
    // sprite's own local space, then restores the translate the rest of
    // this method relies on. `rnd` threads through so the crop position is
    // seeded (reproducible per bake) rather than re-randomized every frame.
    if (pickedCrumb) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      const toLocal = p => ({ x: p.x - bx0, y: p.y - by0 });
      const localMask = maskBoundary.map(toLocal);
      compositeMinimal(g, pickedCrumb, localMask, rnd);
      g.restore();
    } else {
      // No real crumb photo available at all (library pick AND the old
      // fixed default both missing) - fall back to the old procedural holes
      // rather than leave the interior hollow. Runs under the normal
      // translate-active transform (set at the top of render(), untouched
      // by this branch), unlike the real-photo composite above.
      this._crumbHoles(g, pts, hw, nrm, angle, openStart, o, rnd);
    }

    // Mask feather: a small blur on the alpha clip only, so the shape has no
    // razor-hard edge - kept low (0.5px default) since anything higher was
    // part of the blur stack that flattened the real photo underneath.
    g.globalCompositeOperation = 'destination-in';
    g.filter = `blur(${o.feather}px)`;
    g.fillStyle = '#fff';
    g.fill(mask);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-over';
    g.restore();

    ctx.drawImage(s, 0, 0, w, h, bx0, by0, w, h);

    // 4b. the outside sheen has to land on the real loaf, past the mask's own
    // edge - drawn straight onto ctx, after the mask feather above, since
    // anything drawn inside the sprite `s` would be clipped to the mask by
    // that destination-in step and never reach the surrounding crust at all.
    this._sheen(ctx, lifted, o.sheen, o.edgeBias, openStart, o.jitter, rnd);

    // 1b (finish). where the flap actually pushes past the rim, a short,
    // stronger shadow right at the true edge - so that stretch reads as
    // freshly lifted off the surface there, not just "the loaf got bigger."
    if (silhouette) this._rootShadow(ctx, hw, bulge, o.bulge.rootShadow);
    return true;
  }

  // Shared by renderCrust() and renderBlowout() - both are "a real photo,
  // matched to loaf shape, seed-picked, covering the WHOLE silhouette"; only
  // the filename prefix and z-order differ. Cover-fit (source photos are
  // square; scale up to fill the silhouette's, possibly oval, bbox rather
  // than letterbox), clipped to the true silhouette polygon. No brightness-
  // matching here unlike compositeRealCrumb's patch-blending - a whole-loaf
  // replacement photo has nothing existing behind it to blend into, it just
  // needs to fill the true silhouette exactly.
  _wholeLoafPhoto(ctx, silhouette, prefix, opts = {}) {
    if (!silhouette || silhouette.length < 3) return false;
    const progress = clamp01(opts.progress ?? 1);
    if (progress <= 0) return false;
    const rnd = mulberry32((opts.seed ?? 1) >>> 0);
    const file = pickTexture(prefix, rnd, { oval: !!opts.oval });
    const img = getTextureImage(file);
    if (!img) return false;

    const box = bboxOf(silhouette);
    const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
    if (bw < 2 || bh < 2) return false;

    ctx.save();
    const clip = new Path2D();
    silhouette.forEach((p, i) => (i ? clip.lineTo(p.x, p.y) : clip.moveTo(p.x, p.y)));
    clip.closePath();
    ctx.clip(clip);
    ctx.globalAlpha = opts.alpha ?? ease(progress);
    const scale = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    const cx = box.x0 + bw / 2, cy = box.y0 + bh / 2;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    return { file, img };
  }

  // The real, visible background of the WHOLE loaf - a crust_* photo
  // (matched to shape, seed-picked) covering the entire silhouette, drawn
  // on its own layer BEHIND the per-cut bloom compositing (cuts, crumb,
  // highlight/shadow all draw on top of this, same as they previously drew
  // on top of the WebGL procedural bake-finish shader).
  // Full alpha, not faded by progress - it's the base skin, not an accent.
  renderCrust(ctx, silhouette, opts = {}) {
    return !!this._wholeLoafPhoto(ctx, silhouette, 'crust_', { ...opts, alpha: 1 });
  }

  // A loaf with no expansion cut has nowhere for its oven-spring to go and
  // ruptures uncontrolled instead - an honest bake result, not a blocked
  // action or a forced prompt. Draws a real blowout_* photo covering the
  // WHOLE silhouette, in place of the normal per-cut bloom - there's no cut
  // mask to composite into, so this doesn't reuse compositeRealCrumb's
  // patch-blending.
  renderBlowout(ctx, silhouette, opts = {}) {
    return !!this._wholeLoafPhoto(ctx, silhouette, 'blowout_', opts);
  }

  // Draw a fixed (seed-cached) window of a photo across the sprite, rotated to
  // the stroke's current on-screen angle and scaled to the current mask size -
  // but never re-sampled from a different part of the photo as that size
  // changes, so the loaf can turn without the grain inside it swimming.
  _photo(g, img, bx, by, w, h, angle, flatten, seed, salt) {
    if (!img) return;
    const crop = this._cropFor(seed, salt, img);
    const span = Math.hypot(w, h) * 1.15;
    g.save();
    g.translate(bx + w / 2, by + h / 2);
    g.rotate(angle + crop.rot);
    g.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, -span / 2, -span / 2, span, span);
    if (flatten > 0) {
      g.globalAlpha = flatten;
      g.fillStyle = '#b6a689';
      g.fillRect(-span / 2, -span / 2, span, span);
      g.globalAlpha = 1;
    }
    g.restore();
  }

  // Build the crumb layer on a side canvas, fade it out past `reach`, then
  // lighten the result in - exposed crumb reads pale, never darker. This is
  // real crumb-photo pixels the whole way, not a simulated tone; only the
  // fade (how far across the interior it's visible) is procedural.
  _crumbBleed(g, bx, by, w, h, darkPt, palePt, angle, amount, reach, seed) {
    const t = this._b;
    if (t.width < w) t.width = w;
    if (t.height < h) t.height = h;
    const tg = t.getContext('2d');
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.clearRect(0, 0, t.width, t.height);
    tg.save();
    tg.translate(-bx, -by);
    this._photo(tg, this.images.crumb, bx, by, w, h, angle + 0.7, 0.1, seed, 0xc2c2);
    tg.globalCompositeOperation = 'destination-in';
    const fade = tg.createLinearGradient(darkPt.x, darkPt.y, palePt.x, palePt.y);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(clamp01(reach), 'rgba(0,0,0,0)');
    tg.fillStyle = fade;
    tg.fillRect(bx, by, w, h);
    tg.restore();
    g.save();
    g.globalCompositeOperation = 'lighten';
    g.globalAlpha = amount;
    g.drawImage(t, 0, 0, w, h, bx, by, w, h);
    g.restore();
  }

  // A faint highlight band just OUTSIDE the mask, hugging the lifted edge -
  // the crust right next to the score, pushed up slightly by the same
  // expansion. Fixed-width (not scaled by the mask), offset a few px past
  // the (already jagged) `line`, and drawn straight onto the real
  // destination context so it lands on the actual loaf pixels rather than
  // inside the clipped sprite.
  _sheen(ctx, line, style, edgeBias, openStart, jitter, rnd) {
    const n = line.length;
    ctx.save();
    ctx.globalCompositeOperation = style.blend || 'screen';
    ctx.filter = `blur(${style.blur}px)`;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    const base = style.opacity * (1 + jitter.strokeOpacity * (rnd() - 0.5) * 2);
    for (let i = 1; i < n; i++) {
      const t = (line[i - 1].t + line[i].t) / 2;
      const openDist = openStart ? t : 1 - t;
      const tips = Math.pow(Math.sin(Math.PI * t), 0.55);
      const w = clamp01(tips * lerp(1, 1 - openDist, edgeBias));
      ctx.globalAlpha = clamp01(base * w);
      ctx.beginPath();
      ctx.moveTo(line[i - 1].x + line[i - 1].nx * style.offset, line[i - 1].y + line[i - 1].ny * style.offset);
      ctx.lineTo(line[i].x + line[i].nx * style.offset, line[i].y + line[i].ny * style.offset);
      ctx.stroke();
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // A short, stronger shadow right where a protruding flap re-meets the
  // loaf's true rim (bulge[i].qx/qy - the nearest silhouette point at each
  // sample), drawn on the real destination like _sheen so it lands on the
  // actual surrounding crust regardless of exactly where the mask boundary
  // falls. Opacity ramps with how much that point is actually protruding -
  // segments with no bulge draw nothing.
  _rootShadow(ctx, hw, bulge, style) {
    const n = hw.length;
    ctx.save();
    ctx.globalCompositeOperation = style.blend || 'multiply';
    ctx.filter = `blur(${style.blur}px)`;
    ctx.lineCap = 'round';
    ctx.strokeStyle = style.color;
    for (let i = 1; i < n; i++) {
      const localHw = (hw[i - 1] + hw[i]) / 2 || 1;
      const t = clamp01((bulge[i - 1].amt + bulge[i].amt) / (2 * localHw * 0.5));
      if (t <= 0.02) continue;
      ctx.globalAlpha = clamp01(style.opacity * t);
      ctx.lineWidth = Math.max(1, localHw * style.width);
      ctx.beginPath();
      ctx.moveTo(bulge[i - 1].qx, bulge[i - 1].qy);
      ctx.lineTo(bulge[i].qx, bulge[i].qy);
      ctx.stroke();
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Each hole is a real cropped patch of the crumb photo, clipped to an
  // organic torn blob - not a simulated color. A flat pocket+rim color blend
  // measurably shifted toward blue/gray under test (see the swatch
  // diagnostic); the same real crumb photo, composited as pixels, does not -
  // proven against an actual bake, not just reasoned about. Each patch is
  // built once and cached (see _holePatch), then leveled to the brightness
  // already on the sprite around it so it reads as part of the same loaf,
  // not pasted on top. Depth then comes from a real mechanism, not whatever
  // happened to be in the crop: a thin shadow stroke on one side of the
  // pocket's own boundary and a thin lit stroke on the other, using the
  // SAME local normal (`nrm[idx]`) the main mask uses for its own lifted/
  // anchored sides - every hole is lit from the same direction as the mask.
  // Size is scaled by the mask's own local half-width, so a wide dramatic
  // bloom shows larger, denser interior structure than a thin scratch,
  // which shows none - crumb scale reads as physically tied to how far the
  // loaf actually tore open at that point, not a fixed texture on top.
  _crumbHoles(g, pts, hw, nrm, angle, openStart, o, rnd) {
    if (!this.images.crumb) return;   // real photo required; no procedural stand-in
    const f = o.freckles, n = pts.length;
    // An ABSOLUTE reference, not each cut's own peak - normalizing to a
    // cut's own max would put a tiny scratch and a huge bloom both at
    // widthFrac=1 at their respective midpoints, sizing their holes
    // identically and defeating the point. o.maxWidth (x widthScale) is the
    // same ceiling every cut is built against, so a subtle cut that never
    // gets very wide stays small/sparse relative to a cut that does.
    const widthRef = (o.maxWidth * o.widthScale) || 1;
    const along = openStart
      ? { x: Math.cos(angle), y: Math.sin(angle) }
      : { x: -Math.cos(angle), y: -Math.sin(angle) };
    const side = { x: -along.y, y: along.x };
    const rotBase = Math.atan2(along.y, along.x);
    const holes = [];   // {cx, cy, r} of every hole actually drawn, for _strands
    for (let i = 0; i < f.count; i++) {
      // Full 0..1 range, just weighted toward the open end - a hard cutoff
      // (the old `* spread`) is what confined every hole to one corner.
      const t = Math.pow(rnd(), f.densityBias);
      const k = openStart ? Math.round(t * (n - 1)) : n - 1 - Math.round(t * (n - 1));
      const idx = Math.max(0, Math.min(n - 1, k));
      const anchor = pts[idx], w = hw[idx];

      // The core scale fix: how wide IS the mask here, against the same
      // absolute reference every cut shares? Below widthFloor there's not
      // enough opening to show any interior structure at all, so skip
      // rather than draw a shrunken fleck - this is also what naturally
      // thins out density near the tapered tips without a separate
      // spawn-rate rule, AND what keeps a subtle cut sparse everywhere.
      const widthFrac = clamp01(w / widthRef);
      if (widthFrac < f.widthFloor) continue;

      const edgeFrac = clamp01(Math.abs(rnd() * 2 - 1));       // 0 at centerline, 1 at the mask edge
      const off = (rnd() < 0.5 ? -1 : 1) * edgeFrac * w * 0.9 * (1 + o.jitter.freckles * (rnd() - 0.5));
      const cx = anchor.x + side.x * off + along.x * (rnd() - 0.5) * 6;
      const cy = anchor.y + side.y * off + along.y * (rnd() - 0.5) * 6;
      const r = lerp(f.radius[0], f.radius[1], rnd() * rnd()) * f.sizeScale * widthFrac;
      if (r < 0.8) continue;   // would round to sub-pixel noise, not a hole
      const stretch = 1 + (f.stretch - 1) * edgeFrac;
      const rot = rotBase + (rnd() - 0.5) * 0.6;

      const { path: blob, boundary } = tornBlob(cx, cy, r, stretch, rot, rnd);
      const patch = this._holePatch(o.seed, i, this.images.crumb);
      const local = this._localBrightness(g, cx, cy, r * 2.2);
      const patchLum = patch._avgLum ??= this._avgLuminance(patch);
      // Damped AND clamped: a raw local/patch ratio can run past 2x when a
      // dark patch lands on the pale band, and CSS brightness() has no
      // ceiling - past about 1.3 it starts clipping channels unevenly,
      // which is exactly what produced hard yellow/red blotches here in
      // testing. Leveled toward the backdrop, never blown out past it.
      const ratio = Math.max(0, Math.min(2, local / Math.max(1, patchLum)));
      const bright = Math.max(0.8, Math.min(1.3, Math.pow(ratio, 0.5)));
      const size = r * stretch * 2.8;

      g.save();
      g.clip(blob);
      g.filter = `brightness(${bright.toFixed(3)})`;
      g.drawImage(patch, cx - size / 2, cy - size / 2, size, size);
      g.filter = 'none';
      g.restore();

      // Depth: a thin dark stroke on the boundary's anchored/shadow side, a
      // thin lit stroke on its lifted/highlight side - one consistent light
      // direction (nrm[idx]) shared with the main mask, not per-hole random.
      const hiSide = nrm[idx];
      g.save();
      g.filter = 'blur(0.5px)';
      g.lineCap = 'round';
      for (let j = 1; j < boundary.length; j++) {
        const a = boundary[j - 1], b = boundary[j];
        const mx = (a.x + b.x) / 2 - cx, my = (a.y + b.y) / 2 - cy;
        const s = mx * hiSide.x + my * hiSide.y;
        g.globalCompositeOperation = s >= 0 ? o.highlight.blend : o.shadow.blend;
        g.strokeStyle = s >= 0 ? o.highlight.color : o.shadow.color;
        g.globalAlpha = s >= 0 ? 0.4 : 0.42;
        g.lineWidth = Math.max(1, r * 0.26);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      g.filter = 'none';
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.restore();

      holes.push({ cx, cy, r: r * stretch });
    }
    this._strands(g, holes, o.strand, rnd);
  }

  // Thin, wavy, semi-translucent strands linking each hole to its nearest
  // neighbors - a connected torn web, not a scatter of isolated dots. Each
  // strand bows through a randomly offset control point, so it curves;
  // `maxDist`/`neighbors` keep connections local rather than crossing the
  // whole opening.
  _strands(g, holes, style, rnd) {
    if (holes.length < 2) return;
    const used = new Set();
    g.save();
    g.globalCompositeOperation = 'lighten';
    g.filter = `blur(${style.blur}px)`;
    g.strokeStyle = style.color;
    g.lineCap = 'round';
    for (let i = 0; i < holes.length; i++) {
      const a = holes[i];
      const nearest = holes
        .map((b, j) => ({ j, d: j === i ? Infinity : Math.hypot(a.cx - b.cx, a.cy - b.cy) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, style.neighbors);
      for (const { j, d } of nearest) {
        if (d > style.maxDist) continue;
        const key = i < j ? `${i}:${j}` : `${j}:${i}`;
        if (used.has(key)) continue;
        used.add(key);
        const b = holes[j];
        const dx = b.cx - a.cx, dy = b.cy - a.cy, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const bow = (rnd() - 0.5) * len * 0.4;
        g.globalAlpha = lerp(style.opacity[0], style.opacity[1], rnd());
        g.lineWidth = Math.max(0.5, Math.min(a.r, b.r) * style.width);
        g.beginPath();
        g.moveTo(a.cx, a.cy);
        g.quadraticCurveTo((a.cx + b.cx) / 2 + nx * bow, (a.cy + b.cy) / 2 + ny * bow, b.cx, b.cy);
        g.stroke();
      }
    }
    g.filter = 'none';
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  // A small sharpened crumb-photo patch, built once per (seed, hole index)
  // and cached - the expensive part (crop + unsharp mask) never repeats
  // frame to frame, only its placement does.
  _holePatch(seed, index, img) {
    const key = (((seed ?? 1) >>> 0) ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
    const cacheKey = 'hole:' + key;
    let c = this._cropCache.get(cacheKey);
    if (c) return c;
    const rnd = mulberry32(key);
    const size = 96;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const cropSpan = Math.min(iw, ih) * (0.05 + rnd() * 0.04);   // a tight, close-up crop

    // The source photo has strongly orange, streaky crust-adjacent bands
    // running through it, alongside typical pale interior crumb. A small
    // hole landing squarely on one of those streaks reads as a wrong,
    // garish blotch - but picking candidates by saturation alone tends to
    // also pick the FLATTEST ones, since the same streaky regions carry
    // most of the photo's real shadow structure, and a flat patch is what
    // reads as "no depth." So candidates are scored on both: saturation is
    // penalized hard (avoids the orange blotches), luminance variance
    // (real internal contrast/shadow) is rewarded, among otherwise-similar
    // candidates - not the single flattest one available.
    const probe = scratch(); probe.width = 20; probe.height = 20;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    let best = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const sx = (iw - cropSpan) * (0.06 + 0.88 * rnd()), sy = (ih - cropSpan) * (0.06 + 0.88 * rnd());
      pctx.clearRect(0, 0, 20, 20);
      pctx.drawImage(img, sx, sy, cropSpan, cropSpan, 0, 0, 20, 20);
      const data = pctx.getImageData(0, 0, 20, 20).data;
      let sat = 0, lumSum = 0, lumSumSq = 0, count = 0;
      for (let i = 0; i < data.length; i += 4 * 3) {
        const r = data[i], gg = data[i + 1], b = data[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        sat += mx === 0 ? 0 : (mx - mn) / mx;
        const lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        lumSum += lum; lumSumSq += lum * lum; count++;
      }
      const avgSat = count ? sat / count : 1;
      const meanLum = count ? lumSum / count : 128;
      const variance = count ? Math.max(0, lumSumSq / count - meanLum * meanLum) : 0;
      const score = avgSat * 1.4 - Math.sqrt(variance) / 255;   // lower is better
      if (!best || score < best.score) best = { sx, sy, score, rot: rnd() * Math.PI * 2 };
    }

    const raw = scratch();
    raw.width = size; raw.height = size;
    const rctx = raw.getContext('2d');
    rctx.save();
    rctx.translate(size / 2, size / 2);
    rctx.rotate(best.rot);
    rctx.drawImage(img, best.sx, best.sy, cropSpan, cropSpan, -size / 2, -size / 2, size, size);
    rctx.restore();
    c = this._sharpen(raw, 0.8);
    if (this._cropCache.size > 96) this._cropCache.clear();
    this._cropCache.set(cacheKey, c);
    return c;
  }

  // Unsharp mask: sharpened = original + amount * (original - blurred).
  // Resizing a photo crop up to fill a hole softens its detail; this is what
  // gets that detail back, applied once (see _holePatch), not every frame.
  _sharpen(canvas, amount) {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const original = ctx.getImageData(0, 0, w, h);
    const blurCv = scratch(); blurCv.width = w; blurCv.height = h;
    const bctx = blurCv.getContext('2d');
    bctx.filter = 'blur(1.6px)';
    bctx.drawImage(canvas, 0, 0);
    const blurred = bctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < original.data.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        const o = original.data[i + k], b = blurred.data[i + k];
        out.data[i + k] = Math.max(0, Math.min(255, o + amount * (o - b)));
      }
      out.data[i + 3] = original.data[i + 3];
    }
    const result = scratch(); result.width = w; result.height = h;
    result.getContext('2d').putImageData(out, 0, 0);
    return result;
  }

  // Average luminance already on the sprite around (cx, cy) - what a hole
  // patch gets leveled against, so it reads as this loaf's own brightness
  // rather than a sticker pasted at a mismatched exposure.
  _localBrightness(g, cx, cy, radius) {
    const x = Math.max(0, Math.round(cx - radius)), y = Math.max(0, Math.round(cy - radius));
    const w = Math.min(g.canvas.width - x, Math.round(radius * 2));
    const h = Math.min(g.canvas.height - y, Math.round(radius * 2));
    if (w <= 0 || h <= 0) return 180;
    const data = g.getImageData(x, y, w, h).data;
    let sum = 0, count = 0;
    for (let i = 0; i < data.length; i += 4 * 7) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      count++;
    }
    return count ? sum / count : 180;
  }

  _avgLuminance(canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0, count = 0;
    for (let i = 0; i < data.length; i += 4 * 5) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      count++;
    }
    return count ? sum / count : 180;
  }

}
