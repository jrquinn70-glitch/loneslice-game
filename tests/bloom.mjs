import assert from 'node:assert/strict';
import {traceIntent} from '../public/cut-intent.mjs';
import {BAKE_FINISHES,makeFinishPicker} from '../public/bake-finishes.mjs';
import {blankDesign,sanitizeDesign} from '../public/design.mjs';
const cut={kind:'decorative',points:[{x:0,y:-.5,d:.3},{x:0,y:.5,d:.3}]};
assert.equal(traceIntent([{x:0,y:0},{x:0,y:.04}],cut),'deepen');
assert.equal(traceIntent([{x:0,y:0},{x:0,y:.008}],cut),'pending');
assert.equal(traceIntent([{x:.012,y:0},{x:.012,y:.04}],cut),'new');
assert.equal(traceIntent([{x:0,y:.5},{x:.03,y:.53}],cut),'new');
assert.equal(traceIntent([{x:0,y:.5},{x:0,y:.55}],cut),'new');
assert.equal(traceIntent([{x:0,y:0},{x:.04,y:0}],cut),'new');
const next=makeFinishPicker();let last;
for(let batch=0;batch<10;batch++){const values=Array.from({length:10},()=>next());assert.equal(new Set(values).size,10);assert.notEqual(values[0],last);last=values.at(-1)}
assert.equal(BAKE_FINISHES.length,10);
const saved=sanitizeDesign({...blankDesign(),bakeStyle:9,bakeSeed:50123});assert.equal(saved.bakeStyle,9);assert.equal(saved.bakeSeed,50123);
assert.equal(sanitizeDesign({...blankDesign(),bakeStyle:10,bakeSeed:Infinity}).bakeStyle,undefined);
assert.equal(sanitizeDesign(blankDesign()).bakeStyle,undefined);
console.log('PASS: close parallel cuts, shared endpoints, outward extensions, crossings, intentional retracing, ten non-repeating finishes, and serialized finish identity.');

const {nextCrumbSeed,crumbSeedParts}=await import('../public/crumb-seed.mjs');
const seed=2947239287,withCrumb=sanitizeDesign({...blankDesign(),crumbSeed:seed});
assert.equal(withCrumb.crumbSeed,seed);assert.deepEqual(crumbSeedParts(withCrumb),[seed&65535,seed>>>16]);
assert.equal(sanitizeDesign({...blankDesign(),crumbSeed:-1}).crumbSeed,undefined);
assert.equal(sanitizeDesign({...blankDesign(),crumbSeed:4294967296}).crumbSeed,undefined);
assert.deepEqual(crumbSeedParts({bakeSeed:1234}),[1234,0]);
assert.notEqual(nextCrumbSeed(seed,{getRandomValues:a=>{a[0]=seed;return a}}),seed);
console.log('PASS: full uint32 crumb seed validation, legacy fallback, exact GPU parts, and immediate collision handling.');
