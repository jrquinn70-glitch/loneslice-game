"""Compile the production GLSL and exercise its displaced mesh in native Mesa.
This is a renderer test, not a browser or a screenshot of the console UI.
"""
import pathlib, math, os, sys, json
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent/'.build/python'))
import moderngl
import numpy as np
from PIL import Image
root=pathlib.Path(__file__).resolve().parent.parent
stage=root/'.build/render'
output=stage/os.environ.get('LONESLICE_RENDER_LABEL','current');output.mkdir(exist_ok=True)
ctx=moderngl.create_standalone_context(backend='egl',libegl=str(root/'.build/gl/usr/lib/x86_64-linux-gnu/libEGL.so.1'))
shader_dir=stage/os.environ.get('LONESLICE_SHADER_DIR','.')
program=ctx.program(vertex_shader=(shader_dir/'vertex.glsl').read_text(),fragment_shader=(shader_dir/'fragment.glsl').read_text())
n=384
uv=np.array([(x/n,y/n) for y in range(n+1) for x in range(n+1)],dtype='f4')
indices=[]
for y in range(n):
 for x in range(n):
  a=y*(n+1)+x;b=a+1;c=a+n+1;d=c+1
  indices.extend([a,b,d,a,d,c])
vao=ctx.vertex_array(program,[(ctx.buffer(uv.tobytes()),'2f','aUV')],ctx.buffer(np.array(indices,dtype='u4').tobytes()),index_element_size=4)
textures=[]
for i in range(4):
 t=ctx.texture((448,448),4,dtype='f4');t.filter=(moderngl.NEAREST,moderngl.NEAREST);t.repeat_x=t.repeat_y=False;textures.append(t)
marks=np.zeros((1024,1024,4),dtype='u1');marks[:,:,3]=255
for name in ['marks','dough-raw-texture.webp','crust-baked-texture.webp','crumb-open-texture.webp','sheet']:
 if name in ['marks','sheet']:t=ctx.texture((1024,1024),4,marks.tobytes())
 else:
  im=Image.open(root/'public/assets'/name).convert('RGBA');t=ctx.texture(im.size,4,im.tobytes())
 t.filter=(moderngl.LINEAR,moderngl.LINEAR);t.repeat_x=t.repeat_y=name not in ['marks','sheet'];textures.append(t)
for i,name in enumerate(['uA','uB','uC','uD','uMarks','uRaw','uCrust','uCrumb','uStencil']):program[name].value=i;textures[i].use(i)
size=(1000,900)
for name,value in {'uSize':size,'uScale':360,'uRotation':-.2,'uElevation':math.radians(57),'uPan':(0,0),'uShape':(1,1.08),'uBaseFlour':.68,'uSheet':0,'uExposure':1}.items():program[name].value=value
if 'uFinishTint' in program:
 program['uFinishTint'].value=(1.06,.99,.89);program['uFinishParams'].value=(.03,.09,1.04,0);program['uFinishOffset'].value=(0,0)
if 'uCrumbSeed' in program:program['uCrumbSeed'].value=(19831,44971)
fbo=ctx.simple_framebuffer(size,components=4);fbo.use();ctx.enable(moderngl.DEPTH_TEST)
for pattern,bake in [('single',0),('single',1),('twin-wheat',1),('cross',1),('stencil',0),('stencil',1)]:
 if pattern=='stencil':
  textures[4].write((stage/'marks.bin').read_bytes());program['uBaseFlour'].value=.04
  for i in range(4):
   empty=np.zeros((448,448,4),dtype='f4')
   if i in [0,2]:empty[:,:,0]=4
   textures[i].write(empty.tobytes())
 else:
  for i in range(4):textures[i].write((stage/f'{pattern}-{i}.bin').read_bytes())
 program['uBake'].value=bake
 fbo.clear(.90,.88,.84,1,depth=1)
 vao.render(moderngl.TRIANGLES)
 data=fbo.read(components=4)
 im=Image.frombytes('RGBA',size,data).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 im.save(output/f'{pattern}-{bake}.png')

if 'uFinishTint' in program:
 for i in range(4):textures[i].write((stage/f'single-{i}.bin').read_bytes())
 textures[4].write(marks.tobytes());program['uBaseFlour'].value=.68;program['uBake'].value=1
 images=[]
 for i,finish in enumerate(json.loads((stage/'finishes.json').read_text())):
  program['uFinishTint'].value=tuple(finish['tint']);program['uFinishParams'].value=(finish['toast'],finish['mottle'],finish['scale'],0)
  fbo.clear(.90,.88,.84,1,depth=1);vao.render(moderngl.TRIANGLES)
  data=fbo.read(components=4);images.append(data)
  Image.frombytes('RGBA',size,data).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(output/f'finish-{i+1}.png')
 assert len(set(images))==10,'All ten crust finishes must render differently'
 program['uBake'].value=0;fbo.clear(.90,.88,.84,1,depth=1);vao.render(moderngl.TRIANGLES)
 raw=Image.frombytes('RGBA',size,fbo.read(components=4)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 assert raw.tobytes()==Image.open(output/'single-0.png').tobytes(),'Finish must not change raw dough'
 if 'uCrumbSeed' in program:
  def seeded_frame(seed,bake):
   program['uCrumbSeed'].value=seed;program['uBake'].value=bake
   fbo.clear(.90,.88,.84,1,depth=1);vao.render(moderngl.TRIANGLES)
   return fbo.read(components=4)
  first=seeded_frame((19831,44971),1)
  assert first==seeded_frame((19831,44971),1),'Same seed must reproduce exact image'
  alternate=seeded_frame((45678,12001),1)
  assert first!=alternate,'New seed must change crumb'
  assert seeded_frame((19831,44971),0)==seeded_frame((45678,12001),0),'Crumb seed cannot change raw dough'
  Image.frombytes('RGBA',size,alternate).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(output/'alternate-crumb.png')
  print('Same-seed determinism, new-seed variation, and raw-seed independence passed')
 # Evaluate the actual GLSL profile, rather than a reimplementation of its formula.
 geometry=(stage/'vertex.glsl').read_text().split('in vec2 aUV;')[0]
 sample=ctx.program(vertex_shader='#version 300 es\nin vec2 position;void main(){gl_Position=vec4(position,0,1);}',fragment_shader=geometry+'\nout vec4 sampleColor;void main(){sampleColor=profile(vec4(0.,.65,1.,1.7),vec4(1,0,1,0));}')
 sample['uBake'].value=1
 quad=ctx.vertex_array(sample,[(ctx.buffer(np.array([-1,-1,3,-1,-1,3],dtype='f4').tobytes()),'2f','position')])
 target=ctx.texture((1,1),4,dtype='f4');targetFbo=ctx.framebuffer([target]);targetFbo.use();ctx.disable(moderngl.DEPTH_TEST);quad.render(moderngl.TRIANGLES)
 displacement=np.frombuffer(target.read(),dtype='f4')[0];assert 0.<displacement<.02,displacement
 print('Ten distinct baked finishes; unchanged raw material across finishes; positive bloom center:',float(displacement))

assert ctx.error=='GL_NO_ERROR',ctx.error
print('Production GLSL compiled; mesh, cut unions, raw and baked materials rendered without GL errors:',ctx.info['GL_RENDERER'])
