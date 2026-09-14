import {clamp,nearestPoint} from './design.mjs';
import {finishFor} from './bake-finishes.mjs';
import {crumbSeedParts} from './crumb-seed.mjs';
import {CRUMB_MATERIAL} from './crumb-material.mjs';

// Two nearest *different* incisions per texel allow openings to merge without
// drawing a perimeter at their intersection. Fields carry distance and depth,
// not a painted dark line. The GPU displaces and lights the loaf surface.
export function buildCutFields(cuts,size=448){
 const length=size*size,fields=Array.from({length:4},()=>new Float32Array(length*4));
 const ids=[new Int16Array(length).fill(-1),new Int16Array(length).fill(-1)];
 const metric=[new Float32Array(length).fill(1e9),new Float32Array(length).fill(1e9)];
 for(let j=0;j<length;j++){fields[0][j*4]=fields[2][j*4]=4}
 const put=(slot,k,pid,m,d,depth,lens,total,nx,ny,kind)=>{const o=k*4;ids[slot][k]=pid;metric[slot][k]=m;fields[slot*2].set([d,depth,lens,total],o);fields[slot*2+1].set([nx,ny,kind,pid*.731],o)};
 for(let pid=0;pid<cuts.length;pid++){
  const path=cuts[pid],pts=simplify(path.points);if(pts.length<2)continue;
  const cumulative=[0];for(let i=1;i<pts.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
  const total=cumulative.at(-1);if(total<.015)continue;const kind=path.kind==='expansion'?1:0;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y,seg=Math.hypot(dx,dy);if(seg<1e-5)continue;
   const nx=-dy/seg,ny=dx/seg,maxDepth=Math.max(a.d||.3,b.d||.3);
   const radius=kind?(.10+maxDepth*.32)*Math.min(1,total/1.65)+.12:(.012+maxDepth*.07)+.12;
   const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-radius+1)*size/2)),x1=Math.min(size-1,Math.ceil((Math.max(a.x,b.x)+radius+1)*size/2));
   const y0=Math.max(0,Math.floor((Math.min(a.y,b.y)-radius+1)*size/2)),y1=Math.min(size-1,Math.ceil((Math.max(a.y,b.y)+radius+1)*size/2));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const px=(x+.5)*2/size-1,py=(y+.5)*2/size-1,hit=nearestPoint({x:px,y:py},a,b),t=(cumulative[i-1]+hit.t*seg)/total;
    const lens=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.91);if(lens<.001)continue;
    const depth=(a.d||.3)*(1-hit.t)+(b.d||.3)*hit.t;
    const width=(kind?(.097+depth*.30)*Math.min(1,total/1.65):(.012+depth*.07)*Math.min(1,total/.35))*lens;
    const m=hit.distance/Math.max(.003,width),k=y*size+x;if(m>3.5)continue;
    const d=hit.distance*((px-hit.x)*nx+(py-hit.y)*ny<0?-1:1);
    if(ids[0][k]===pid){if(m<metric[0][k])put(0,k,pid,m,d,depth,lens,total,nx,ny,kind);continue}
    if(m<metric[0][k]){
     if(ids[0][k]!==pid){ids[1][k]=ids[0][k];metric[1][k]=metric[0][k];fields[2].set(fields[0].subarray(k*4,k*4+4),k*4);fields[3].set(fields[1].subarray(k*4,k*4+4),k*4)}
     put(0,k,pid,m,d,depth,lens,total,nx,ny,kind);
    }else if(m<metric[1][k]||ids[1][k]===pid&&m<metric[1][k])put(1,k,pid,m,d,depth,lens,total,nx,ny,kind);
   }
  }
 }
 return{fields,size};
}
function simplify(points){
 if(points.length<3)return points;const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
 while(stack.length){const [first,last]=stack.pop();let highest=1,index=-1;for(let i=first+1;i<last;i++){const h=nearestPoint(points[i],points[first],points[last]),expected=(points[first].d||.3)*(1-h.t)+(points[last].d||.3)*h.t,score=Math.max(h.distance/.0035,Math.abs((points[i].d||.3)-expected)/.035);if(score>highest){highest=score;index=i}}if(index>=0){keep.add(index);stack.push([first,index],[index,last])}}
 return [...keep].sort((a,b)=>a-b).map(i=>points[i]);
}

