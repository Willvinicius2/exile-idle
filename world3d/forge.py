"""Blender 4.3 — blender -b -t 3 -P forge.py"""
import bpy as b, math, os
from mathutils import Vector
from math import sin,cos,pi
b.ops.wm.read_factory_settings(use_empty=True)
def material(name,col,metal=.1,light=0):
    m=b.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*col,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=.35
    shader.inputs['Emission Color'].default_value=(*col,1)
    shader.inputs['Emission Strength'].default_value=light
    return m
steel=material('Moonsteel',(.29,.39,.52),.53)
sil=material('Silver',(.73,.81,.88),.56)
black=material('Gambeson',(.019,.026,.046))
gold=material('Brass',(.89,.44,.087),.47)
red=material('Vermilion',(.42,.009,.024))
blue=material('Ice',(.04,.75,1),.22,2)
bones={};parts=[]
def joint(name,pt,parent=None):
    global active
    active=name;bones[name]=(pt,parent)
def add(o,m,smooth=True):
    o.data.materials.append(m)
    for f in o.data.polygons:f.use_smooth=smooth
    group=o.vertex_groups.new(name=active)
    group.add(list(range(len(o.data.vertices))),1,'REPLACE')
    parts.append(o)
def oval(pt,r,m):
    b.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=pt)
    o=b.context.object;o.scale=r
    add(o,m);return o
def mesh(verts,faces,m,smooth=True):
    data=b.data.meshes.new('Plate');data.from_pydata(verts,[],faces);data.update()
    o=b.data.objects.new('Plate',data);b.context.collection.objects.link(o);add(o,m,smooth);return o
def plate(x,y,levels,m,n=16):
    vs=[];fs=[]
    for k,(z,w,d) in enumerate(levels):
        for i in range(n):
            a=i*2*pi/n
            vs.append((x+w*cos(a),y+d*sin(a),z))
            if k:
                u=(k-1)*n+i;v=(k-1)*n+(i+1)%n;fs.append((u,v,v+n,u+n))
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    return mesh(vs,fs,m)
def rod(a,z,r,m,end=None):
    d=Vector(z)-Vector(a)
    b.ops.mesh.primitive_cone_add(vertices=12,radius1=r,radius2=r if end==None else end,depth=d.length,location=(Vector(z)+Vector(a))/2)
    o=b.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();add(o,m);return o
joint('Hips',(0,0,.97))
oval((0,0,.98),(.214,.148,.17),black)
plate(0,0,[(.845,.252,.179),(.98,.196,.142),(1.11,.18,.13)],steel)
plate(0,0,[(1.014,.211,.155),(1.085,.201,.145)],black)
oval((0,-.15,1.047),(.066,.022,.05),gold)
joint('Spine',(0,0,1.08),'Hips')
plate(0,0,[(1.05,.175,.13),(1.28,.218,.146),(1.45,.27,.17),(1.56,.219,.131),(1.575,.118,.108)],steel)
for i in range(3):
    h=1.10+i*.065;w=.185+.014*i
    plate(0,0,[(h,w,.145),(h+.046,w+.01,.16),(h+.059,w,.144)],sil)
for s in (-1,1):
    rod((0,-.174,1.31),(s*.22,-.119,1.5),.017,gold)
    rod((0,-.16,1.28),(s*.211,-.11,1.43),.009,gold)
oval((0,-.18,1.405),(.052,.019,.067),gold)
oval((0,-.197,1.405),(.03,.015,.042),blue)
oval((0,0,1.58),(.23,.175,.076),red)
joint('Helm',(0,0,1.60),'Spine')
oval((0,0,1.75),(.152,.144,.181),sil)
plate(0,0,[(1.607,.082,.099),(1.69,.147,.168),(1.772,.156,.175),(1.807,.154,.146)],black)
plate(0,-.031,[(1.601,.071,.104),(1.695,.145,.159),(1.736,.146,.157)],steel)
for s in (-1,1):
    rod((s*.018,-.176,1.746),(s*.121,-.113,1.764),.009,blue)
    rod((0,-.184,1.77),(s*.145,-.092,1.794),.014,gold)
    oval((s*.145,0,1.75),(.025,.07,.088),gold)
    for i in range(3):rod((s*(.034+.021*i),-.188+i*.005,1.68),(s*(.035+.021*i),-.185+i*.005,1.718),.005,black)
rod((0,-.186,1.69),(0,-.182,1.795),.016,gold)
rod((0,-.181,1.795),(0,-.03,1.953),.018,gold)
for i in range(9):
    a=i/8
    oval((0,.02+a*.28,1.929+.083*sin(pi*a)-.1*a),(.034,.068,.06-.041*a),red)
