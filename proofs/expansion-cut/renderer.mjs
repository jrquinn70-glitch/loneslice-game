/* Isolated one-incision geometry proof. No stroke/outline rendering.
   Shared deterministic CPU triangle renderer for browser and Node exports. */
export const STAGES = [
  { id: 'raw', label: '01  RAW CUT', depth: .34, bake: 0 },
  { id: 'deeper', label: '02  RETRACED DEEPER', depth: .77, bake: 0 },
  { id: 'baked', label: '03  BAKED BLOOM', depth: .77, bake: 1 }
];
const clamp = (x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const normalize=(a)=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function noise(x,z){return Math.sin(x*61.7+Math.sin(z*43.3))*Math.cos(z*69.1+x*17.9)}
function random(x,z){const n=Math.sin(x*127.1+z*311.7)*43758.5453;return n-Math.floor(n)}
function softNoise(x,z){const ix=Math.floor(x),iz=Math.floor(z),fx=smooth(0,1,x-ix),fz=smooth(0,1,z-iz);return mix(mix(random(ix,iz),random(ix+1,iz),fx),mix(random(ix,iz+1),random(ix+1,iz+1),fx),fz)*2-1}
function mirror(v){v=((v%2)+2)%2;return v<1?v:2-v}
function tex(t,u,v){const x=mirror(u)*(t.width-1),y=mirror(v)*(t.height-1),ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,a=(iy*t.width+ix)*3,b=(iy*t.width+Math.min(ix+1,t.width-1))*3,c=(Math.min(iy+1,t.height-1)*t.width+ix)*3,d=(Math.min(iy+1,t.height-1)*t.width+Math.min(ix+1,t.width-1))*3;return[0,1,2].map(k=>mix(mix(t.data[a+k],t.data[b+k],fx),mix(t.data[c+k],t.data[d+k],fx),fy)/255)}
function scatteredTex(t,u,v){
  const ix=Math.floor(u),iy=Math.floor(v),fx=smooth(0,1,u-ix),fy=smooth(0,1,v-iy);
  const sample=(x,y)=>{const a=random(x,y)*6.283,c=Math.cos(a),s=Math.sin(a);return tex(t,u*c-v*s+random(x+71,y)*5,u*s+v*c+random(x,y+93)*5)};
  const a=sample(ix,iy),b=sample(ix+1,iy),c=sample(ix,iy+1),d=sample(ix+1,iy+1);
  return a.map((q,i)=>clamp((mix(mix(q,b[i],fx),mix(c[i],d[i],fx),fy)-.60)*1.22+.60));
}

export function cutProfile(z,depth,bake){
  const t=clamp((z+.9)/1.8),lens=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.91);
  const body=1+bake*.09;
  const center=-.10+.045*Math.sin(t*Math.PI*1.5)+.065*(t-.5);
  const speedDepth=depth*(.40+.60*Math.pow(Math.sin(Math.PI*t),.65));
  const width=(.008+speedDepth*.10+bake*(.09+speedDepth*.20))*lens;
  // Each bank has different low-amplitude variation, not a mirrored border.
  const left=width*(1+.018*softNoise(z*12,1.8)+bake*.010*softNoise(z*83,4.2));
  const right=width*(.91+.025*softNoise(z*14,6.7)+bake*.008*softNoise(z*71,8.1));
  return{t,lens,center:center*body,left:left*body,right:right*body,
    drop:mix(.027+depth*.15,.027+depth*.045,bake)*lens,
    ear:(.008+depth*.012+bake*(.027+depth*.045))*lens};
}

function makeMaterial(textures,depth,bake,rx,rz){
  return function material(x,z,interior,n=0,lip=0){
    const u=x/(rx*2)+.5,v=z/(rz*2)+.5;
    const a=tex(textures.raw,u*1.04,v*1.04);
    if(interior){
      const crumb=scatteredTex(textures.crumb,u*8.2+.13,v*6.9+.17);
      const crust=tex(textures.baked,u*4.3+.27,v*4.3+.08);
      const c=crust.map((q,i)=>mix(q,crumb[i],.76));
      const raw=[mix(.88,a[0],.25),mix(.81,a[1],.25),mix(.66,a[2],.25)];
      const brown=smooth(.76,.99,Math.abs(n))*.16;
      return raw.map((q,i)=>mix(q,c[i]*(1-brown*(i===2?.48:.25)),bake));
    }
    const b=tex(textures.baked,u*1.04,v*1.04);
    const lum=(a[0]+a[1]+a[2])/3;
    const side=smooth(.68,.99,Math.hypot(x/rx,z/rz));
    const flour=smooth(.42,.78,lum)*(.94-.44*lip)*(1-side*.65);
    const baked=b.map((q,i)=>mix(q,a[i]*[1,.99,.96][i],flour));
    return a.map((q,i)=>mix(q,baked[i],bake));
  };
}

