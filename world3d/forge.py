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
steel=material('Moonsteel',(.033,.092,.32),.47)
sil=material('Silver',(.32,.45,.53),.46)
black=material('Gambeson',(.019,.026,.046))
gold=material('Brass',(1,.48,.054),.43,.115)
red=material('Vermilion',(.85,.014,.032),.06,.14)
blue=material('Ice',(.028,.9,1),.22,4)
hide=material('Hide',(.105,.048,.032))
cloth=material('Twilight',(.023,.046,.18))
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
    b.ops.mesh.primitive_uv_sphere_add(segments=10,ring_count=6,location=pt)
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
    b.ops.mesh.primitive_cone_add(vertices=7,radius1=r,radius2=r if end==None else end,depth=d.length,location=(Vector(z)+Vector(a))/2)
    o=b.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();add(o,m);return o
joint('Hips',(0,0,.97))
oval((0,0,.98),(.18,.133,.17),black)
plate(0,0,[(.845,.211,.153),(.98,.173,.125),(1.11,.17,.12)],cloth)
for h in [1.004,1.071]:
    plate(0,0,[(h,.185,.145),(h+.049,.183,.144)],hide)
    oval((0,-.145,h+.024),(.034,.012,.02),gold)
for i in (-1,1):
    oval((i*.167,.008,.988),(.068,.1,.084),hide)
    oval((i*.187,-.077,1.014),(.015,.014,.016),gold)
    for j in range(3):
        x=i*(.07+j*.033)
        rod((x,-.148,1.044),(x,-.148,1.062),.005,gold)
joint('Spine',(0,0,1.08),'Hips')
plate(0,0,[(1.05,.157,.125),(1.28,.191,.14),(1.45,.245,.168),(1.56,.198,.12),(1.575,.104,.093)],steel)
for i in range(4):
    h=1.115+i*.057;w=.17+.011*i
    plate(0,0,[(h,w,.146),(h+.04,w+.009,.15),(h+.058,w,.143)],black if i%2 else steel)
for i in (-1,1):
    for k in range(3):
        z=1.27+.065*k
        rod((0,-.16-.008*k,z),(i*.185,-.113,z+.123),.009,gold if k==2 else sil)
    rod((i*.194,-.11,1.53),(i*.127,-.125,1.349),.021,hide)
oval((0,-.183,1.431),(.045,.019,.058),gold)
oval((0,-.201,1.431),(.024,.014,.035),blue)
for i in range(3):
    o=oval((0,.005,1.541+i*.039),(.216-.018*i,.174,.064),red if i!=1 else cloth)
    o.rotation_euler[1]=.1*(-1)**i
joint('Helm',(0,0,1.60),'Spine')
oval((0,-.032,1.724),(.112,.108,.142),black)
plate(0,-.052,[(1.605,.068,.077),(1.697,.105,.101),(1.723,.108,.094)],steel,10)
for i in (-1,1):
    rod((i*.018,-.156,1.739),(i*.081,-.13,1.753),.009,blue)
    for k in range(3):
        rod((0,-.156,1.64+k*.03),(i*.09,-.107,1.68+k*.023),.005,sil)
# Draped hood, pointed brow, asymmetrical folds
vs=[];fs=[];seams=[]
for row,(z,w,d,cy,opening) in enumerate([(1.54,.199,.177,.01,.55),(1.627,.175,.179,.009,.72),(1.747,.145,.197,.003,.59),(1.821,.135,.203,.003,.0),(1.889,.106,.138,.02,0),(1.927,.045,.066,.046,0),(1.931,.004,.008,.046,0)]):
    for k in range(25):
        a=opening+(2*pi-2*opening)*k/24
        fold=.008*sin(a*7+row*.53)
        v=((w+fold)*sin(a),cy-(d+fold)*cos(a),z-.045*max(0,cos(a))**8 if row==3 else z)
        vs.append(v)
        if row*k:
            q=row*25+k;fs.append((q-25-1,q-25,q,q-1))
        if k in (0,24) and row<4:seams.append(v)
mesh(vs,fs,red)
for side in (0,1):
    edge=seams[side::2]
    for a,bp in zip(edge,edge[1:]):rod(a,bp,.006,gold)
    rod(edge[2],edge[3],.011,red)
