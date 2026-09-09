import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
const root=process.cwd(),staging=path.join(root,'.build'),publicDir=path.join(root,'public');
await fs.mkdir(staging,{recursive:true});
const client=await build({entryPoints:['public/app.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false,minify:false});
const worker=await build({entryPoints:['public/field-worker.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false,minify:false});
const app=client.outputFiles[0].text,fieldWorker=worker.outputFiles[0].text;
let html=await fs.readFile(path.join(publicDir,'index.html'),'utf8');html=html.replace('<script type="module" src="/app.mjs"></script>','<script defer src="/app.js"></script>');
const assets={};const add=(url,bytes,type)=>assets[url]={data:Buffer.from(bytes).toString('base64'),type};
add('/index.html',html,'text/html; charset=utf-8');add('/app.js',app,'text/javascript; charset=utf-8');add('/field-worker.mjs',fieldWorker,'text/javascript; charset=utf-8');add('/console.css',(await fs.readFile(path.join(publicDir,'console.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'shop.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'header.css'),'utf8')),'text/css; charset=utf-8');
for(const name of await fs.readdir(path.join(publicDir,'assets')))add('/assets/'+name,await fs.readFile(path.join(publicDir,'assets',name)),({'.webp':'image/webp','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg'}[path.extname(name)]||'application/octet-stream'));
// Generated asset module exists only in staging; source and output are distinct.
const assetModule='export const ASSETS='+JSON.stringify(assets)+';';
await fs.writeFile(path.join(staging,'assets.generated.mjs'),assetModule);
await build({entryPoints:['worker/index.mjs'],bundle:true,format:'esm',platform:'neutral',target:'es2022',outfile:path.join(staging,'server/index.js'),plugins:[{name:'embedded-site-assets',setup(b){b.onResolve({filter:/assets\.generated\.mjs$/},()=>({path:path.join(staging,'assets.generated.mjs')}))}}]});
const api=await import(path.join(staging,'server/index.js')+'?check='+Date.now());if(typeof api.default?.fetch!=='function')throw Error('The Worker has no fetch handler.');
const hosting=JSON.parse(await fs.readFile('.openai/hosting.json','utf8'));if(hosting.static)throw Error('The server-backed console must use Worker hosting.');
await fs.mkdir(path.join(staging,'output/.openai'),{recursive:true});await fs.mkdir(path.join(staging,'output/server'),{recursive:true});await fs.copyFile(path.join(staging,'server/index.js'),path.join(staging,'output/server/index.js'));await fs.writeFile(path.join(staging,'output/.openai/hosting.json'),JSON.stringify(hosting,null,2));await fs.cp('drizzle',path.join(staging,'output/.openai/drizzle'),{recursive:true});
// The previous authored console is preserved in archive/ and Git history.
await fs.rm('dist',{recursive:true,force:true});await fs.cp(path.join(staging,'output'),'dist',{recursive:true});
const css=(await fs.readFile(path.join(publicDir,'console.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'shop.css'),'utf8'))+'\n'+(await fs.readFile(path.join(publicDir,'header.css'),'utf8')),assetSources=Object.fromEntries([['raw','dough-raw-texture.webp'],['baked','crust-baked-texture.webp'],['crumb','crumb-open-texture.webp']].map(([key,file])=>[key,'data:image/webp;base64,'+assets['/assets/'+file].data]));
const shopAssets=Object.fromEntries(['lame-product.png','mini-lame.png','sourdough-sammy.jpeg','loneslice-medallion.jpeg'].map(file=>[file,'data:'+assets['/assets/'+file].type+';base64,'+assets['/assets/'+file].data]));
const standalone=html.replace('href="/"','href="#"').replace('<link rel="stylesheet" href="/console.css">','<style>'+css+'</style>').replace('<script defer src="/app.js"></script>','<script>window.__LONESLICE_SHOP_ASSETS__='+JSON.stringify(shopAssets)+';window.__LONESLICE_OFFLINE__=true;window.__LONESLICE_ASSETS__='+JSON.stringify(assetSources)+';window.__LONESLICE_WORKER__='+JSON.stringify(fieldWorker).replace(/<\/script/gi,'<\\/script')+';</script><script>'+app.replace(/<\/script/gi,'<\\/script')+'</script>');
await fs.writeFile(path.join(staging,'LoneSlice_Game_Console.html'),standalone);
console.log('Built the console, drawing worker, shared service, migrations, and offline review copy.');