const geometry=`
precision highp float;
precision highp sampler2D;
uniform sampler2D uA;uniform sampler2D uB;uniform sampler2D uC;uniform sampler2D uD;
uniform sampler2D uMarks;uniform float uBake;uniform float uBaseFlour;
uniform vec2 uShape;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec4 legacyProfile(vec4 a,vec4 b){
 float d=a.y,lens=a.z,len=a.w,kind=b.z;
 float raw=mix((.003+d*.015)*min(1.,len/.35),(.007+d*.10)*min(1.,len/1.65),kind);
 float baked=mix((.012+d*.07)*min(1.,len/.35),(.097+d*.30)*min(1.,len/1.65),kind);
 float width=max(.00001,mix(raw,baked,uBake)*lens),q=abs(a.x)/width;
 float ear=(.008+d*.012+uBake*(.027+d*.045))*lens*mix(.18,1.,kind);
 float lift=a.x>0.?ear:ear*.13;
 float drop=mix(.027+d*.15,.027+d*.045,uBake)*lens*mix(.38,1.,kind);
 float wall=pow(min(q,1.),3.1),inside=1.-step(1.,q);
 float reach=1.-smoothstep(.035,.10,max(0.,abs(a.x)-baked*lens));
 float delta=inside*(-drop*(1.-wall)+lift*wall+uBake*.022*(1.-q*q)*lens)+(1.-inside)*lift*exp(-(abs(a.x)-width)/(.048+uBake*.08))*reach;
 return vec4(delta,inside,exp(-abs(abs(a.x)-width)/(.023+uBake*.025))*lens*reach,width);
}
// Opened skin follows the crown; only a shallow torn crust edge rises above it.
vec2 bakedParts(vec4 a,vec4 b){
 float d=a.y,lens=a.z,len=a.w,kind=b.z;
 float width=max(.00001,mix((.012+d*.07)*min(1.,len/.35),(.097+d*.30)*min(1.,len/1.65),kind)*lens);
 float signedQ=a.x/width,q=abs(signedQ),scale=lens*mix(.22,1.,kind);
 float dome=(.003+.008*d)*scale*pow(max(0.,1.-q*q),2.);
 float ear=(.002+.006*d)*scale;
 float reach=1.-smoothstep(.035,.10,max(0.,abs(a.x)-width));
 float rim=ear*(exp(-pow((signedQ-.94)/.58,2.))+.10*exp(-pow((signedQ+.98)/.32,2.)))*reach;
 return vec2(dome,rim);
}
vec4 profile(vec4 a,vec4 b){
 vec4 g=legacyProfile(a,b);if(uBake<=0.)return g;
 vec2 baked=bakedParts(a,b);g.x=mix(g.x,baked.x+baked.y,smoothstep(0.,1.,uBake));return g;
}
float interiorWeight(vec4 a,vec4 g){return 1.-smoothstep(.78,1.02,abs(a.x)/max(g.w,.00001));}
void readField(sampler2D fa,sampler2D fb,vec2 uv,out vec4 a,out vec4 b){
 vec2 size=vec2(textureSize(fa,0)),p=uv*size-.5,f=fract(p),base=(floor(p)+.5)/size,stepUV=1./size;
 vec4 b00=texture(fb,base),b10=texture(fb,base+vec2(stepUV.x,0)),b01=texture(fb,base+vec2(0,stepUV.y)),b11=texture(fb,base+stepUV);
 if(b00.w==b10.w&&b00.w==b01.w&&b00.w==b11.w){a=mix(mix(texture(fa,base),texture(fa,base+vec2(stepUV.x,0)),f.x),mix(texture(fa,base+vec2(0,stepUV.y)),texture(fa,base+stepUV),f.x),f.y);b=mix(mix(b00,b10,f.x),mix(b01,b11,f.x),f.y);}
 else{a=texture(fa,uv);b=texture(fb,uv);}
}
void incision(vec2 uv,out vec4 a,out vec4 b,out vec4 g){
 vec4 a0,b0,a1,b1;readField(uA,uB,uv,a0,b0);readField(uC,uD,uv,a1,b1);
 vec4 g0=profile(a0,b0),g1=profile(a1,b1);
 if(uBake<=0.){
  bool use1=(g1.y>g0.y)||(g1.y==g0.y&&g1.y>.5&&g1.x<g0.x)||(g1.y<.5&&g0.y<.5&&g1.x>g0.x);
  a=use1?a1:a0;b=use1?b1:b0;g=use1?g1:g0;return;
 }
 float t=smoothstep(0.,1.,uBake),cover0=interiorWeight(a0,g0),cover1=interiorWeight(a1,g1);
 g0.x-=t*bakedParts(a0,b0).y*cover1;g1.x-=t*bakedParts(a1,b1).y*cover0;
 g0.z*=1.-t*cover1;g1.z*=1.-t*cover0;
 bool use1=(g1.y>g0.y)||(g1.y==g0.y&&g1.x>g0.x);
 a=use1?a1:a0;b=use1?b1:b0;g=use1?g1:g0;
}

float crown(vec2 p){return .045+(.52+uBake*.13)*pow(max(0.,1.-dot(p,p)),.48);}
vec3 surface(vec2 uv){vec2 p=uv*2.-1.;vec4 a,b,g;incision(uv,a,b,g);float marks=texture(uMarks,uv).g;
 return vec3(p.x*uShape.x*(1.+uBake*.085),crown(p)+g.x-.006*marks*(1.-uBake*.9),p.y*uShape.y*(1.+uBake*.09));}
`;
const vertex=`#version 300 es
${geometry}
in vec2 aUV;uniform vec2 uSize;uniform float uScale;uniform float uRotation;uniform float uElevation;uniform vec2 uPan;
out vec2 vUV;out vec3 vWorld;out vec3 vNormal;
void main(){vUV=aUV;vWorld=surface(aUV);vec3 du=surface(aUV+vec2(.002,0))-surface(aUV-vec2(.002,0)),dv=surface(aUV+vec2(0,.002))-surface(aUV-vec2(0,.002));vNormal=normalize(cross(dv,du));float c=cos(uRotation),s=sin(uRotation),se=sin(uElevation),ce=cos(uElevation);float x=vWorld.x*c+vWorld.z*s,z=vWorld.z*c-vWorld.x*s;vec2 pixel=vec2(uSize.x*.5,uSize.y*.59)+uPan+vec2(x,z*se-vWorld.y*ce)*uScale;float dep=vWorld.y*se+z*ce;gl_Position=vec4(pixel.x/uSize.x*2.-1.,1.-pixel.y/uSize.y*2.,-dep*.3,1.);}
`;
const fragment=`#version 300 es
${geometry}
uniform sampler2D uRaw;uniform sampler2D uCrust;uniform sampler2D uCrumb;uniform sampler2D uStencil;
uniform float uSheet;uniform float uExposure;
uniform vec3 uFinishTint;uniform vec4 uFinishParams;uniform vec2 uFinishOffset;
uniform vec2 uCrumbSeed;uniform float uRotation;uniform float uElevation;
in vec2 vUV;in vec3 vWorld;in vec3 vNormal;out vec4 outColor;
vec3 scatter(vec2 uv,vec2 tile){float h=hash(tile),a=h*6.283;mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));return texture(uCrumb,rot*uv+vec2(hash(tile+vec2(71,0)),hash(tile+vec2(0,93)))*5.).rgb;}
vec3 crumbTexture(vec2 uv){vec2 t=floor(uv),f=smoothstep(0.,1.,fract(uv));return clamp((mix(mix(scatter(uv,t),scatter(uv,t+vec2(1,0)),f.x),mix(scatter(uv,t+vec2(0,1)),scatter(uv,t+1.),f.x),f.y)-.60)*1.22+.60,0.,1.);}
// Exposure history: caramelized exposed lip, gold transition, sheltered fold.
// Signed distance keeps this asymmetric; no dark ring is painted around a cut.
vec3 heatBrowning(vec3 photographic,vec4 a,vec4 b,vec4 g,out float coverage){
 float q=a.x/max(g.w,.00001);
 vec2 seed=vec2(b.w,b.w*1.71)+uFinishOffset*17.;float variation=hash(seed);
 float along=dot(vUV-.5,vec2(-b.y,b.x));
 float torn=.08*(nnoise(vUV*65.+seed)-.5)+.035*(nnoise(vUV*170.+seed)-.5);
 float tilt=(variation-.5)*.18*sin(along*13.+variation*6.283);
 float x=q+torn+tilt;
 float shelter=smoothstep(-.65,.75,x)*(1.-smoothstep(.87,1.35,x));
 float visibleLip=smoothstep(.02,.18,g.z);
 float exposed=smoothstep(.58,1.04,x)*(1.-smoothstep(1.14,1.48,x))*visibleLip;
 float early=.13*(1.-smoothstep(-.85,0.,x));
 float heat=clamp(.64-.43*shelter+exposed*mix(.25,.36,variation)+uFinishParams.x*.18+(nnoise(vUV*32.+seed)-.5)*.12,0.,1.);
 vec3 pale=vec3(.92,.84,.68),gold=vec3(.77,.59,.37),amber=vec3(.55,.33,.18),mahogany=vec3(.30,.16,.085);
 vec3 tone=mix(pale,gold,smoothstep(.14,.43,heat));
 tone=mix(tone,amber,smoothstep(.43,.69,heat));
 tone=mix(tone,mahogany,smoothstep(.69,.98,heat));
 float grain=dot(photographic,vec3(.299,.587,.114));
 tone*=clamp(.68+grain*.50,.77,1.14)*mix(vec3(1.),uFinishTint,.35);
 float opening=1.-smoothstep(.73,1.18,abs(q)+torn*2.8);
 float lip=smoothstep(.72,.94,q)*(1.-smoothstep(1.17,1.49,q+torn))*visibleLip;
 coverage=max(opening,lip)*smoothstep(.015,.14,a.z);
 return clamp(tone,0.,1.);
}
// Merge exposure colors continuously where two openings share exposed bread.
vec3 mergedBrowning(vec3 photographic,vec3 chosen){
 vec4 a0,b0,a1,b1;readField(uA,uB,vUV,a0,b0);readField(uC,uD,vUV,a1,b1);
 if(a0.z<.001||a1.z<.001)return chosen;
 vec4 f0=profile(a0,b0),f1=profile(a1,b1);
 float p0=1.-smoothstep(.08,1.06,abs(a0.x)/max(f0.w,.00001));
 float p1=1.-smoothstep(.08,1.06,abs(a1.x)/max(f1.w,.00001));
 float overlap=smoothstep(0.,.32,min(p0,p1));if(overlap<=0.)return chosen;
 f0.z*=1.-interiorWeight(a1,f1);f1.z*=1.-interiorWeight(a0,f0);
 float ignored;vec3 c0=heatBrowning(photographic,a0,b0,f0,ignored),c1=heatBrowning(photographic,a1,b1,f1,ignored);
 return mix(chosen,mix(c0,c1,p1/max(.00001,p0+p1)),overlap);
}
${CRUMB_MATERIAL}
void main(){float crumbPixel=max(length(dFdx(vUV*2.-1.)),length(dFdy(vUV*2.-1.)));vec2 p=vUV*2.-1.;float radial=length(p);if(radial>.998)discard;vec4 a,b,g;incision(vUV,a,b,g);
 float bakedWidth=mix((.012+a.y*.07)*min(1.,a.w/.35),(.097+a.y*.30)*min(1.,a.w/1.65),b.z)*a.z;
 float reach=1.-smoothstep(.035,.10,max(0.,abs(a.x)-bakedWidth));
 vec2 skinUV=vUV-b.xy*sign(a.x)*g.w*.25*exp(-max(0.,abs(a.x)-g.w)/.12)*mix(1.-g.y,smoothstep(.65,1.35,abs(a.x)/max(g.w,.00001)),uBake)*reach;
 skinUV=mix(skinUV,vUV,uBake);
 float angle=uFinishParams.w;mat2 materialRotation=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
 vec2 crustUV=materialRotation*(skinUV-.5)*uFinishParams.z+.5+uFinishOffset;
 vec3 raw=texture(uRaw,skinUV*1.04).rgb,crust=texture(uCrust,crustUV).rgb;
 float mottling=(nnoise(crustUV*11.)-.5)*uFinishParams.y;
 crust=clamp(crust*uFinishTint*(1.-uFinishParams.x+mottling),.02,1.);
 float flour=texture(uMarks,skinUV).r;float edge=smoothstep(.69,.98,radial);
 float lum=(raw.r+raw.g+raw.b)/3.;float powder=clamp(smoothstep(.42,.78,lum)*uBaseFlour/.72*(1.-edge*.65)*(1.-g.z*.44*(1.-uBake))+flour,0.,1.);
 if(uBake>0.)powder=mix(powder,max(flour,powder*(.84+.26*nnoise(crustUV*16.))),uBake);
 vec3 rawSkin=mix(vec3(.80,.745,.635),raw,.35+uBaseFlour*.65);rawSkin=mix(rawSkin,vec3(.96,.941,.885)*(raw*.12+.88),flour*.95);
 vec3 color=mix(rawSkin,mix(crust,raw*vec3(1.,.99,.96),powder),uBake);
 vec3 skinColor=color;
 if(g.y>.5||(uBake>0.&&a.z>.001&&abs(a.x)<g.w*1.55)){
  vec3 innerRaw=mix(vec3(.88,.81,.66),texture(uRaw,vUV).rgb,.25);
  vec3 crumb=crumbTexture(vUV*vec2(8.2,6.9)+.13);
  vec3 toasted=mix(texture(uCrust,crustUV*4.3+.27).rgb,crumb,.76);
  toasted=clamp(toasted*mix(vec3(1.),uFinishTint,.45)*(1.07-uFinishParams.x*.25),0.,1.);
  if(g.y>.5)color=mix(innerRaw,toasted,uBake);
  if(uBake>0.){vec4 detail=vec4(0.);if(abs(a.x)<g.w*1.06){detail=crumbStructure(a,b,g,crumbPixel);toasted=mix(toasted,clamp(toasted*.65+vec3(.24+detail.w*.22),.12,1.),uBake);}float coverage;vec3 browned=heatBrowning(toasted,a,b,g,coverage);browned=mergedBrowning(toasted,browned);browned*=1.-detail.x*smoothstep(.08,.65,uBake);browned+=detail.y*vec3(1.,.96,.86)+detail.z*vec3(.085,.07,.045);vec3 softColor=mix(skinColor,mix(innerRaw,browned,uBake),coverage);color=mix(color,softColor,smoothstep(.32,1.,uBake));}
 }
 vec3 normal=normalize(vNormal);if(normal.y<0.)normal=-normal;vec3 light=normalize(vec3(-.58,1.,-.34));float diffuse=max(0.,dot(normal,light));
 float occ=0.;if(g.y>.5){for(int i=1;i<=5;i++){float t=float(i)*.025;vec2 uv2=vUV+light.xz*t/(uShape*2.);occ+=.14*smoothstep(.004,.024,surface(uv2).y-vWorld.y-light.y*t);}}
 float lipZone=exp(-pow((a.x/max(g.w,.00001)-.92)/.32,2.));occ*=1.-uBake;
 float lighting=.57+.47*diffuse*(1.-occ);color*=lighting*uExposure;
 vec4 stencil=texture(uStencil,vUV);float sheet=uSheet*stencil.g*(1.-stencil.r)*.72;
 color=mix(color,vec3(.93,.88,.73),sheet);if(uSheet>.01&&stencil.r>.1)color=mix(color,color*vec3(.85,.94,.90),.08);
 // Color output disabled ONLY once baking has actually started (uBake>0.) -
 // raw dough still needs this shader's own color, since crust_* (bloom-
 // reveal.mjs's #crust-bg layer) and the rest of the bloom compositing don't
 // draw at all until baking/baked (see drawBloom()'s own gate in app.mjs),
 // so an unconditional disable left raw dough with nothing rendering it at
 // all. uBake is the same JS-tracked bake progress (this.bake, set via
 // gl.uniform1f(l.uBake,this.bake) in draw()) that project()/unproject()
 // already use for geometry - not a new uniform, just branching on the one
 // that already exists. Once baked (uBake>0.), the crust photo layer is the
 // loaf's real visible skin, so this shader outputs nothing.
 outColor=uBake>0. ? vec4(0.,0.,0.,0.) : vec4(color,1.);
}
`;

