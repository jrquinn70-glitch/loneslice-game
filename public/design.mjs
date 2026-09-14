export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const clone=v=>JSON.parse(JSON.stringify(v));
export const blankDesign=()=>({version:1,shape:'round',cuts:[],strings:[],dust:[],templatePaths:[],baseFlour:.68});
export function nearestPoint(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l):0;return{x:a.x+dx*t,y:a.y+dy*t,t,distance:Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t)}}
export function hitCut(cuts,p,radius=.035){let best=null;cuts.forEach((cut,index)=>{for(let i=1;i<cut.points.length;i++){const hit=nearestPoint(p,cut.points[i-1],cut.points[i]);if(hit.distance<radius&&(!best||hit.distance<best.distance))best={...hit,index,segment:i-1}}});return best}
export function speedDepth(speed,kind,sensitivity=1){const d=clamp(1-speed/2.4,.12,.95)*sensitivity;return clamp(kind==='expansion'?.2+d*.65:.1+d*.25,.08,.98)}
export function retrace(cut,from,to,visited=new Set(),strength=.28){let changed=false;for(let i=0;i<cut.points.length;i++){const p=cut.points[i];if(!visited.has(i)&&nearestPoint(p,from,to).distance<.045){p.d=clamp((p.d||.25)+strength,.08,cut.kind==='expansion'?.98:.58);visited.add(i);changed=true}}return changed}
export function duplicateSymmetry(path,count,mirror=false){return Array.from({length:count},(_,i)=>{const a=i*Math.PI*2/count,c=Math.cos(a),s=Math.sin(a);return{...clone(path),points:path.points.map(p=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c,d:p.d}))}}).flatMap(p=>mirror?[p,{...clone(p),points:p.points.map(q=>({...q,x:-q.x}))}]:[p])}
export function sanitizeDesign(value){
 if(!value||value.version!==1)throw Error('This is not a Score & Bake design.');
 const v=blankDesign();v.shape=value.shape==='oval'?'oval':'round';v.baseFlour=clamp(Number(value.baseFlour)||0);
 if(Number.isInteger(value.bakeStyle)&&value.bakeStyle>=0&&value.bakeStyle<10)v.bakeStyle=value.bakeStyle;
 if(Number.isInteger(value.bakeSeed)&&value.bakeSeed>=0&&value.bakeSeed<=65535)v.bakeSeed=value.bakeSeed;
 if(Number.isInteger(value.crumbSeed)&&value.crumbSeed>=0&&value.crumbSeed<=4294967295)v.crumbSeed=value.crumbSeed;
 if(Number.isInteger(value.bloomSeed)&&value.bloomSeed>=0&&value.bloomSeed<=4294967295)v.bloomSeed=value.bloomSeed;
 let count=0;const paths=(input,max=180)=>{if(!Array.isArray(input)||input.length>max)throw Error('This design has too many paths.');return input.map(p=>{if(!Array.isArray(p.points)||p.points.length<2||p.points.length>500)throw Error('A path is invalid.');count+=p.points.length;if(count>9000)throw Error('This design is too complex.');return{kind:['expansion','decorative','stencil'].includes(p.kind)?p.kind:'decorative',width:clamp(Number(p.width)||.06,.015,.18),points:p.points.map(q=>{if(!Number.isFinite(q.x)||!Number.isFinite(q.y)||Math.abs(q.x)>1.2||Math.abs(q.y)>1.2)throw Error('A point is outside the design surface.');return{x:q.x,y:q.y,d:clamp(Number(q.d)||.3,.05,.98)}})}})};
 v.cuts=paths(value.cuts||[]);v.templatePaths=paths(value.templatePaths||[]);v.strings=paths(value.strings||[],40);
 if(!Array.isArray(value.dust)||value.dust.length>30)throw Error('Too many flour layers.');
 v.dust=value.dust.map(d=>({fills:paths(d.fills||[],40),paths:paths(d.paths||[],100),x:clamp(Number(d.x)||0,-1,1),y:clamp(Number(d.y)||0,-1,1),scale:clamp(Number(d.scale)||1,.2,1.5),rotation:Number.isFinite(d.rotation)?d.rotation%360:0,amount:clamp(Number(d.amount)||.7)}));return v;
}
export class History{constructor(limit=45){this.undoList=[];this.redoList=[];this.limit=limit}push(value){this.undoList.push(clone(value));this.undoList=this.undoList.slice(-this.limit);this.redoList=[]}undo(current){if(!this.undoList.length)return null;this.redoList.push(clone(current));return this.undoList.pop()}redo(current){if(!this.redoList.length)return null;this.undoList.push(clone(current));return this.redoList.pop()}}
