// Real-photo compositor for the ear-flap/crumb fills - crops a real photo,
// clips it to the mask polygon, draws it. Nothing else: no gradient wash, no
// blend-mode tinting, no blur, no highlight/shadow layering. Proved sharp and
// photographic against a raw <img> tag of the same source file (a stack of
// gradient/ridge/edge/feather effects on top was what had been flattening it
// - removed for good in bloom-reveal.mjs, not just disabled), so this is the
// real fill implementation now, not a diagnostic stand-in.
export function compositeMinimal(ctx, sourceImg, maskPolygonPoints, rnd) {
  // 1. Bounding box of the destination region on the mask.
  const bx0 = Math.min(...maskPolygonPoints.map(p => p.x));
  const by0 = Math.min(...maskPolygonPoints.map(p => p.y));
  const bx1 = Math.max(...maskPolygonPoints.map(p => p.x));
  const by1 = Math.max(...maskPolygonPoints.map(p => p.y));
  const w = bx1 - bx0, h = by1 - by0;

  // 2. Clip to the mask - hard edge, no blur, no feather. Just a clean clip.
  ctx.save();
  const clip = new Path2D();
  clip.moveTo(maskPolygonPoints[0].x, maskPolygonPoints[0].y);
  for (const p of maskPolygonPoints) clip.lineTo(p.x, p.y);
  clip.closePath();
  ctx.clip(clip);

  // 3. Draw the real photo directly - no gradient overlay, no multiply, no
  //    lighten, no filter, no smoothing tricks beyond the browser's own
  //    high-quality resampling. Crop size is a fraction of the source photo's
  //    own dimensions, not tied to destination size, so hole/fiber detail
  //    reads at a scale proportional to a typical cut rather than however
  //    big any one cut's mask happens to be (halved from the original 0.4 -
  //    that read as oversized relative to a typical cut).
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const srcCropSize = Math.min(sourceImg.width, sourceImg.height) * 0.2;
  // Seeded, not Math.random(): render() reseeds the same mulberry32 at the
  // start of every frame, so a fixed rnd() draw here reproduces the exact
  // same crop position every frame of the same bake - Math.random() would
  // repick a new crop each frame and the photo would visibly swim in place,
  // the same class of bug already fixed once for the crust-photo backdrop.
  const pick = rnd ? rnd() : Math.random();
  const pickY = rnd ? rnd() : Math.random();
  const srcX = pick * (sourceImg.width - srcCropSize);
  const srcY = pickY * (sourceImg.height - srcCropSize);
  ctx.drawImage(sourceImg, srcX, srcY, srcCropSize, srcCropSize, bx0, by0, w, h);

  ctx.restore();
}
