// realCrumbComposite.mjs
// Composites REAL crumb photo pixels into the score mask, instead of
// procedurally drawn gradients/dots. This is the same technique proven
// to work outside the game engine: crop real texture, brightness-match
// it to the local area, paste it in with a jagged (not blurred) clip.
//
// Requires: a pre-loaded crumb reference photo (HTMLImageElement or
// OffscreenCanvas) containing real open-crumb texture, e.g. a crop from
// an actual bakery photo. Load it once at startup, reuse every bake.

/**
 * @param {CanvasRenderingContext2D} ctx  - main render context
 * @param {HTMLImageElement} crumbSourceImg - real crumb reference photo
 * @param {Array<{x:number,y:number}>} maskPath - jagged mask boundary (left+reversed right), already computed by existing code
 * @param {{x0:number,y0:number,x1:number,y1:number}} bbox - bounding box of the mask
 * @param {number} strokeAngleDeg - angle of the score stroke, for rotating the patch to align
 * @param {number} seed - RNG seed so repeated bakes of the same score can vary which crop is used
 */
export function compositeRealCrumb(ctx, crumbSourceImg, maskPath, bbox, strokeAngleDeg, seed = Math.random()) {
  const bw = Math.max(8, bbox.x1 - bbox.x0);
  const bh = Math.max(8, bbox.y1 - bbox.y0);

  // 1. Pick a random crop region from the real crumb photo each bake,
  //    so the same score never shows identical crumb twice.
  const srcW = crumbSourceImg.width, srcH = crumbSourceImg.height;
  const cropSize = Math.min(srcW, srcH) * (0.35 + seedRand(seed) * 0.15);
  const cropX = seedRand(seed + 1) * (srcW - cropSize);
  const cropY = seedRand(seed + 2) * (srcH - cropSize);

  // 2. Render that crop into an offscreen canvas, scaled/rotated to fit the mask bbox.
  const off = document.createElement('canvas');
  const pad = 1.6; // oversize so rotation doesn't leave gaps at the corners
  off.width = bw * pad;
  off.height = bh * pad;
  const offCtx = off.getContext('2d');
  offCtx.imageSmoothingEnabled = true;
  offCtx.drawImage(crumbSourceImg, cropX, cropY, cropSize, cropSize, 0, 0, off.width, off.height);

  const rotated = document.createElement('canvas');
  rotated.width = off.width;
  rotated.height = off.height;
  const rotCtx = rotated.getContext('2d');
  rotCtx.translate(rotated.width / 2, rotated.height / 2);
  rotCtx.rotate(strokeAngleDeg * Math.PI / 180);
  rotCtx.drawImage(off, -off.width / 2, -off.height / 2);

  // 3. Brightness-match: sample the real average tone of the loaf surface
  //    right where this cut is, and gain the crumb patch to match it.
  //    This is what makes it look like it belongs there instead of pasted.
  const localSample = ctx.getImageData(bbox.x0, bbox.y0, Math.max(1, bw), Math.max(1, bh));
  const localAvg = averageRGB(localSample.data);

  const patchSample = rotCtx.getImageData(0, 0, rotated.width, rotated.height);
  const patchAvg = averageRGB(patchSample.data);

  const gain = [
    clamp(localAvg[0] / (patchAvg[0] || 1), 0.75, 1.2),
    clamp(localAvg[1] / (patchAvg[1] || 1), 0.75, 1.2),
    clamp(localAvg[2] / (patchAvg[2] || 1), 0.75, 1.2),
  ];
  applyGain(patchSample.data, gain);
  rotCtx.putImageData(patchSample, 0, 0);

  // 4. Clip to the REAL jagged mask path (reuse the exact same path the
  //    rest of the render already builds — no separate edge logic here).
  ctx.save();
  const clipPath = new Path2D();
  clipPath.moveTo(maskPath[0].x, maskPath[0].y);
  for (const p of maskPath) clipPath.lineTo(p.x, p.y);
  clipPath.closePath();
  ctx.clip(clipPath);

  // 5. Draw the brightness-matched real crumb texture into the mask.
  const drawX = bbox.x0 - (rotated.width - bw) / 2;
  const drawY = bbox.y0 - (rotated.height - bh) / 2;
  ctx.drawImage(rotated, drawX, drawY);

  ctx.restore();
}

function averageRGB(data) {
  let r = 0, g = 0, b = 0, n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i+1]; b += data[i+2]; }
  return [r/n, g/n, b/n];
}
function applyGain(data, gain) {
  for (let i = 0; i < data.length; i += 4) {
    data[i]   = clampByte(data[i]   * gain[0]);
    data[i+1] = clampByte(data[i+1] * gain[1]);
    data[i+2] = clampByte(data[i+2] * gain[2]);
  }
}
function clampByte(v) { return Math.max(0, Math.min(255, v)); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function seedRand(seed) {
  // deterministic pseudo-random from a numeric seed, so re-bakes can be reproducible when needed
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
