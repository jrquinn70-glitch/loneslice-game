import fs from 'node:fs/promises';
import {build} from 'esbuild';
const out=process.argv[2],reference=process.argv[3];if(!out||!reference)throw Error('Supply an output HTML path and the owner reference image path.');
const assets={};for(const [key,name]of Object.entries({raw:'dough-raw-texture.webp',baked:'crust-baked-texture.webp',crumb:'crumb-open-texture.webp'}))assets[key]='data:image/webp;base64,'+(await fs.readFile('public/assets/'+name)).toString('base64');
const result=await build({entryPoints:['proofs/bloom/proof.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false});
const html=(await fs.readFile('proofs/bloom/proof.template.html','utf8')).replace('__REFERENCE__','data:image/png;base64,'+(await fs.readFile(reference)).toString('base64')).replace('__ASSETS__',JSON.stringify(assets)).replace('__CLIENT__',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await fs.writeFile(out,html);console.log('Saved self-contained rounded-bloom comparison.');
