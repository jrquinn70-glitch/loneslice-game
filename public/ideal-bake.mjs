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
 return {x:1,z:1,height:.52+BAKE_PROFILE.crownRise*rise};
}
export function lockBakeAppearance(design){
 // Preserve any already-saved design's finish. Nothing is randomized on Bake.
 design.bakeStyle ??= 0;
 design.bakeSeed ??= 2417;
 design.crumbSeed ??= 1947281693;
 return design;
}

// Art-direction targets for this ideal design preview. Dimensions are in
// loaf-space, not screen pixels. Endpoints don't move as the dough blooms.
export const BAKE_PROFILE = Object.freeze({
 crownRise:.15, expansionCenterLift:.39, decorativeCenterLift:.090,
 decorativeWidthRatio:.86, expansionWidthRatio:.77,
 decorativeHalfCap:.77, expansionHalfCap:.79, tipPower:1.14
});
export const loafAxes = shape => shape==='oval'?[.8,1.26]:[1,1.08];
export function bloomHalfWidth(length,kind){
 const p=BAKE_PROFILE;
 return kind==='expansion'
  ? Math.min(p.expansionHalfCap,length*p.expansionWidthRatio/2)
  : Math.min(p.decorativeHalfCap,length*p.decorativeWidthRatio/2);
}
export const tipEnvelope = t => t<=0||t>=1?0:Math.pow(Math.sin(Math.PI*t),BAKE_PROFILE.tipPower);