function buildMesh(settings){
  const {depth,bake}=settings,rows=settings.detail||260,cols=Math.round(rows*.49),verts=[],triangles=[];
  const rx=(1+bake*.085),rz=(1.08+bake*.09),rise=.52+bake*.13;
  const surface=(x,z)=>.045+rise*Math.pow(Math.max(0,1-(x/rx)**2-(z/rz)**2),.48);
  const profileAt=z=>cutProfile(z,sampleDepth(settings.depthSamples,(z+.9)/1.8,depth),bake);
  const bump=(x,z)=>.0025*softNoise(x*12,z*12)+bake*.0015*softNoise(x*38,z*38);
  function addGrid(fn,nr,nc){
    const start=verts.length;
    for(let j=0;j<=nr;j++)for(let i=0;i<=nc;i++)verts.push(fn(i/nc,j/nr));
    // Smooth surface normals derived from geometry, including the raised bank.
    for(let j=0;j<=nr;j++)for(let i=0;i<=nc;i++){
      const k=start+j*(nc+1)+i,a=verts[start+j*(nc+1)+Math.max(0,i-1)].p,b=verts[start+j*(nc+1)+Math.min(nc,i+1)].p;
      const c=verts[start+Math.max(0,j-1)*(nc+1)+i].p,d=verts[start+Math.min(nr,j+1)*(nc+1)+i].p;
      const du=b.map((x,k)=>x-a[k]),dv=d.map((x,k)=>x-c[k]);
      let normal=normalize(cross(dv,du));if(normal[1]<0)normal=normal.map(v=>-v);verts[k].n=normal;
    }
    for(let j=0;j<nr;j++)for(let i=0;i<nc;i++){
      const a=start+j*(nc+1)+i,b=a+1,c=a+nc+1,d=c+1;
      triangles.push([a,b,d],[a,d,c]);
    }
  }
  for(const side of [-1,1])addGrid((s,t)=>{
    const z=(t*2-1)*rz,profile=profileAt(z/(1+bake*.09));
    const boundary=rx*Math.sqrt(Math.max(0,1-(z/rz)**2));
    const center=clamp(profile.center,-boundary,boundary);
    const cutEdge=clamp(center+(side===-1?-profile.left:profile.right),-boundary,boundary);
    // Texture coordinates remain attached to the original skin as it stretches.
    const original=mix(side*boundary,center,s),x=mix(side*boundary,cutEdge,s);
    const dist=Math.abs(x-cutEdge),lip=Math.exp(-dist/(.034+bake*.038))*profile.lens;
    const lift=(side===-1?profile.ear:profile.ear*.13)*Math.exp(-dist/(.048+bake*.08));
    const y=surface(x,z)+lift+bump(original,z);
    return{p:[x,y,z],uv:[original,z],lip,across:0,inside:false};
  },rows,cols);
  // The floor and two steep walls are one continuous recessed surface.
  addGrid((s,t)=>{
    const z=mix(-.9,.9,t)*(1+bake*.09),profile=profileAt(z/(1+bake*.09));
    const n=2*s-1,x=profile.center+(n<0?n*profile.left:n*profile.right);
    const wall=Math.pow(Math.abs(n),3.1),lift=n<0?profile.ear:profile.ear*.13;
    const puff=bake*.022*Math.sin(s*Math.PI)*profile.lens;
    const y=surface(x,z)-profile.drop*(1-wall)+lift*wall+bump(x,z)*.4+puff+bake*.004*softNoise(x*22,z*22)*(1-wall);
    return{p:[x,y,z],uv:[x,z],lip:0,across:n,inside:true};
  },rows,Math.round(cols*.7));
  return{verts,triangles,rx,rz,surface,profileAt};
}

export function sampleDepth(samples,t,fallback=.34){
  if(!samples?.length)return fallback;
  const x=clamp(t)*(samples.length-1),i=Math.floor(x);
  return mix(samples[i],samples[Math.min(i+1,samples.length-1)],smooth(0,1,x-i));
}

// A retrace changes only samples under the gesture, once per gesture.
// The same saved field drives raw separation and the later baked expansion.
export function deepenTrace(depths,from,to,guide,touched=new Set(),radius=22){
  const vx=to.x-from.x,vy=to.y-from.y,l2=vx*vx+vy*vy;
  if(l2<2)return false;
  let changed=false;
  for(let i=0;i<depths.length;i++){
    const p=guide[Math.round(i*(guide.length-1)/(depths.length-1))];
    const t=clamp(((p.x-from.x)*vx+(p.y-from.y)*vy)/l2);
    if(Math.hypot(p.x-from.x-t*vx,p.y-from.y-t*vy)<=radius&&!touched.has(i)){
      depths[i]=Math.min(.95,depths[i]+.43);touched.add(i);changed=true;
    }
  }
  return changed;
}

function rasterTriangle(a,b,c,width,height,callback){
  const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);if(Math.abs(area)<1e-8)return;
  const xmin=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),xmax=Math.min(width-1,Math.ceil(Math.max(a.x,b.x,c.x)));
  const ymin=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),ymax=Math.min(height-1,Math.ceil(Math.max(a.y,b.y,c.y)));
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
    const px=x+.5,py=y+.5;
    const wb=((px-a.x)*(c.y-a.y)-(py-a.y)*(c.x-a.x))/area;
    const wc=((b.x-a.x)*(py-a.y)-(b.y-a.y)*(px-a.x))/area,wa=1-wb-wc;
    if(wa>=-.00001&&wb>=-.00001&&wc>=-.00001)callback(x,y,wa,wb,wc);
  }
}

