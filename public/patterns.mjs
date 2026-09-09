// Original practice geometry based on traditional, widely used scoring motifs.
// Reference articles are linked in the console's technique drawer.
export const TAU=Math.PI*2;
export const line=(x1,y1,x2,y2,kind='decorative')=>({kind,points:Array.from({length:25},(_,i)=>({x:x1+(x2-x1)*i/24,y:y1+(y2-y1)*i/24,d:kind==='expansion'?.7:.28}))});
export function curve(fn,kind='decorative',count=65){return{kind,points:Array.from({length:count},(_,i)=>({...fn(i/(count-1)),d:kind==='expansion'?.7:.28}))}}
export const arc=(cx,cy,r,a,b,kind='decorative')=>curve(t=>({x:cx+Math.cos(a+(b-a)*t)*r,y:cy+Math.sin(a+(b-a)*t)*r}),kind);
export function rotatePath(path,angle){const c=Math.cos(angle),s=Math.sin(angle);return{...path,points:path.points.map(p=>({...p,x:p.x*c-p.y*s,y:p.x*s+p.y*c}))}}
function wheat(x,top,bottom,width=.2){const paths=[curve(t=>({x:x+.035*Math.sin(t*Math.PI),y:top+(bottom-top)*t}))];for(let i=1;i<7;i++){const y=top+(bottom-top)*i/8;for(const side of [-1,1])paths.push(curve(t=>({x:x+side*width*t,y:y-.15*Math.sin(t*Math.PI/2)}),'decorative',17))}return paths}
function petals(n,r=.56){return Array.from({length:n},(_,i)=>rotatePath(curve(t=>({x:Math.sin(TAU*t)*.115,y:.06+r*Math.sin(Math.PI*t)})),i*TAU/n))}
const rows=[
 ['single','Signature ear','Essentials','Starter',[curve(t=>({x:-.14+.08*Math.sin(t*Math.PI),y:-.8+t*1.6}),'expansion')],'One confident opening. Slow through the middle; finish with a fine tip.'],
 ['crescent','Crescent','Essentials','Starter',[arc(-.12,0,.67,-1.22,1.22,'expansion')],'A sweeping expansion cut leaves a broad, quiet surface for flour decoration.'],
 ['cross','Baker’s cross','Essentials','Starter',[line(-.67,0,.67,0,'expansion'),line(0,-.67,0,.67,'expansion')],'Mark four sections with string, then score across the center.'],
 ['double','Overlapping slashes','Essentials','Starter',[line(-.24,-.76,.08,.12,'expansion'),line(-.04,-.14,.3,.75,'expansion')],'Two offset cuts overlap near the middle. Try this on a bâtard.'],
 ['triple','Three slashes','Essentials','Starter',[-.45,0,.45].map(y=>line(-.48,y+.15,.48,y-.15,'expansion')),'Three separated cuts share the expansion across the loaf.'],
 ['diamond','Diamond window','Geometric','Growing',[-1,1].flatMap(s=>[line(0,s*.64,.64,0,'expansion'),line(0,s*.64,-.64,0,'expansion')]),'Leave an uncut central window for a stencil.'],
 ['box','Box top','Geometric','Starter',[line(-.44,-.44,.44,-.44,'expansion'),line(.44,-.44,.44,.44,'expansion'),line(.44,.44,-.44,.44,'expansion'),line(-.44,.44,-.44,-.44,'expansion')],'Four separate cuts frame a panel. Keep the corners deliberate.'],
 ['spokes','Six-point bloom','Geometric','Growing',Array.from({length:6},(_,i)=>rotatePath(line(0,0,0,.73,'expansion'),i*TAU/6)),'Use string to divide the loaf evenly before scoring the spokes.'],
 ['windowpane','Windowpane','Geometric','Growing',[-.26,.26].flatMap(v=>[line(v,-.7,v,.7,'expansion'),line(-.7,v,.7,v,'expansion')]),'Four lines leave a small center square and eight surrounding sections.'],
 ['lattice','Diamond lattice','Geometric','Intricate',[-.6,-.3,0,.3,.6].flatMap(v=>[rotatePath(line(v,-.65,v,.65),Math.PI/4),rotatePath(line(v,-.65,v,.65),-Math.PI/4)]),'Fine, closely spaced decoration. Keep the cuts shallow.'],
 ['wheat','Wheat stalk','Botanical','Growing',wheat(0,-.7,.73,.22)],
 ['twin-wheat','Wheat & ear','Botanical','Growing',[curve(t=>({x:.03*Math.sin(t*Math.PI),y:-.8+t*1.6}),'expansion'),...wheat(-.43,-.54,.58,.12),...wheat(.43,-.54,.58,.12)],'A deep center opening with delicate wheat on both sides.'],
 ['fern','Fern frond','Botanical','Growing',[curve(t=>({x:-.2+.4*t,y:-.75+1.5*t})),...Array.from({length:8},(_,i)=>{const t=(i+1)/10,y=-.75+1.5*t,x=-.2+.4*t;return[-1,1].map(s=>curve(k=>({x:x+s*.27*k,y:y-.15*k-.05*Math.sin(k*Math.PI)})))}).flat()]],
 ['leaf','Leaf & veins','Botanical','Growing',[curve(t=>({x:.42*Math.sin(Math.PI*t),y:-.7+1.4*t})),curve(t=>({x:-.42*Math.sin(Math.PI*t),y:-.7+1.4*t})),line(0,-.6,0,.65),...[-.4,-.15,.1,.35].flatMap(y=>[-1,1].map(s=>line(0,y+.13,s*(.32-Math.abs(y)*.2),y-.1)))]],
 ['flower','Six-petal flower','Botanical','Growing',petals(6)],
 ['spiral','Open spiral','Geometric','Growing',[curve(t=>{const r=.1+t*.63,a=t*TAU*1.65;return{x:r*Math.cos(a),y:r*Math.sin(a)}})],'Turn the loaf as you follow the curve. Keep the spiral light.'],
 ['pinwheel','Pinwheel','Geometric','Intricate',Array.from({length:6},(_,i)=>rotatePath(curve(t=>({x:.2*Math.sin(Math.PI*t),y:.73*t}),'expansion'),i*TAU/6))],
 ['fan','Clamshell fan','Geometric','Growing',Array.from({length:7},(_,i)=>{const a=-Math.PI*.8+i*Math.PI*.6/6;return curve(t=>({x:Math.cos(a)*.98*t,y:.5+Math.sin(a)*1.13*t}))})],
 ['star','Eight-point star','Geometric','Intricate',[curve(t=>{const f=t*16,i=Math.floor(f),a=(i%16)*TAU/16,b=((i+1)%16)*TAU/16,r=i%2?.32:.73,r2=i%2?.73:.32,q=f-i;return{x:(1-q)*r*Math.sin(a)+q*r2*Math.sin(b),y:(1-q)*r*Math.cos(a)+q*r2*Math.cos(b)}},'decorative',129)]],
 ['wreath','Harvest wreath','Botanical','Intricate',[arc(0,0,.51,.15,TAU-.15),...Array.from({length:16},(_,i)=>{const a=i*TAU/16;return rotatePath(curve(t=>({x:.51+t*.18,y:-.02-.12*Math.sin(t*Math.PI/2)})),a)})],'A circular frame of small cuts. A stencil can sit inside the wreath.']
];
export const GUIDES=rows.map(([id,name,family,level,paths,tip])=>({id,name,family,level,paths:paths.map(p=>({...p,points:p.points.filter(q=>Math.hypot(q.x,q.y)<.94)})).filter(p=>p.points.length>1),tip:tip||'Use a light touch for the smaller details. Rotate the loaf to keep a comfortable blade angle.'}));
const heart=curve(t=>{const a=t*TAU;return{x:16*Math.sin(a)**3/28,y:-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/28}},'stencil');
export const STENCILS=[
 {id:'heart',name:'Baker’s heart',fills:[heart],paths:[]},
 {id:'wheat',name:'Wheat sheaf',fills:[],paths:wheat(0,-.65,.62,.22).map(p=>({...p,width:.065}))},
 {id:'flower',name:'Sunflower',fills:petals(10,.5),paths:[]},
 {id:'star',name:'Lone star',fills:[curve(t=>{const f=t*10,i=Math.floor(f),a=i*TAU/10,b=(i+1)*TAU/10,r=i%2?.25:.62,r2=i%2?.62:.25,q=f-i;return{x:(1-q)*r*Math.sin(a)+q*r2*Math.sin(b),y:-((1-q)*r*Math.cos(a)+q*r2*Math.cos(b))}},'stencil',101)],paths:[]},
 {id:'leaf',name:'Pressed leaf',fills:[curve(t=>({x:.27*Math.sin(TAU*t),y:.66*Math.cos(TAU*t)}),'stencil')],paths:[]},
 {id:'rays',name:'Morning sun',fills:[arc(0,0,.22,0,TAU,'stencil')],paths:Array.from({length:12},(_,i)=>({...rotatePath(line(0,.36,0,.65),i*TAU/12),width:.045}))},
 {id:'diamonds',name:'Diamond dust',fills:Array.from({length:9},(_,i)=>{const x=(i%3-1)*.35,y=(Math.floor(i/3)-1)*.35;return{points:[{x,y:y-.13},{x:x+.13,y},{x,y:y+.13},{x:x-.13,y}]}}),paths:[]},
 {id:'laurel',name:'Laurel frame',fills:[],paths:GUIDES.find(p=>p.id==='wreath').paths.map(p=>({...p,width:.045}))},
 {id:'spiral',name:'Swirl',fills:[],paths:GUIDES.find(p=>p.id==='spiral').paths.map(p=>({...p,width:.06}))},
 {id:'petals',name:'Petal quartet',fills:petals(4,.53),paths:[]}
];
export const SOURCES=[
 {title:'Scoring patterns & retracing · King Arthur Baking',url:'https://www.kingarthurbaking.com/blog/2017/10/20/bread-scoring-techniques'},
 {title:'Decorative scores & string grids · King Arthur Baking',url:'https://www.kingarthurbaking.com/blog/2026/01/28/sourdough-designs'},
 {title:'Flour stencils · King Arthur Baking',url:'https://www.kingarthurbaking.com/blog/2016/08/10/artisan-bread-stenciling'}
];
