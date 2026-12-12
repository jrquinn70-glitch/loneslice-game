// Score & Bake design mode: one fixed, ideal bake. Values are visual
// calibration, not measurements of depth, temperature or elapsed oven minutes.
export const CUT_DEPTH = Object.freeze({expansion:.49,decorative:.21,stencil:.21});
export const presetDepth = kind => CUT_DEPTH[kind] ?? CUT_DEPTH.decorative;
const smooth=(lo,hi,t)=>{const s=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));return s*s*(3-2*s)};
export function bakeStages(t){
 return {rise:smooth(0,.58,t),bloom:smooth(.06,.66,t),brown:smooth(.33,1,t)};
}
export function loafGrowth(t){
 const {rise}=bakeStages(t);
 return {x:1+.085*rise,z:1+.09*rise,height:.52+.15*rise};
}
export function lockBakeAppearance(design){
 // Preserve any already-saved design's finish. Nothing is randomized on Bake.
 design.bakeStyle ??= 0;
 design.bakeSeed ??= 2417;
 design.crumbSeed ??= 1947281693;
 return design;
}
