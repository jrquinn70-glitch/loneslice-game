export function nextCrumbSeed(previous,source=globalThis.crypto){
 const value=source.getRandomValues(new Uint32Array(1))[0];
 return value===previous?(value^0x9e3779b9)>>>0:value;
}
export function crumbSeedParts(design){
 const seed=(design.crumbSeed??design.bakeSeed??0)>>>0;
 return [seed&65535,seed>>>16];
}
