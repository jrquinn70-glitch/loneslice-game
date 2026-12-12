import {clamp,nearestPoint} from './design.mjs';
import {finishFor} from './bake-finishes.mjs';
import {crumbSeedParts} from './crumb-seed.mjs';
import {bakeStages,loafGrowth,presetDepth,loafAxes,bloomHalfWidth,tipEnvelope,BAKE_PROFILE} from './ideal-bake.mjs';
import {CRUMB_MATERIAL} from './crumb-material.mjs';

// Two nearest *different* incisions per texel allow openings to merge without
// drawing a perimeter at their intersection. Fields carry distance and depth,
// not a painted dark line. The GPU displaces and lights the loaf surface.
export function buildCutFields(cuts,size=448,shape='round'){
 const length=size*size,fields=Array.from({length:4},()=>new Float32Array(length*4));
 const ids=[new Int16Array(length).fill(-1),new Int16Array(length).fill(-1)];
 const metric=[new Float32Array(length).fill(Infinity),new Float32Array(length).fill(Infinity)];
 for(let j=0;j<length;j++)fields[0][j*4]=fields[2][j*4]=4;
 const [sx,sz]=loafAxes(shape),step=2/size;
 const put=(slot,k,pid,m,d,half,lens,total,nx,ny,kind)=>{
  const o=k*4;ids[slot][k]=pid;metric[slot][k]=m;
  const a=fields[slot*2],b=fields[slot*2+1];
  a[o]=d;a[o+1]=half;a[o+2]=lens;a[o+3]=total;
  b[o]=nx;b[o+1]=ny;b[o+2]=kind;b[o+3]=(pid+1)*.731;
 };
 // Resolve the actual nearest point per path first, including tapered tips.
 // Otherwise a farther, wider part of the same stroke can protrude past a
 // pointed end or put a visible step across a curved cut.
 const nearest=new Float32Array(length),signed=new Float32Array(length),param=new Float32Array(length);
 const normalX=new Float32Array(length),normalY=new Float32Array(length),seen=new Int16Array(length).fill(-1),touched=new Int32Array(length);
 for(let pid=0;pid<cuts.length;pid++){
  const path=cuts[pid],pts=simplify(path.points.map(p=>({...p,d:presetDepth(path.kind)})));
  if(pts.length<2)continue;
  const cumulative=[0];
  for(let i=1;i<pts.length;i++)cumulative.push(cumulative[i-1]+Math.hypot((pts[i].x-pts[i-1].x)*sx,(pts[i].y-pts[i-1].y)*sz));
  const total=cumulative.at(-1);if(total<.015)continue;
  const kind=path.kind==='expansion'?1:0,half=bloomHalfWidth(total,path.kind),reach=half*1.55+.009;
  let count=0;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=(b.x-a.x)*sx,dy=(b.y-a.y)*sz,seg=Math.hypot(dx,dy);
   if(seg<1e-5)continue;
   const tx=dx/seg,ty=dy/seg,nx=-ty,ny=tx;
   const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-reach/sx+1)/step)),x1=Math.min(size-1,Math.ceil((Math.max(a.x,b.x)+reach/sx+1)/step));
   const y0=Math.max(0,Math.floor((Math.min(a.y,b.y)-reach/sz+1)/step)),y1=Math.min(size-1,Math.ceil((Math.max(a.y,b.y)+reach/sz+1)/step));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const vx=((x+.5)*step-1-a.x)*sx,vy=((y+.5)*step-1-a.y)*sz;
    const t=vx*tx+vy*ty,distAlong=Math.max(0,Math.min(seg,t)),offset=vx*nx+vy*ny;
    const d2=offset*offset+(t-distAlong)*(t-distAlong),k=y*size+x;
    if(d2>reach*reach||(seen[k]===pid&&d2>=nearest[k]))continue;
    if(seen[k]!==pid){seen[k]=pid;touched[count++]=k;}
    nearest[k]=d2;signed[k]=Math.sqrt(d2)*(offset<0?-1:1);
    param[k]=(cumulative[i-1]+distAlong)/total;normalX[k]=nx;normalY[k]=ny;
   }
  }
  for(let j=0;j<count;j++){
   const k=touched[j],lens=tipEnvelope(param[k]),w=half*lens,m=nearest[k];
   if(lens<.001||m>w*w*2.25)continue;
   const set=slot=>put(slot,k,pid,m,signed[k],half,lens,total,normalX[k],normalY[k],kind);
   if(m<metric[0][k]){
    ids[1][k]=ids[0][k];metric[1][k]=metric[0][k];fields[2].set(fields[0].subarray(k*4,k*4+4),k*4);fields[3].set(fields[1].subarray(k*4,k*4+4),k*4);
    set(0);
   }else if(m<metric[1][k])set(1);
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
uniform sampler2D uMarks;uniform float uRise;uniform float uBloom;uniform float uBrown;uniform float uBaseFlour;
uniform vec2 uShape;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// Separate three shapes: a sharp raw slit, the expanding porous crown,
 // and the folded skin at the sides. None is painted onto a crust photo.
float cutWidth(vec4 a,vec4 b,float bloom){
 float raw=min(a.y*.24,mix(.012,.025,b.z));
 return max(.00001,mix(raw,a.y,bloom)*a.z);
}
vec2 bakedParts(vec4 a,vec4 b){
 float w=cutWidth(a,b,uBloom),q=a.x/w,ab=abs(q),lens=a.z,kind=b.z;
 float sizeFactor=smoothstep(0.,mix(.33,1.05,kind),a.w);
 float dome=pow(max(0.,1.-q*q),mix(1.45,1.80,kind));
 float shoulder=exp(-pow((ab-.67)/.23,2.))*(1.-smoothstep(.86,1.06,ab));
 float flesh=(mix(${BAKE_PROFILE.decorativeCenterLift.toFixed(3)},${BAKE_PROFILE.expansionCenterLift.toFixed(3)},kind)*dome
   +mix(.022,.050,kind)*shoulder)*lens*sizeFactor;
 float paired=exp(-pow((ab-.88)/.29,2.));
 float flap=exp(-pow((q-.85)/.31,2.))+.32*exp(-pow((q+.90)/.26,2.));
 float skirts=1.-smoothstep(1.11,1.48,ab);
 float rim=mix(.078,.172,kind)*lens*sizeFactor*mix(paired,flap,kind)*skirts;
 return vec2(flesh,rim);
}
vec4 profile(vec4 a,vec4 b){
 float width=cutWidth(a,b,uBloom),q=abs(a.x)/width,lens=a.z,kind=b.z;
 float inside=1.-step(1.,q);
 float rawDepth=-mix(.024,.067,kind)*lens*pow(max(0.,1.-q*q),1.5);
 vec2 baked=bakedParts(a,b);
 return vec4(mix(rawDepth,baked.x+baked.y,uBloom),inside,exp(-pow((q-1.)/.19,2.))*lens,width);
}
// Inverse surface stretch: pull the original skin coordinates outward on
// both sides. The newly exposed middle is fresh dough, not stretched flour.
vec2 skinOffset(vec4 a,vec4 b,vec4 g){
 float d=abs(a.x),w=g.w;
 float shift=max(0.,w-cutWidth(a,b,0.))*.5;
 float fade=1.-smoothstep(w,w+.19,d);
 float join=smoothstep(w*.44,w,d);
 return (b.xy/uShape)*sign(a.x)*shift*fade*join;
}
vec2 skinUVAt(vec2 uv,vec4 a,vec4 b,vec4 g){return uv-skinOffset(a,b,g);}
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
 if(uBloom<=0.){
  bool use1=(g1.y>g0.y)||(g1.y==g0.y&&g1.y>.5&&g1.x<g0.x)||(g1.y<.5&&g0.y<.5&&g1.x>g0.x);
  a=use1?a1:a0;b=use1?b1:b0;g=use1?g1:g0;return;
 }
 float t=uBloom,cover0=interiorWeight(a0,g0),cover1=interiorWeight(a1,g1);
 g0.x-=t*bakedParts(a0,b0).y*cover1;g1.x-=t*bakedParts(a1,b1).y*cover0;
 g0.z*=1.-t*cover1;g1.z*=1.-t*cover0;
 bool use1=(g1.y>g0.y)||(g1.y==g0.y&&g1.x>g0.x);
 a=use1?a1:a0;b=use1?b1:b0;g=use1?g1:g0;
 if(g0.x>0.&&g1.x>0.)g.x=max(g0.x,g1.x);
}

