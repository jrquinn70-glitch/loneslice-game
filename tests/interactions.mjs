import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {JSDOM} from 'jsdom';
import {LoafRenderer} from '../public/renderer.mjs';
const require=createRequire(import.meta.url),native=require(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]}));
const html=await fs.readFile('.build/LoneSlice_Game_Console.html','utf8');
// Component/event tests with a stub GPU. Native GLSL is tested separately.
const dom=new JSDOM(html,{url:'https://console.test',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,errors=[];w.addEventListener('error',e=>errors.push(e.error));
const canvases=new WeakMap(),contexts=new WeakMap();
function backing(c){let v=canvases.get(c);if(!v){v=native.createCanvas(c.width||300,c.height||150);canvases.set(c,v)}if(v.width!==c.width)v.width=c.width;if(v.height!==c.height)v.height=c.height;return v}
const gl=new Proxy({COMPILE_STATUS:1,LINK_STATUS:2,getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>({})},{get:(t,k)=>k in t?t[k]:/^[A-Z_0-9]+$/.test(k)?1:()=>({})});
w.HTMLCanvasElement.prototype.getContext=function(type){if(type==='webgl2')return gl;if(contexts.has(this))return contexts.get(this);const c=this,ctx=backing(c).getContext('2d'),proxy=new Proxy(ctx,{get(t,k){backing(c);if(k==='drawImage')return (image,...args)=>t.drawImage(image instanceof w.HTMLCanvasElement?backing(image):image,...args);return typeof t[k]==='function'?t[k].bind(t):t[k]},set(t,k,v){t[k]=v;return true}});contexts.set(this,proxy);return proxy};
w.HTMLCanvasElement.prototype.toBlob=function(fn,type='image/png'){fn(new w.Blob([backing(this).toBuffer(type)],{type}))};
w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({x:0,y:0,left:0,top:0,width:800,height:700,right:800,bottom:700});
w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
let exportedBlob;w.URL.createObjectURL=blob=>{exportedBlob=blob;return 'blob:console-test'};w.URL.revokeObjectURL=()=>{};
w.document.addEventListener('click',e=>{if(e.target.closest?.('a[download]'))e.preventDefault()});
w.Image=native.Image;
w.Worker=class{postMessage(data){queueMicrotask(()=>this.onmessage?.({data:{id:data.id,size:1,fields:Array.from({length:4},()=>new Float32Array(4))}}))}};
w.ResizeObserver=class{observe(){}};w.matchMedia=()=>({matches:true});
w.requestAnimationFrame=fn=>w.setTimeout(()=>fn(w.performance.now()+1000),0);
const scripts=[...w.document.querySelectorAll('script')];for(const s of scripts)w.eval(s.textContent);
const tick=()=>new Promise(r=>setTimeout(r,15));for(let i=0;i<200&&!w.document.getElementById('render-message').hidden;i++)await tick();
const $=id=>w.document.getElementById(id),click=id=>$(id).click(),tool=name=>w.document.querySelector(`[data-tool="${name}"]`).click(),mode=name=>w.document.querySelector(`[data-mode="${name}"]`).click();
assert.equal($('render-message').hidden,true);assert.equal($('guide-grid').children.length,20);assert.equal($('stencil-grid').children.length,10);
tool('guides');$('guide-grid').firstElementChild.click();click('edit-guide');assert.equal($('designer-controls').hidden,false);assert.equal($('bake-button').disabled,true);click('practice-template');assert.equal($('designer-controls').hidden,true);assert.equal($('guide-name').textContent,'My template');
tool('stencil');click('brush-flour');assert.equal($('base-flour').value,'4');click('place-stencil');assert.equal($('dust-stencil').disabled,false);click('dust-stencil');click('lift-stencil');assert.equal($('dust-stencil').disabled,true);assert.equal($('place-stencil').disabled,false);
await tick();click('bake-button');await tick();assert.equal($('loaf-state').textContent,'Baked loaf');assert.equal($('result-strip').hidden,false);click('compare-button');assert.equal($('loaf-state').textContent,'Raw comparison');click('return-button');assert.equal($('loaf-state').textContent,'Raw dough');
tool('string');click('press-string');assert.equal($('undo-button').disabled,false);click('undo-button');assert.equal($('redo-button').disabled,false);click('redo-button');
// Real two-pointer events take different endpoints, hold, and create one impression.
function pointer(type,id,x,y){const e=new w.Event(type);Object.assign(e,{pointerId:id,clientX:x,clientY:y});$('loaf').dispatchEvent(e)}
pointer('pointerdown',1,144,430);pointer('pointerdown',2,654,340);await new Promise(r=>setTimeout(r,730));pointer('pointerup',1,144,430);pointer('pointerup',2,654,340);assert.match($('toast').textContent,/String impression/);
mode('designer');assert.equal($('designer-controls').hidden,false);mode('arena');await tick();assert.equal($('arena').hidden,false);assert.match($('arena-status').textContent,/publish|preview/i);mode('bench');assert.equal($('workbench').hidden,false);assert.equal($('designer-controls').hidden,true);
tool('stencil');click('design-stencil');assert.equal($('design-layer').value,'stencil');assert.equal($('brush-field').hidden,false);click('practice-template');assert.equal($('designer-controls').hidden,true);
// Keyboard scoring and pointer cancel must remain undoable without malformed paths.
tool('score');$('loaf').focus();$('loaf').dispatchEvent(new w.KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));$('loaf').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));$('loaf').dispatchEvent(new w.KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));assert.equal($('undo-button').disabled,false);
pointer('pointerdown',3,400,330);pointer('pointermove',3,430,420);pointer('pointercancel',3,430,420);
click('help-button');assert.equal($('modal').open,true);assert.match($('modal-body').textContent,/negative|cutouts|stencil/i);click('close-modal');
await new Promise(r=>setTimeout(r,550));const draft=JSON.parse(w.sessionStorage.getItem('loneslice-console-draft'));assert.ok(draft.design.cuts.every(p=>p.points.length>=2));
assert.equal($('knife-products').children.length,2);assert.equal($('online-mode').checked,false);assert.equal($('connection-label').textContent,'Offline play');
$('online-mode').checked=true;$('online-mode').dispatchEvent(new w.Event('change'));assert.equal($('connection-label').textContent,'Online');$('online-mode').checked=false;$('online-mode').dispatchEvent(new w.Event('change'));assert.equal($('connection-label').textContent,'Offline play');
const external=$('knife-products').querySelector('a'),open=new w.MouseEvent('click',{bubbles:true,cancelable:true});external.dispatchEvent(open);assert.equal(open.defaultPrevented,true);
$('knife-products').querySelector('button').click();await new Promise(r=>setTimeout(r,150));assert.equal($('modal-title').textContent,'Make it yours');
const button=text=>[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent===text);assert(button('Add text'));button('Add text').click();const wording=$('modal-body').querySelector('input[type=text]');wording.value='JOE Q';wording.dispatchEvent(new w.Event('change'));assert.match($('modal-body').querySelector('.engraving-layers').textContent,/JOE Q/);assert.match($('modal-body').textContent,/\+\$8\.00/);
const logo=native.createCanvas(100,100);logo.getContext('2d').fillRect(10,10,80,80);const png=logo.toBuffer('image/png'),file=new w.File([png],'logo.png',{type:'image/png'});file.arrayBuffer=async()=>png.buffer.slice(png.byteOffset,png.byteOffset+png.byteLength);const upload=$('modal-body').querySelector('input[type=file]');Object.defineProperty(upload,'files',{value:[file],configurable:true});upload.dispatchEvent(new w.Event('change'));await new Promise(r=>setTimeout(r,150));assert.match($('modal-body').querySelector('.engraving-layers').textContent,/PNG logo/);button('Remove artwork').click();assert.doesNotMatch($('modal-body').querySelector('.engraving-layers').textContent,/PNG logo/);button('Undo').click();assert.match($('modal-body').querySelector('.engraving-layers').textContent,/PNG logo/);click('close-modal');
// Exercise the actual pointer handlers: four diamond edges share endpoints,
// close parallel incisions stay separate, and deliberate retracing preserves the preset depth.
click('new-button');[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent==='Fresh loaf').click();
const projection=Object.create(LoafRenderer.prototype);projection.design={shape:'round'};projection.bake=0;projection.view={rotation:-.20,elevation:57*Math.PI/180,zoom:1,panX:0,panY:0};projection.metrics=()=>({w:800,h:700,scale:Math.min(800/2.94,700/2.57)});
function drawSegment(a,b){const start=projection.project(a);pointer('pointerdown',44,start.x,start.y);for(let i=1;i<=8;i++){const t=i/8,p=projection.project({x:a.x*(1-t)+b.x*t,y:a.y*(1-t)+b.y*t});pointer('pointermove',44,p.x,p.y)}const end=projection.project(b);pointer('pointerup',44,end.x,end.y)}
const corners=[{x:0,y:-.35},{x:.22,y:0},{x:0,y:.35},{x:-.22,y:0}];for(let i=0;i<4;i++)drawSegment(corners[i],corners[(i+1)%4]);
drawSegment({x:-.4,y:-.60},{x:.4,y:-.60});drawSegment({x:-.4,y:-.588},{x:.4,y:-.588});
await new Promise(r=>setTimeout(r,560));const closeCuts=JSON.parse(w.sessionStorage.getItem('loneslice-console-draft')).design;assert.equal(closeCuts.cuts.length,6);
drawSegment(corners[0],corners[1]);await new Promise(r=>setTimeout(r,560));const deepened=JSON.parse(w.sessionStorage.getItem('loneslice-console-draft')).design;assert.equal(deepened.cuts.length,6);assert.deepEqual(deepened.cuts,closeCuts.cuts);
$('pass-behavior').value='new';drawSegment(corners[0],corners[1]);await new Promise(r=>setTimeout(r,560));assert.equal(JSON.parse(w.sessionStorage.getItem('loneslice-console-draft')).design.cuts.length,7);
// The ideal bake, comparison, re-open and repeat preserve baked identity.
const draftDesign=()=>JSON.parse(w.sessionStorage.getItem('loneslice-console-draft')).design;
click('bake-button');await new Promise(r=>setTimeout(r,560));const bakedSeed=draftDesign().crumbSeed;assert(Number.isInteger(bakedSeed));
click('compare-button');click('compare-button');click('save-design-button');await tick();
$('modal-body').querySelector('input').value='Crumb identity';$('modal-body').querySelector('button').click();
const exported=await new Promise((resolve,reject)=>{const reader=new w.FileReader();reader.onload=()=>resolve(JSON.parse(reader.result));reader.onerror=reject;reader.readAsText(exportedBlob)});
assert.equal(exported.design.crumbSeed,bakedSeed);
await new Promise(r=>setTimeout(r,560));assert.equal(draftDesign().crumbSeed,bakedSeed);
click('return-button');click('bake-button');await new Promise(r=>setTimeout(r,560));assert.equal(draftDesign().crumbSeed,bakedSeed);
click('return-button');const imported=new w.File([JSON.stringify(exported)],'my-loaf.json',{type:'application/json'});imported.text=async()=>JSON.stringify(exported);
Object.defineProperty($('import-file'),'files',{value:[imported],configurable:true});$('import-file').dispatchEvent(new w.Event('change'));
await new Promise(r=>setTimeout(r,560));assert.deepEqual(draftDesign().cuts,exported.design.cuts);assert.equal($('loaf-state').textContent,'Raw dough');
assert.deepEqual(errors,[]);dom.window.close();
console.log('PASS: game component events plus online/offline switching, offline link blocking, two actual product images, text and PNG engraving, engraving removal/undo, and $8 display. GPU and service covered separately.');
