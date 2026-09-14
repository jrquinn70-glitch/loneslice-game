import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {loadImage,createCanvas} from '@napi-rs/canvas';
const root=process.cwd(),staging=path.join(root,'.build'),publicDir=path.join(root,'public');
await fs.mkdir(staging,{recursive:true});
const client=await build({entryPoints:['public/app.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false,minify:false});
const worker=await build({entryPoints:['public/field-worker.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false,minify:false});
const app=client.outputFiles[0].text,fieldWorker=worker.outputFiles[0].text;
let html=await fs.readFile(path.join(publicDir,'index.html'),'utf8');html=html.replace('<script type="module" src="/app.mjs"></script>','<script defer src="/app.js"></script>');
const assets={};const add=(url,bytes,type)=>assets[url]={data:Buffer.from(bytes).toString('base64'),type};
add('/index.html',html,'text/html; charset=utf-8');add('/app.js',app,'text/javascript; charset=utf-8');add('/field-worker.mjs',fieldWorker,'text/javascript; charset=utf-8');add('/console.css',(await fs.readFile(path.join(publicDir,'console.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'shop.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'header.css'),'utf8')),'text/css; charset=utf-8');
// Recursive: public/assets/ now has a textures/ subdirectory (the curated
// bake-reveal photo library), and a plain one-level readdir silently
// skipped everything inside it - every texture file 404'd in both the
// worker deployment and the standalone HTML export.
async function walkAssets(dir,base){const out=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory())out.push(...await walkAssets(full,base));else out.push(path.relative(base,full).split(path.sep).join('/'))}return out}
const assetDir=path.join(publicDir,'assets');
for(const rel of await walkAssets(assetDir,assetDir))add('/assets/'+rel,await fs.readFile(path.join(assetDir,rel)),({'.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg'}[path.extname(rel)]||'application/octet-stream'));
// Generated asset module exists only in staging; source and output are distinct.
const assetModule='export const ASSETS='+JSON.stringify(assets)+';';
await fs.writeFile(path.join(staging,'assets.generated.mjs'),assetModule);
await build({entryPoints:['worker/index.mjs'],bundle:true,format:'esm',platform:'neutral',target:'es2022',outfile:path.join(staging,'server/index.js'),plugins:[{name:'embedded-site-assets',setup(b){b.onResolve({filter:/assets\.generated\.mjs$/},()=>({path:path.join(staging,'assets.generated.mjs')}))}}]});
const api=await import(pathToFileURL(path.join(staging,'server/index.js')).href+'?check='+Date.now());if(typeof api.default?.fetch!=='function')throw Error('The Worker has no fetch handler.');
const hosting=JSON.parse(await fs.readFile('.openai/hosting.json','utf8'));if(hosting.static)throw Error('The server-backed console must use Worker hosting.');
await fs.mkdir(path.join(staging,'output/.openai'),{recursive:true});await fs.mkdir(path.join(staging,'output/server'),{recursive:true});await fs.copyFile(path.join(staging,'server/index.js'),path.join(staging,'output/server/index.js'));await fs.writeFile(path.join(staging,'output/.openai/hosting.json'),JSON.stringify(hosting,null,2));await fs.cp('drizzle',path.join(staging,'output/.openai/drizzle'),{recursive:true});
// The previous authored console is preserved in archive/ and Git history.
await fs.rm('dist',{recursive:true,force:true});await fs.cp(path.join(staging,'output'),'dist',{recursive:true});
const css=(await fs.readFile(path.join(publicDir,'console.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'shop.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'header.css'),'utf8')),assetSources=Object.fromEntries([['raw','dough-raw-texture.webp'],['baked','crust-baked-texture.webp'],['crumb','crumb-open-texture.webp'],['crumbPhoto','crumb-interior-real.png']].map(([key,file])=>[key,'data:'+assets['/assets/'+file].type+';base64,'+assets['/assets/'+file].data]));
const shopAssets=Object.fromEntries(['lame-product.png','mini-lame.png','sourdough-sammy.jpeg','loneslice-medallion.jpeg'].map(file=>[file,'data:'+assets['/assets/'+file].type+';base64,'+assets['/assets/'+file].data]));
// The standalone HTML has no server behind it at all, so texture-select.mjs's
// plain '/assets/textures/<file>' path (fine for the dev server and the
// worker deployment, which both actually answer that path) resolves to
// nothing here - keyed by bare filename, same convention as shopAssets,
// so texture-select.mjs can look itself up by the name it already has.
//
// Embedding the 50 texture photos at their original size/format (each a
// multi-MB PNG) first-try blew this file up to ~188MB - which then failed
// to even finish parsing in the jsdom test harness, heap size raised or
// not. That's not just a test problem: a real browser opening a ~200MB
// single HTML file is exactly the kind of thing that stalls or crashes on
// an ordinary machine. So ONLY for this standalone embed (public/assets/
// textures/ on disk, and what the dev server and worker deployment serve
// over HTTP, stay full-resolution PNGs, untouched) - downscale and
// re-encode as JPEG before base64ing. These are photographic bake textures
// composited as small patches, not pixel-critical assets, so the quality
// loss is not visible at the sizes they're actually drawn at.
const TEXTURE_EMBED_MAX_DIM=512,TEXTURE_EMBED_JPEG_QUALITY=0.85;
async function shrinkForEmbed(pngBuffer){
  const img=await loadImage(pngBuffer);
  const scale=Math.min(1,TEXTURE_EMBED_MAX_DIM/Math.max(img.width,img.height));
  const w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale));
  const c=createCanvas(w,h);
  const ctx=c.getContext('2d');
  ctx.drawImage(img,0,0,w,h);
  return c.toBuffer('image/jpeg',TEXTURE_EMBED_JPEG_QUALITY);
}
const textureAssets={};
for(const k of Object.keys(assets).filter(k=>k.startsWith('/assets/textures/'))){
  const small=await shrinkForEmbed(Buffer.from(assets[k].data,'base64'));
  textureAssets[path.basename(k)]='data:image/jpeg;base64,'+small.toString('base64');
}
const standalone=html.replace('href="/"','href="#"').replace('<link rel="stylesheet" href="/console.css">','<style>'+css+'</style>').replace('<script defer src="/app.js"></script>','<script>window.__LONESLICE_SHOP_ASSETS__='+JSON.stringify(shopAssets)+';window.__LONESLICE_OFFLINE__=true;window.__LONESLICE_ASSETS__='+JSON.stringify(assetSources)+';window.__LONESLICE_TEXTURES__='+JSON.stringify(textureAssets)+';window.__LONESLICE_WORKER__='+JSON.stringify(fieldWorker).replace(/<\/script/gi,'<\\/script')+';</script><script>'+app.replace(/<\/script/gi,'<\\/script')+'</script>');
await fs.writeFile(path.join(staging,'LoneSlice_Game_Console.html'),standalone);
console.log('Built the console, drawing worker, shared service, migrations, and offline review copy.');
