import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {renderCut,STAGES,cutProfile} from './renderer.mjs';
const require=createRequire(import.meta.url);
const sharp=require(require.resolve('sharp',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]}));
const assets=new URL('./assets/',import.meta.url);
const out=process.argv[2]||'/workspace/scratch/befd82c3554a/expansion-cut-proof';
await fs.mkdir(out,{recursive:true});
const textures={},textureSources={},posters={};
for(const [key,file] of Object.entries({raw:'dough-raw-texture.webp',baked:'crust-baked-texture.webp',crumb:'crumb-open-texture.webp'})){
  const {data,info}=await sharp(new URL(file,assets).pathname).resize(768,768).removeAlpha().raw().toBuffer({resolveWithObject:true});
  textures[key]={data,width:info.width,height:info.height};
  textureSources[key]='data:image/webp;base64,'+(await fs.readFile(new URL(file,assets))).toString('base64');
}
for(const stage of STAGES){
  const start=Date.now(),result=renderCut(textures,{...stage,width:1000,height:900,detail:310});
  await sharp(Buffer.from(result.pixels),{raw:{width:result.width,height:result.height,channels:4}}).png().toFile(path.join(out,stage.id+'.png'));
  posters[stage.id]='data:image/webp;base64,'+(await sharp(Buffer.from(result.pixels),{raw:{width:result.width,height:result.height,channels:4}}).webp({quality:91}).toBuffer()).toString('base64');
  console.log(stage.id,Date.now()-start+'ms',result.vertices+' vertices',result.triangles+' triangles');
}
const m=STAGES.map(s=>{const p=cutProfile(0,s.depth,s.bake);return{stage:s.id,opening:p.left+p.right,drop:p.drop}});
if(!(m[0].opening<m[1].opening&&m[1].opening<m[2].opening))throw Error('Opening must increase across the three stages');
for(const z of [-.9,.9])if(cutProfile(z,.77,1).left>1e-12)throw Error('Cut endpoint must close to a point');
console.log('Geometry invariants passed',JSON.stringify(m));

// Package the exact renderer used above into the standalone worker and HTML.
const renderer=await fs.readFile(new URL('./renderer.mjs',import.meta.url),'utf8');
const worker=renderer+`\nlet textures;self.onmessage=e=>{try{if(e.data.kind==='init'){textures=e.data.textures;self.postMessage({kind:'ready'});return}const r=renderCut(textures,e.data.settings);self.postMessage(r,[r.pixels.buffer])}catch(error){self.postMessage({kind:'error',message:String(error)})}};`;
const replacements={
  '__RAW_POSTER__':posters.raw,'__DEEPER_POSTER__':posters.deeper,'__BAKED_POSTER__':posters.baked,
  '__RENDERER__':renderer,'__RAW_JSON__':JSON.stringify(posters.raw),
  '__WORKER_JSON__':JSON.stringify(worker),'__TEXTURES_JSON__':JSON.stringify(textureSources)
};
const template=await fs.readFile(new URL('./proof.template.html',import.meta.url),'utf8');
const html=template.replace(/__[A-Z_]+__/g,key=>replacements[key]??key);
await fs.writeFile(path.join(out,'LoneSlice_Expansion_Cut_Proof.html'),html);

const svg=Buffer.from(`<svg width="1800" height="850" xmlns="http://www.w3.org/2000/svg"><rect width="1800" height="850" fill="#f4f0e7"/><g fill="#36372e"><text x="40" y="37" font-family="sans-serif" font-size="13" letter-spacing="3">LONESLICE / SCORE &amp; BAKE</text><text x="40" y="99" font-family="Georgia,serif" font-size="44">One cut. Three states.</text><text x="40" y="132" font-family="sans-serif" font-size="17" fill="#736d5c">Isolated visual proof · Same cut geometry · Not integrated into the game</text></g></svg>`);
const captions=[['01 / FIRST PASS','Raw cut','Pointed ends. A narrow, recessed opening.'],['02 / SAME PATH','Retraced deeper','The same incision opens wider and deeper.'],['03 / AFTER BAKING','Baked bloom','Golden expansion beneath a lifted crust edge.']];
const layers=[];
for(let i=0;i<3;i++){
  layers.push({input:await sharp(path.join(out,STAGES[i].id+'.png')).resize(560,504).png().toBuffer(),left:40+i*580,top:162});
  const [n,title,description]=captions[i];
  layers.push({input:Buffer.from(`<svg width="560" height="140" xmlns="http://www.w3.org/2000/svg"><text x="0" y="28" fill="#746947" font-family="sans-serif" font-size="12" letter-spacing="2">${n}</text><text x="0" y="72" fill="#35372d" font-family="Georgia,serif" font-size="34">${title}</text><text x="0" y="106" fill="#6d6657" font-family="sans-serif" font-size="16">${description}</text></svg>`),left:40+i*580,top:681});
}
await sharp(svg).composite(layers).png().toFile(path.join(out,'LoneSlice_Three_Stage_Proof.png'));
console.log('Exported standalone HTML and three-stage comparison to',out);