float crown(vec2 p){return .045+(.52+uRise*${BAKE_PROFILE.crownRise.toFixed(3)})*pow(max(0.,1.-dot(p,p)),.48);}
vec3 surface(vec2 uv){vec2 p=uv*2.-1.;vec4 a,b,g;incision(uv,a,b,g);float marks=texture(uMarks,skinUVAt(uv,a,b,g)).g;
 return vec3(p.x*uShape.x,crown(p)+g.x*(1.-smoothstep(.86,.996,length(p)))-.006*marks*(1.-uBloom*.6)*(1.-g.y*uBloom),p.y*uShape.y);}
`;
const vertex=`#version 300 es
${geometry}
in vec2 aUV;uniform vec2 uSize;uniform float uScale;uniform float uRotation;uniform float uElevation;uniform vec2 uPan;
out vec2 vUV;out vec3 vWorld;out vec3 vNormal;
void main(){vUV=aUV;vWorld=surface(aUV);vec3 du=surface(aUV+vec2(.002,0))-surface(aUV-vec2(.002,0)),dv=surface(aUV+vec2(0,.002))-surface(aUV-vec2(0,.002));vNormal=normalize(cross(dv,du));float c=cos(uRotation),s=sin(uRotation),se=sin(uElevation),ce=cos(uElevation);float x=vWorld.x*c+vWorld.z*s,z=vWorld.z*c-vWorld.x*s;vec2 pixel=vec2(uSize.x*.5,uSize.y*.54)+uPan+vec2(x,z*se-vWorld.y*ce)*uScale;float dep=vWorld.y*se+z*ce;gl_Position=vec4(pixel.x/uSize.x*2.-1.,1.-pixel.y/uSize.y*2.,-dep*.3,1.);}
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
${CRUMB_MATERIAL}
void main(){float crumbPixel=max(length(dFdx(vUV*2.-1.)),length(dFdy(vUV*2.-1.)));vec2 p=vUV*2.-1.;float radial=length(p);if(radial>.998)discard;vec4 a,b,g;incision(vUV,a,b,g);
 vec2 skinUV=skinUVAt(vUV,a,b,g);
 float angle=uFinishParams.w;mat2 materialRotation=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
 vec2 crustUV=materialRotation*(skinUV-.5)*uFinishParams.z+.5+uFinishOffset;
 vec3 raw=texture(uRaw,skinUV*1.04).rgb,crust=texture(uCrust,crustUV).rgb;
 float mottling=(nnoise(crustUV*11.)-.5)*uFinishParams.y;
 crust=clamp(crust*uFinishTint*(1.-uFinishParams.x+mottling),.02,1.);
 float flour=texture(uMarks,skinUV).r;float edge=smoothstep(.69,.98,radial);
 float lum=(raw.r+raw.g+raw.b)/3.;float powder=clamp(smoothstep(.42,.78,lum)*uBaseFlour/.72*(1.-edge*.65)*(1.-g.z*.44*(1.-uBloom))+flour,0.,1.);
 if(uBloom>0.)powder=mix(powder,max(flour,powder*(.84+.26*nnoise(crustUV*16.))),uBloom);
 vec3 rawSkin=mix(vec3(.80,.745,.635),raw,.35+uBaseFlour*.65);rawSkin=mix(rawSkin,vec3(.96,.941,.885)*(raw*.12+.88),flour*.95);
 vec3 color=mix(rawSkin,mix(crust,raw*vec3(1.,.99,.96),powder),uBrown);
 vec3 skinColor=color;
 if(g.y>.5||(uBloom>0.&&a.z>.001&&abs(a.x)<g.w*1.55)){
  vec3 innerRaw=mix(vec3(.88,.81,.66),texture(uRaw,vUV).rgb,.25);
  vec3 crumb=crumbTexture(vUV*vec2(8.2,6.9)+.13);
  vec3 toasted=mix(texture(uCrust,crustUV*4.3+.27).rgb,crumb,.76);
  toasted=clamp(toasted*mix(vec3(1.),uFinishTint,.45)*(1.07-uFinishParams.x*.25),0.,1.);
  if(uBloom<=0.&&g.y>.5)color=innerRaw;
  if(uBloom>0.){
   vec4 detail=crumbStructure(a,b,g,crumbPixel);
   float q=abs(a.x)/max(g.w,.00001);
   float blend=(1.-smoothstep(.89,1.035,q))*smoothstep(.004,.082,a.z);
   vec3 fresh=mix(vec3(.91,.83,.68),toasted,.35);
   vec3 gold=mix(vec3(.87,.74,.54),toasted,.51);
   vec3 bread=mix(fresh,gold,uBrown*(.35+.65*smoothstep(.43,1.,q)));
   float folded=exp(-pow((a.x/max(g.w,.00001)-.73)/.135,2.));
   bread*=1.-(.10+.12*b.z)*folded*uBloom;
   bread+=vec3(.075,.046,.013)*exp(-pow((q-.59)/.15,2.))*uBloom;
   bread*=1.-detail.x*.72*uBloom;
   bread+=detail.y*vec3(.5,.45,.36)*uBloom;
   // No closed dark seam and no abrupt whole-loaf photo swap.
   color=mix(skinColor,mix(innerRaw,bread,uBloom),blend);
  }
 }
 vec3 normal=normalize(vNormal);if(normal.y<0.)normal=-normal;vec3 light=normalize(vec3(-.58,1.,-.34));float diffuse=max(0.,dot(normal,light));
 float occ=0.;if(g.y>.5){for(int i=1;i<=5;i++){float t=float(i)*.025;vec2 uv2=vUV+light.xz*t/(uShape*2.);occ+=.14*smoothstep(.004,.024,surface(uv2).y-vWorld.y-light.y*t);}}
 occ*=1.-uBloom;
 float lighting=.49+.56*diffuse*(1.-occ);color*=lighting*uExposure;
 vec4 stencil=texture(uStencil,vUV);float sheet=uSheet*stencil.g*(1.-stencil.r)*.72;
 color=mix(color,vec3(.93,.88,.73),sheet);if(uSheet>.01&&stencil.r>.1)color=mix(color,color*vec3(.85,.94,.90),.08);
 outColor=vec4(color,1.);
}
`;

export class LoafRenderer{
 constructor(canvas,assets){
  this.canvas=canvas;this.assets=assets;this.view={rotation:-.20,elevation:57*Math.PI/180,zoom:1,panX:0,panY:0};this.design={shape:'round',baseFlour:.68};this.bake=0;this.sheet=0;
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});if(!gl)throw Error('This console needs WebGL 2. Try a current browser with hardware acceleration enabled.');this.gl=gl;
  const shader=(type,source)=>{const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));this.program=program;gl.useProgram(program);
  this.locations={};for(const n of ['uSize','uScale','uRotation','uElevation','uPan','uShape','uRise','uBloom','uBrown','uBaseFlour','uSheet','uExposure','uFinishTint','uFinishParams','uFinishOffset','uCrumbSeed'])this.locations[n]=gl.getUniformLocation(program,n);
  const n=384,uv=new Float32Array((n+1)**2*2),indices=new Uint32Array(n*n*6);let k=0;for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){uv[k++]=x/n;uv[k++]=y/n}k=0;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1;indices.set([a,b,d,a,d,c],k);k+=6}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);const at=gl.getAttribLocation(program,'aUV');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);this.count=indices.length;this.vao=vao;
  this.textures=[];['uA','uB','uC','uD','uMarks','uRaw','uCrust','uCrumb','uStencil'].forEach((name,i)=>{const texture=gl.createTexture();this.textures.push(texture);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i<4?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,i<4?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,i>=5&&i<=7?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,i>=5&&i<=7?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE);gl.uniform1i(gl.getUniformLocation(program,name),i);if(i>=4)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));});
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);this.updateCuts([]);
 }
 async load(){for(const [unit,key] of [[5,'raw'],[6,'baked'],[7,'crumb']]){const img=new Image();img.src=this.assets[key];await img.decode();const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.textures[unit]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)}this.draw()}
 upload(unit,source){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.textures[unit]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}
 updateCuts(cuts){this.setFields(buildCutFields(cuts,448,this.design.shape))}
 setFields({fields,size}){const gl=this.gl;for(let i=0;i<4;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,size,size,0,gl.RGBA,gl.FLOAT,fields[i])}this.draw()}
 shape(){return loafAxes(this.design.shape)}
 metrics(){const r=this.canvas.getBoundingClientRect();return{w:r.width,h:r.height,scale:Math.min(r.width/2.94,r.height/(this.design.shape==='oval'?2.88:2.57))*this.view.zoom}}
 draw(){const gl=this.gl,r=this.metrics();if(!r.w||!r.h)return;const dpr=Math.min(devicePixelRatio||1,1.75),w=Math.round(r.w*dpr),h=Math.round(r.h*dpr);if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);gl.bindVertexArray(this.vao);const l=this.locations;gl.uniform2f(l.uSize,r.w,r.h);gl.uniform1f(l.uScale,r.scale);gl.uniform1f(l.uRotation,this.view.rotation);gl.uniform1f(l.uElevation,this.view.elevation);gl.uniform2f(l.uPan,this.view.panX,this.view.panY);gl.uniform2fv(l.uShape,this.shape());const {rise,bloom,brown}=bakeStages(this.bake);gl.uniform1f(l.uRise,rise);gl.uniform1f(l.uBloom,bloom);gl.uniform1f(l.uBrown,brown);gl.uniform1f(l.uBaseFlour,this.design.baseFlour??.68);gl.uniform1f(l.uSheet,this.sheet);gl.uniform1f(l.uExposure,1);const finish=finishFor(this.design),seed=this.design.bakeSeed||0;gl.uniform2fv(l.uCrumbSeed,crumbSeedParts(this.design));gl.uniform3fv(l.uFinishTint,finish.tint);gl.uniform4f(l.uFinishParams,finish.toast,finish.mottle,finish.scale,((seed%997)/997)*Math.PI*2);gl.uniform2f(l.uFinishOffset,(seed%251)/251,((seed*31)%241)/241);gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_INT,0)}
 project(p){const {w,h,scale}=this.metrics(),v=this.view,[rx,rz]=this.shape(),growth=loafGrowth(this.bake),x=p.x*rx*growth.x,z=p.y*rz*growth.z,y=.045+growth.height*Math.pow(Math.max(0,1-p.x*p.x-p.y*p.y),.48),c=Math.cos(v.rotation),s=Math.sin(v.rotation);return{x:w*.5+v.panX+(x*c+z*s)*scale,y:h*.54+v.panY+((z*c-x*s)*Math.sin(v.elevation)-y*Math.cos(v.elevation))*scale}}
 unproject(p){const {w,h,scale}=this.metrics(),v=this.view,[rx,rz]=this.shape(),growth=loafGrowth(this.bake),xrot=(p.x-w*.5-v.panX)/scale,screenY=(p.y-h*.54-v.panY)/scale,c=Math.cos(v.rotation),s=Math.sin(v.rotation),se=Math.sin(v.elevation),ce=Math.cos(v.elevation);const pointAt=y=>{const zrot=(screenY+y*ce)/se;return{x:(xrot*c-zrot*s)/(rx*growth.x),y:(xrot*s+zrot*c)/(rz*growth.z)}};const f=y=>{const p=pointAt(y),rr=p.x*p.x+p.y*p.y;return rr>1?1:y-(.045+growth.height*Math.pow(1-rr,.48))};let top=.91;for(let y=.88;y>=0;y-=.025){if(f(y)<=0){let low=y,high=top;for(let i=0;i<16;i++){const mid=(low+high)/2;if(f(mid)>0)high=mid;else low=mid}return pointAt((low+high)/2)}top=y}return null}
}
export const SHADERS={vertex,fragment};