export class LoafRenderer{
 constructor(canvas,assets){
  this.canvas=canvas;this.assets=assets;this.view={rotation:-.20,elevation:57*Math.PI/180,zoom:1,panX:0,panY:0};this.design={shape:'round',baseFlour:.68};this.bake=0;this.sheet=0;
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});if(!gl)throw Error('This console needs WebGL 2. Try a current browser with hardware acceleration enabled.');this.gl=gl;
  const shader=(type,source)=>{const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));this.program=program;gl.useProgram(program);
  this.locations={};for(const n of ['uSize','uScale','uRotation','uElevation','uPan','uShape','uBake','uBaseFlour','uSheet','uExposure','uFinishTint','uFinishParams','uFinishOffset','uCrumbSeed'])this.locations[n]=gl.getUniformLocation(program,n);
  const n=384,uv=new Float32Array((n+1)**2*2),indices=new Uint32Array(n*n*6);let k=0;for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){uv[k++]=x/n;uv[k++]=y/n}k=0;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1;indices.set([a,b,d,a,d,c],k);k+=6}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);const at=gl.getAttribLocation(program,'aUV');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);this.count=indices.length;this.vao=vao;
  this.textures=[];['uA','uB','uC','uD','uMarks','uRaw','uCrust','uCrumb','uStencil'].forEach((name,i)=>{const texture=gl.createTexture();this.textures.push(texture);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i<4?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,i<4?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,i>=5&&i<=7?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,i>=5&&i<=7?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.uniform1i(gl.getUniformLocation(program,name),i);if(i>=4)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));});
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);this.updateCuts([]);
 }
 async load(){for(const [unit,key] of [[5,'raw'],[6,'baked'],[7,'crumb']]){const img=new Image();img.src=this.assets[key];await img.decode();const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.textures[unit]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)}this.draw()}
 upload(unit,source){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.textures[unit]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}
 updateCuts(cuts){this.setFields(buildCutFields(cuts))}
 setFields({fields,size}){const gl=this.gl;for(let i=0;i<4;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,size,size,0,gl.RGBA,gl.FLOAT,fields[i])}this.draw()}
 shape(){return this.design.shape==='oval'?[.80,1.26]:[1,1.08]}
 metrics(){const r=this.canvas.getBoundingClientRect();return{w:r.width,h:r.height,scale:Math.min(r.width/2.62,r.height/2.29)*this.view.zoom}}
 draw(){const gl=this.gl,r=this.metrics();if(!r.w||!r.h)return;const dpr=Math.min(devicePixelRatio||1,1.75),w=Math.round(r.w*dpr),h=Math.round(r.h*dpr);if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);gl.bindVertexArray(this.vao);const l=this.locations;gl.uniform2f(l.uSize,r.w,r.h);gl.uniform1f(l.uScale,r.scale);gl.uniform1f(l.uRotation,this.view.rotation);gl.uniform1f(l.uElevation,this.view.elevation);gl.uniform2f(l.uPan,this.view.panX,this.view.panY);gl.uniform2fv(l.uShape,this.shape());gl.uniform1f(l.uBake,this.bake);gl.uniform1f(l.uBaseFlour,this.design.baseFlour??.68);gl.uniform1f(l.uSheet,this.sheet);gl.uniform1f(l.uExposure,1);const finish=finishFor(this.design),seed=this.design.bakeSeed||0;gl.uniform2fv(l.uCrumbSeed,crumbSeedParts(this.design));gl.uniform3fv(l.uFinishTint,finish.tint);gl.uniform4f(l.uFinishParams,finish.toast,finish.mottle,finish.scale,((seed%997)/997)*Math.PI*2);gl.uniform2f(l.uFinishOffset,(seed%251)/251,((seed*31)%241)/241);gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_INT,0)}
 project(p){const {w,h,scale}=this.metrics(),v=this.view,[rx,rz]=this.shape(),grow=1+this.bake*.09,x=p.x*rx*grow,z=p.y*rz*grow,y=.045+(.52+this.bake*.13)*Math.pow(Math.max(0,1-p.x*p.x-p.y*p.y),.48),c=Math.cos(v.rotation),s=Math.sin(v.rotation);return{x:w*.5+v.panX+(x*c+z*s)*scale,y:h*.59+v.panY+((z*c-x*s)*Math.sin(v.elevation)-y*Math.cos(v.elevation))*scale}}
 unproject(p){const {w,h,scale}=this.metrics(),v=this.view,[rx,rz]=this.shape(),grow=1+this.bake*.09,xrot=(p.x-w*.5-v.panX)/scale,screenY=(p.y-h*.59-v.panY)/scale,c=Math.cos(v.rotation),s=Math.sin(v.rotation),se=Math.sin(v.elevation),ce=Math.cos(v.elevation);const pointAt=y=>{const zrot=(screenY+y*ce)/se;return{x:(xrot*c-zrot*s)/(rx*grow),y:(xrot*s+zrot*c)/(rz*grow)}};const f=y=>{const p=pointAt(y),rr=p.x*p.x+p.y*p.y;return rr>1?1:y-(.045+(.52+this.bake*.13)*Math.pow(1-rr,.48))};let top=.91;for(let y=.88;y>=0;y-=.025){if(f(y)<=0){let low=y,high=top;for(let i=0;i<16;i++){const mid=(low+high)/2;if(f(mid)>0)high=mid;else low=mid}return pointAt((low+high)/2)}top=y}return null}
}
export const SHADERS={vertex,fragment};
