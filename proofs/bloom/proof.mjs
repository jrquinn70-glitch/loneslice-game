import {LoafRenderer} from '../../public/renderer.mjs';
import {LoafRenderer as PreviousRenderer} from './legacy-renderer.mjs';
import {GUIDES} from '../../public/patterns.mjs';
import {BAKE_FINISHES} from '../../public/bake-finishes.mjs';
import {nextCrumbSeed} from '../../public/crumb-seed.mjs';
const $=id=>document.getElementById(id),assets=window.PROOF_ASSETS;
const renderers=[new PreviousRenderer($('before'),assets),new LoafRenderer($('after'),assets)];
let finish=0,crumbSeed=2947239287;
function updatePattern(){const cuts=structuredClone(GUIDES.find(g=>g.id===$('pattern').value).paths);for(const c of cuts)for(const p of c.points)p.d=c.kind==='expansion'?.78:.3;for(const r of renderers){r.design={shape:'round',cuts,baseFlour:.68,bakeStyle:finish,bakeSeed:0,crumbSeed};r.updateCuts(cuts)}draw()}
function draw(){for(const r of renderers){r.bake=+$('stage').value/100;r.design.bakeStyle=finish;r.design.crumbSeed=crumbSeed;r.view.rotation=+$('turn').value*Math.PI/180;r.view.elevation=+$('view').value*Math.PI/180;r.draw()}$('stage-label').textContent=+$('stage').value===0?'Raw dough':+$('stage').value===100?'Baked bloom':'Oven spring · '+$('stage').value+'%';$('finish-label').textContent=BAKE_FINISHES[finish].name;$('seed-label').textContent=String(crumbSeed)}
for(let i=0;i<10;i++){const button=document.createElement('button');button.textContent=(i+1)+'. '+BAKE_FINISHES[i].name;button.setAttribute('aria-pressed',String(i===0));button.onclick=()=>{finish=i;for(const [j,b]of [...$('finishes').children].entries())b.setAttribute('aria-pressed',String(j===i));$('stage').value=100;draw()};$('finishes').append(button)}
$('pattern').onchange=updatePattern;for(const id of ['stage','turn','view'])$(id).oninput=draw;
$('raw').onclick=()=>{$('stage').value=0;draw()};$('baked').onclick=()=>{$('stage').value=100;draw()};
$('new-crumb').onclick=()=>{crumbSeed=nextCrumbSeed(crumbSeed);draw()};
updatePattern();new ResizeObserver(draw).observe($('canvases'));
Promise.all(renderers.map(r=>r.load())).then(()=>{$('loading').hidden=true;draw()}).catch(e=>{$('loading').textContent=e.message});
