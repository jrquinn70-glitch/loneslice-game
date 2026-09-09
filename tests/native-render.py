"""Compile the production GLSL and exercise its displaced mesh in native Mesa.
This is a renderer test, not a browser or a screenshot of the console UI.
"""
import pathlib, math, os
import moderngl
import numpy as np
from PIL import Image
root=pathlib.Path(__file__).resolve().parent.parent
stage=root/'.build/render'
ctx=moderngl.create_standalone_context(backend='egl',libegl=str(root/'.build/gl/usr/lib/x86_64-linux-gnu/libEGL.so.1'))
program=ctx.program(vertex_shader=(stage/'vertex.glsl').read_text(),fragment_shader=(stage/'fragment.glsl').read_text())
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
 im.save(stage/f'{pattern}-{bake}.png')
assert ctx.error=='GL_NO_ERROR',ctx.error
print('Production GLSL compiled; mesh, cut unions, raw and baked materials rendered without GL errors:',ctx.info['GL_RENDERER'])