export function renderCut(textures,settings={}){
  const width=settings.width||840,height=settings.height||760;
  const depth=settings.depth??.77,bake=settings.bake??0,yaw=(settings.yaw??-12)*Math.PI/180,elevation=(settings.elevation??57)*Math.PI/180;
  const mesh=buildMesh({...settings,depth,bake}),{verts,triangles}=mesh;
  const material=makeMaterial(textures,depth,bake,mesh.rx,mesh.rz);
  const light=normalize([-.58,1,-.34]);
  const right=normalize(cross([0,1,0],light)),up=normalize(cross(light,right));
  const sw=600,sh=600,shadowScale=sw/3.1,shadow=new Float32Array(sw*sh);shadow.fill(-1e6);
  const lightPoints=verts.map(v=>({x:sw/2+dot(v.p,right)*shadowScale,y:sh/2-dot(v.p,up)*shadowScale,z:dot(v.p,light)}));
  for(const tri of triangles){const [a,b,c]=tri.map(i=>lightPoints[i]);rasterTriangle(a,b,c,sw,sh,(x,y,wa,wb,wc)=>{const z=wa*a.z+wb*b.z+wc*c.z,k=y*sw+x;if(z>shadow[k])shadow[k]=z})}
  const scale=Math.min(width/2.68,height/2.33),cy=height*.60,cos=Math.cos(yaw),sin=Math.sin(yaw),se=Math.sin(elevation),ce=Math.cos(elevation);
  const project=p=>{const x=p[0]*cos+p[2]*sin,z=p[2]*cos-p[0]*sin;return{x:width/2+x*scale,y:cy+(z*se-p[1]*ce)*scale,z:p[1]*se+z*ce}};
  const points=verts.map(v=>project(v.p));
  const pixels=new Uint8ClampedArray(width*height*4),zbuffer=new Float32Array(width*height);zbuffer.fill(-1e6);
  // Neutral background and soft grounded contact shadow; no outlined silhouette.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const dx=(x-width*.51)/(scale*1.04),dy=(y-cy)/(scale*.76),r=dx*dx+dy*dy;
    const shade=.20*Math.exp(-r*2.6)+.15*Math.exp(-r*r*4.8),grain=noise(x*.43,y*.43)*.8;
    const k=(y*width+x)*4;for(let c=0;c<3;c++)pixels[k+c]=[236,231,220][c]*(1-shade)+grain;pixels[k+3]=255;
  }
  for(const tri of triangles){
    const [ai,bi,ci]=tri,[a,b,c]=tri.map(i=>points[i]),[av,bv,cv]=tri.map(i=>verts[i]);
    const [al,bl,cl]=tri.map(i=>lightPoints[i]);
    rasterTriangle(a,b,c,width,height,(x,y,wa,wb,wc)=>{
      const z=wa*a.z+wb*b.z+wc*c.z,k=y*width+x;if(z<=zbuffer[k])return;zbuffer[k]=z;
      const nx=wa*av.n[0]+wb*bv.n[0]+wc*cv.n[0],ny=wa*av.n[1]+wb*bv.n[1]+wc*cv.n[1],nz=wa*av.n[2]+wb*bv.n[2]+wc*cv.n[2];
      const diffuse=Math.max(0,(nx*light[0]+ny*light[1]+nz*light[2])/Math.hypot(nx,ny,nz));
      const lx=wa*al.x+wb*bl.x+wc*cl.x,ly=wa*al.y+wb*bl.y+wc*cl.y,lz=wa*al.z+wb*bl.z+wc*cl.z;
      let occluded=0;for(const [ox,oy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
        const xx=Math.round(lx+ox),yy=Math.round(ly+oy);if(xx>=0&&xx<sw&&yy>=0&&yy<sh&&shadow[yy*sw+xx]>lz+.010)occluded++;
      }
      // One bank occludes direct light; warm ambient keeps the cavity readable.
      const lighting=.57+.47*diffuse*(1-occluded*.185);
      const color=material(wa*av.uv[0]+wb*bv.uv[0]+wc*cv.uv[0],wa*av.uv[1]+wb*bv.uv[1]+wc*cv.uv[1],av.inside,wa*av.across+wb*bv.across+wc*cv.across,wa*av.lip+wb*bv.lip+wc*cv.lip);
      for(let channel=0;channel<3;channel++){
        pixels[k*4+channel]=clamp(color[channel]*lighting)*255;
      }
    });
  }
  const guide=Array.from({length:65},(_,i)=>{
    const z=mix(-.9,.9,i/64)*(1+bake*.09),p=mesh.profileAt(z/(1+bake*.09));
    return project([p.center,mesh.surface(p.center,z)-p.drop+bake*.022*p.lens,z]);
  });
  return{pixels,width,height,guide,vertices:verts.length,triangles:triangles.length};
}