for s,tag in [(-1,'L'),(1,'R')]:
    x=s*.108
    joint('Thigh'+tag,(x,0,.964),'Hips')
    plate(x,0,[(.567,.085,.092),(.765,.11,.124),(.952,.103,.105)],black)
    for i in range(3):
        z=.69+.08*i
        plate(x,0,[(z,.096,.125),(z+.075,.096,.114)],steel)
        plate(x,0,[(z,.097,.128),(z+.012,.096,.129)],gold)
    joint('Shin'+tag,(x,0,.561),'Thigh'+tag)
    oval((x,-.053,.571),(.084,.086,.094),sil)
    plate(x,0,[(.115,.065,.079),(.382,.091,.105),(.496,.083,.09)],steel)
    rod((x,-.082,.147),(x,-.118,.49),.012,gold)
    joint('Boot'+tag,(x,0,.128),'Shin'+tag)
    oval((x,-.061,.096),(.072,.141,.077),black)
    oval((x,-.132,.089),(.075,.11,.059),sil)
    oval((x,-.062,.038),(.078,.164,.032),black)
    x=s*.267
    joint('Arm'+tag,(x,0,1.487),'Spine')
    oval((x,0,1.345),(.079,.08,.184),black)
    # Swept lamellar pauldron
    for k in range(3):
        z=1.325+k*.066
        rim=[]
        for r in range(3):
            for j in range(16):
                t=2*pi*j/16;peak=max(0,cos(t))**4
                rim.append((x+s*((.104+.012*k-.026*r)*cos(t)+.017*k),(.124+.01*k-.035*r)*sin(t),z+r*.056+peak*.03*k))
        faces=[(r*16+j,r*16+(j+1)%16,(r+1)*16+(j+1)%16,(r+1)*16+j) for r in range(2) for j in range(16)]
        faces.append(tuple(range(32,48)))
        mesh(rim,[tuple(reversed(f)) for f in faces] if s<0 else faces,steel if k!=1 else sil)
        for j in range(16):rod(rim[j],rim[(j+1)%16],.006,gold, .006)
    oval((x+s*.06,-.142,1.47),(.022,.016,.029),blue)
    joint('Wrist'+tag,(x,0,1.19),'Arm'+tag)
    oval((x,0,1.192),(.069,.08,.076),black)
    plate(x,0,[(.963,.064,.069),(1.141,.092,.102),(1.169,.093,.097)],sil)
    plate(x,0,[(.968,.074,.074),(.996,.075,.077)],gold)
    joint('Hand'+tag,(x,0,.956),'Wrist'+tag)
    oval((x,-.01,.908),(.066,.073,.071),steel)
    if s>0:
        rod((x,.205,.906),(x,-.151,.906),.027,black)
        oval((x,.189,.906),(.046,.042,.047),gold)
        rod((x-.217,-.139,.906),(x+.217,-.139,.906),.033,gold)
        oval((x,-.143,.906),(.078,.066,.055),gold)
        for sign in (-1,1):
            rod((x+sign*.13,-.136,.906),(x+sign*.226,-.218,.906),.032,gold,.006)
        mesh([(x-.069,-.17,.906),(x+.069,-.17,.906),(x,-.17,.945),(x,-.17,.867),(x-.04,-1.05,.906),(x+.04,-1.05,.906),(x,-1.215,.906)],[(0,4,2),(4,6,2),(2,6,5),(2,5,1),(3,4,0),(3,6,4),(5,6,3),(1,5,3)],sil,False)
        rod((x,-.17,.947),(x,-1.184,.91),.027,blue,.005)
    else:
        for k in range(3):
            rod((x-.081,-.034,1.00+.036*k),(x-.095,.088,1.075+.063*k),.025,steel,.001)
        oval((x-.088,-.021,1.083),(.014,.034,.042),gold)
        oval((x-.1,-.021,1.083),(.012,.02,.027),blue)
joint('Mantle',(0,.146,1.55),'Spine')
vs=[];fs=[]
for i in range(13):
    t=i/12
    for k in range(13):
        u=k/6-1
        vs.append((u*(.194+.181*t),.121+.285*t+.045*sin(k*1.6)*t,1.55-t*(1.19-.21*u*u+.05*sin(k*3)+.13*u)))
        if i*k:
            q=i*13+k;fs.append((q-14,q-13,q,q-1))
cloak=mesh(vs,fs,red)
for a,d in [(30,69),(69,108),(108,65),(65,30),(30,108),(65,69)]:
    rod(Vector(vs[a])+Vector((0,.022,0)),Vector(vs[d])+Vector((0,.022,0)),.008,gold)
oval(Vector(vs[67])+Vector((0,.034,0)),(.024,.016,.041),blue)
for i in range(12):
    for k in (0,12):rod(vs[i*13+k],vs[(i+1)*13+k],.005,gold)
b.ops.object.select_all(action="DESELECT");cloak.select_set(True)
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
