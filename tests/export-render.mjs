import fs from 'node:fs/promises';
import {SHADERS,buildCutFields} from '../public/renderer.mjs';
import {GUIDES} from '../public/patterns.mjs';
import {STENCILS} from '../public/patterns.mjs';
import {surfaceMaps} from '../public/masks.mjs';
import {BAKE_FINISHES} from '../public/bake-finishes.mjs';
import {blankDesign} from '../public/design.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),native=require(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]}));
globalThis.document={createElement:()=>native.createCanvas(1024,1024)};
await fs.mkdir('.build/render',{recursive:true});
await fs.writeFile('.build/render/vertex.glsl',SHADERS.vertex);
await fs.writeFile('.build/render/fragment.glsl',SHADERS.fragment);
for(const id of ['single','twin-wheat','cross']){
 const cuts=structuredClone(GUIDES.find(g=>g.id===id).paths);
 for(const p of cuts)for(const q of p.points)q.d=p.kind==='expansion'?.78:.3;
 const data=buildCutFields(cuts);for(let i=0;i<4;i++)await fs.writeFile(`.build/render/${id}-${i}.bin`,Buffer.from(data.fields[i].buffer));
}
const stencil=STENCILS[0],design=blankDesign();design.dust=[{...stencil,x:.30,y:0,scale:.55,rotation:10,amount:.9}];
const maps=surfaceMaps(design,stencil,design.dust[0]);
for(const key of ['marks','sheet'])await fs.writeFile('.build/render/'+key+'.bin',maps[key].getContext('2d').getImageData(0,0,1024,1024).data);

await fs.writeFile('.build/render/finishes.json',JSON.stringify(BAKE_FINISHES));