for s,tag in [(-1,'L'),(1,'R')]:
    x=s*.129
    joint('Thigh'+tag,(x,0,.964),'Hips')
    plate(x,0,[(.567,.085,.092),(.765,.11,.124),(.952,.103,.105)],black)
    for i in range(3):
        z=.69+.08*i
        plate(x,0,[(z,.112,.147),(z+.075,.108,.128)],steel)
        plate(x,0,[(z,.115,.15),(z+.012,.114,.149)],gold)
    joint('Shin'+tag,(x,0,.561),'Thigh'+tag)
    oval((x,-.053,.571),(.104,.104,.11),sil)
    plate(x,0,[(.115,.065,.079),(.382,.091,.105),(.496,.083,.09)],steel)
    rod((x,-.082,.147),(x,-.118,.49),.012,gold)
    joint('Boot'+tag,(x,0,.128),'Shin'+tag)
    oval((x,-.061,.096),(.086,.157,.088),black)
    oval((x,-.132,.089),(.091,.119,.071),sil)
    oval((x,-.062,.038),(.094,.181,.035),black)
    x=s*.303
    joint('Arm'+tag,(x,0,1.487),'Spine')
    oval((x,0,1.345),(.095,.096,.185),black)
    for i in range(2):
        z=1.373+.071*i
        oval((x,0,z+.055),(.148,.163,.116),steel if i==0 else sil)
        plate(x,0,[(z+.007,.14,.147),(z+.029,.149,.161)],gold)
    joint('Wrist'+tag,(x,0,1.19),'Arm'+tag)
    oval((x,0,1.192),(.086,.098,.094),black)
    plate(x,0,[(.963,.064,.069),(1.141,.092,.102),(1.169,.093,.097)],sil)
    plate(x,0,[(.968,.074,.074),(.996,.075,.077)],gold)
    joint('Hand'+tag,(x,0,.956),'Wrist'+tag)
    oval((x,-.01,.908),(.079,.089,.083),steel)
    if s>0:
        rod((x,.205,.906),(x,-.151,.906),.027,black)
        oval((x,.189,.906),(.046,.042,.047),gold)
        rod((x-.217,-.139,.906),(x+.217,-.139,.906),.033,gold)
        oval((x,-.143,.906),(.078,.066,.055),gold)
        for sign in (-1,1):
            rod((x+sign*.13,-.136,.906),(x+sign*.226,-.218,.906),.032,gold,.006)
        mesh([(x-.069,-.17,.906),(x+.069,-.17,.906),(x,-.17,.945),(x,-.17,.867),(x-.04,-1.05,.906),(x+.04,-1.05,.906),(x,-1.215,.906)],[(0,4,2),(4,6,2),(2,6,5),(2,5,1),(3,4,0),(3,6,4),(5,6,3),(1,5,3)],sil,False)
        rod((x,-.17,.947),(x,-1.184,.91),.017,blue,.003)
    else:
        oval((x-.088,0,1.095),(.07,.29,.32),gold)
        oval((x-.105,0,1.095),(.069,.266,.292),steel)
        oval((x-.173,0,1.095),(.042,.093,.102),gold)
        oval((x-.204,0,1.095),(.028,.054,.055),blue)
joint('Mantle',(0,.146,1.55),'Spine')
vs=[];fs=[]
for i in range(13):
    t=i/12
    for k in range(13):
        u=k/6-1
        vs.append((u*(.205+.148*t),.121+.285*t+.045*sin(k*1.6)*t,1.55-t*(1.12-.115*u*u)))
        if i*k:
            q=i*13+k;fs.append((q-14,q-13,q,q-1))
cloak=mesh(vs,fs,red)
b.context.view_layer.objects.active=cloak
mod=cloak.modifiers.new('Weave','SOLIDIFY');mod.thickness=.01
b.ops.object.modifier_apply(modifier=mod.name)
b.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
b.context.view_layer.objects.active=parts[0];b.ops.object.join()
body=b.context.object;body.name='Sentinel'
b.ops.object.transform_apply(location=True,rotation=True,scale=True)
b.ops.object.armature_add(enter_editmode=True)
rig=b.context.object;rig.name='SentinelRig'
rig.data.edit_bones.remove(rig.data.edit_bones[0])
for name,(pos,parent) in bones.items():
    bone=rig.data.edit_bones.new(name);bone.head=pos;bone.tail=Vector(pos)+Vector((0,0,.085))
    if parent:bone.parent=rig.data.edit_bones[parent]
b.ops.object.mode_set(mode='OBJECT')
body.parent=rig;body.modifiers.new('Skin','ARMATURE').object=rig
b.ops.export_scene.gltf(filepath=os.path.abspath('assets/sentinel.glb'),export_animations=False,export_yup=True)
