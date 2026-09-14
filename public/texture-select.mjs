// Picks and lazily loads real photos from the curated texture library
// (public/assets/textures/, listed in texture-manifest.mjs) by filename
// PREFIX - never a hardcoded per-file list, so adding a new crust_*/
// ear-flap_*/crumb_*/blowout_* photo and re-running
// scripts/generate-texture-manifest.mjs is the only step needed for it to
// start showing up in bakes; no render code changes.
import { TEXTURES } from './texture-manifest.mjs';

const BASE = '/assets/textures/';
// filenames carry "_oval" either right before the extension (crust_..._oval.png)
// or before a further suffix (blowout_..._oval_regenerated.png) - never as
// part of any other word, so a plain substring boundary check is enough.
const OVAL_RE = /_oval[._]/;

export function texturesByPrefix(prefix) {
  return TEXTURES.filter(f => f.startsWith(prefix));
}

// rnd: a 0..1 generator (e.g. the caller's seeded mulberry32), so the pick
// is deterministic per seed like everything else in the bake-reveal system.
// oval: true/false to require or exclude an oval variant, undefined to not
// filter by shape at all (crumb_/ear-flap_ patches don't have shape variants).
// contains/excludes: a plain filename substring (e.g. 'tight-holes') to
// require or forbid - for picking within a prefix by descriptor rather than
// shape. Each only narrows the pool if at least one candidate still matches
// afterward, so a descriptor typo or a not-yet-added variant degrades to the
// unfiltered pool instead of returning null.
export function pickTexture(prefix, rnd, { oval, contains, excludes } = {}) {
  let candidates = texturesByPrefix(prefix);
  if (oval === true) candidates = candidates.filter(f => OVAL_RE.test(f));
  else if (oval === false) candidates = candidates.filter(f => !OVAL_RE.test(f));
  if (contains) {
    const narrowed = candidates.filter(f => f.includes(contains));
    if (narrowed.length) candidates = narrowed;
  }
  if (excludes) {
    const narrowed = candidates.filter(f => !f.includes(excludes));
    if (narrowed.length) candidates = narrowed;
  }
  if (!candidates.length) return null;
  const i = Math.min(candidates.length - 1, Math.floor(rnd() * candidates.length));
  return candidates[i];
}

// Synchronous-read, async-populate image cache: render() runs once per
// animation frame and can't await, so this kicks off the load the first
// time a filename is requested and returns null until it's actually ready -
// callers fall back to an already-loaded default for the frame or two that
// takes, rather than blocking or throwing.
const _cache = new Map();

export function getTextureImage(filename) {
  if (!filename) return null;
  let entry = _cache.get(filename);
  if (!entry) {
    entry = { img: null, status: 'loading' };
    _cache.set(filename, entry);
    const img = new Image();
    try { img.crossOrigin = 'anonymous'; } catch {}
    // The offline standalone HTML export has no server behind it at all, so
    // '/assets/textures/<file>' resolves to nothing there - build.mjs embeds
    // every texture as a data URI keyed by bare filename on this global for
    // that case (same override convention as window.__LONESLICE_ASSETS__).
    const offline = typeof window !== 'undefined' && window.__LONESLICE_TEXTURES__;
    img.src = (offline && offline[filename]) || (BASE + filename);
    img.decode().then(() => {
      if (img.naturalWidth) { entry.img = img; entry.status = 'ready'; }
      else entry.status = 'error';
    }).catch(() => { entry.status = 'error'; });
  }
  return entry.status === 'ready' ? entry.img : null;
}
