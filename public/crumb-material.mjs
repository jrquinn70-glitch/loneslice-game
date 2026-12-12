// Fragment-only material relief. All centers are anchored to the loaf and seed,
// never to a frame, camera angle, or the identity of the nearest incision.
export const CRUMB_MATERIAL=`
vec3 poreHash(vec2 cell){
 vec2 p=cell+uCrumbSeed*.037;
 return fract(sin(vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))))*vec3(43758.5453,22578.1459,19642.349));
}
mat2 directionTensor(vec2 n){n=normalize(n+vec2(.000001,0));return mat2(n.x*n.x,n.x*n.y,n.x*n.y,n.y*n.y);}
void crumbOrientation(vec4 a,vec4 b,vec4 g,out mat2 tensor,out float center){
 vec4 a0,b0,a1,b1;readField(uA,uB,vUV,a0,b0);readField(uC,uD,vUV,a1,b1);
 vec4 f0=profile(a0,b0),f1=profile(a1,b1);
 float c0=(1.-smoothstep(.10,1.02,abs(a0.x)/max(f0.w,.00001)))*step(.001,a0.z);
 float c1=(1.-smoothstep(.10,1.02,abs(a1.x)/max(f1.w,.00001)))*step(.001,a1.z);
 float w0=c0*c0,w1=c1*c1;center=max(c0,c1);
 tensor=(directionTensor(b0.xy)*w0+directionTensor(b1.xy)*w1)/max(.00001,w0+w1);
}
// 3x3 bounded neighbor search with skipped cells, jittered centers, skewed
// radii, unequal aspect ratios and asymmetric walls. No identical bubbles.
vec4 poreLayer(vec2 p,mat2 metric,float frequency,float sizeFactor){
 vec2 uv=p*frequency,cell=floor(uv);vec4 nearest=vec4(4.,0.,0.,0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 key=cell+vec2(float(i),float(j));vec3 h=poreHash(key+frequency*3.7);
  if(h.z<.28)continue;
  vec2 delta=uv-key-(.12+.76*h.xy);
  float radius=mix(.07,.49,pow(h.z,2.3))*sizeFactor;
  vec2 e=delta*mix(vec2(.84),vec2(1.18),h.yx);
  e+=vec2(.14*e.y*e.y*(h.x-.5),.16*e.x*e.y*(h.y-.5));
  float angle=atan(e.y,e.x);
  float torn=1.+.18*sin(angle*2.+h.x*19.)+.07*sin(angle*3.+h.y*23.);
  float d=sqrt(max(0.,dot(e,metric*e)))/max(.025,radius*torn);
  if(d<nearest.x)nearest=vec4(d,e/max(.025,radius),h.x);
 }
 return nearest;
}
// x cavity shade, y moist highlight, z sparse web, w fine surface grain.
vec4 crumbStructure(vec4 a,vec4 b,vec4 g,float pixel){
 mat2 tensor;float center;crumbOrientation(a,b,g,tensor,center);
 mat2 metric=mat2(1.)-tensor*(.68*uBloom);
 vec2 seed=uCrumbSeed*.019,p=vUV*2.-1.;
 p+=vec2(nnoise(p*13.+seed),nnoise(p*13.+seed+53.))*.009;
 vec4 big=poreLayer(p,metric,18.,mix(.38,1.12,center));
 vec4 fine=poreLayer(p+vec2(17.3,-9.1),metric,91.,mix(.90,.70,center));
 float aa=max(.08,pixel*90.);
 float largeHole=1.-smoothstep(.22,1.03+aa*.30,big.x);
 float smallHole=1.-smoothstep(.20,1.03+aa,fine.x);
 float interior=(1.-smoothstep(.83,1.04,abs(a.x)/max(g.w,.00001)))*smoothstep(.015,.13,a.z);
 float wallLight=clamp(dot(normalize(big.yz+vec2(.001)),normalize(vec2(-.58,-.34))),-1.,1.);
 float cavity=max(largeHole*(.36+.13*wallLight),smallHole*.065)*interior;
 float rim=exp(-pow((big.x-.84)/(.19+aa*.2),2.));
 float shelter=exp(-pow((a.x/max(g.w,.00001)-.48)/.27,2.));
 float moist=(.5*(1.-uBloom)+shelter*.65)*interior;
 vec3 light=normalize(vec3(-.58,1.,-.34));
 vec3 eye=vec3(-sin(uRotation)*cos(uElevation),sin(uElevation),cos(uRotation)*cos(uElevation));
 vec3 micro=normalize(normalize(vNormal)+vec3(-big.y*.22,0.,-big.z*.22));
 float shine=pow(max(0.,dot(micro,normalize(light+eye))),22.)*rim*moist*.018;
 shine+=exp(-pow((big.x-.78)/.17,2.))*max(0.,-wallLight)*interior*.025;
 vec2 tangent=vec2(-b.y,b.x);float across=dot(big.yz,tangent);
 float anisotropy=length(vec2(tensor[0][0]-tensor[1][1],2.*tensor[0][1]));
 float strand=exp(-pow((across+.08*sin(dot(big.yz,b.xy)*3.1+big.w*19.))/.055,2.));
 strand*=smoothstep(.80,.93,big.w)*largeHole*interior*anisotropy;
 float grain=(nnoise(p*170.+seed)-.5)*1.5;
 return vec4(cavity,shine,strand,grain);
}
`;
