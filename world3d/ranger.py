"""Run with Blender 4.3 in world3d. Coordinates are in metres, Z up."""
import bpy as b,os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
palette=['13152b','253661','4264a0','8fbeed','fcc253','b45419','ce1737','ff4939','821936','12edee','ebffff','4c2940']
materials=[]
for i,h in enumerate(palette):
    c=tuple((a/255)**2.2 for a in bytes.fromhex(h))+(1.,)
    m=b.data.materials.new('Tint'+h)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=c
    shader.inputs['Metallic'].default_value=.32 if i in (2,3,4) else .04
    shader.inputs['Roughness'].default_value=.49
    shader.inputs['Emission Color'].default_value=c
    shader.inputs['Emission Strength'].default_value=2 if i in (9,10) else .12
    materials.append(m)
vs=[];fs=[];colors=[];weights={};bones={}
def joint(name,point,parent=None):
    global current
    current=name
    bones[name]=(point,parent);weights[name]=[]
def block(x,y,z,w,d,h,mat):
    k=len(vs)
    for a,c,e in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        vs.append((x+a*w/2,y+c*d/2,z+e*h/2))
    weights[current].extend(range(k,k+8))
    for face in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        fs.append(tuple(k+j for j in face));colors.append(mat)
joint('Hips',(0,0,.97))
block(0,0,.984,.39,.264,.19,1)
block(0,0,1.029,.432,.307,.087,11)
block(0,-.163,1.03,.123,.029,.083,4)
block(0,-.181,1.031,.075,.022,.047,5)
for s in [-1,1]:
    block(s*.213,.003,1.009,.08,.186,.122,5)
    block(s*.213,-.09,1.021,.08,.02,.037,4)
    block(s*.158,.078,.86,.094,.134,.218,8)
joint('Spine',(0,0,1.08),'Hips')
block(0,0,1.31,.357,.253,.473,0)
for i in range(5):
    block(0,-.008,1.13+.074*i,.375+i*.021,.29+.008*i,.065,1+i%2)
    for s in [-1,1]:
        block(s*(.125+i*.012),-.167-i*.004,1.133+.074*i,.055,.035,.044,2+i%2)
block(0,0,1.489,.491,.298,.104,2)
for i in range(5):
    for s in [-1,1]:block(s*(.05+.036*i),-.184,1.315+.035*i,.046,.037,.046,4)
block(0,-.193,1.406,.119,.033,.124,4)
block(0,-.223,1.406,.072,.03,.078,9)
block(0,-.004,1.563,.553,.372,.097,8)
block(0,-.04,1.61,.495,.4,.083,7)
joint('Helm',(0,0,1.6),'Spine')
block(0,.005,1.83,.472,.421,.401,6)
block(0,.01,2.039,.38,.355,.055,7)
block(0,-.225,1.819,.392,.08,.28,0)
for s in [-1,1]:
    block(s*.221,-.196,1.805,.064,.139,.338,8)
    block(s*.187,-.261,1.833,.022,.034,.244,4)
    block(s*.094,-.269,1.832,.105,.026,.052,9)
    block(s*.066,-.285,1.828,.05,.014,.03,10)
    block(s*.238,-.034,1.772,.038,.161,.112,4)
    for i in range(3):block(s*(.045+i*.054),-.273,1.946+i*.026,.058,.071,.071,6)
block(0,-.267,1.729,.333,.039,.102,1)
block(0,-.29,1.742,.104,.033,.061,2)
block(0,-.212,1.989,.422,.099,.071,6)
block(0,-.307,1.95,.07,.025,.08,4)
for s,t in [(-1,'L'),(1,'R')]:
    x=s*.108
    joint('Thigh'+t,(x,0,.964),'Hips')
    block(x,0,.768,.177,.19,.393,0)
    for i in range(3):
        block(x,0,.743+.075*i,.203,.235,.065,1+i%2)
        block(x,-.12,.732+.075*i,.176,.012,.014,4)
    joint('Shin'+t,(x,0,.561),'Thigh'+t)
    block(x,0,.365,.148,.149,.441,1)
    block(x,-.063,.541,.19,.144,.14,3)
    block(x,0,.345,.166,.166,.249,2)
    block(x,-.084,.339,.06,.025,.228,3)
    for h in (.198,.442):block(x,0,h,.184,.181,.037,4)
    joint('Boot'+t,(x,0,.128),'Shin'+t)
    block(x,-.05,.091,.182,.306,.15,11)
    block(x,-.065,.031,.19,.329,.058,0)
    block(x,-.158,.108,.188,.131,.092,3)
    x=s*.287
    joint('Arm'+t,(x,0,1.487),'Spine')
    block(x,0,1.341,.153,.167,.344,1)
    for j in range(3):
        block(x+s*j*.025,0,1.366+j*.076,.186,.246,.081,2+j%2)
        block(x+s*j*.025,0,1.343+j*.076,.207,.254,.022,4)
    block(x+.04*s,-.133,1.478,.065,.032,.071,9)
    joint('Wrist'+t,(x,0,1.19),'Arm'+t)
    block(x,0,1.088,.149,.167,.258,0)
    block(x,0,1.081,.175,.183,.145,2)
    for h in (.993,1.157):block(x,0,h,.185,.194,.031,4)
    joint('Hand'+t,(x,0,.956),'Wrist'+t)
    block(x,0,.906,.153,.153,.151,11)
    if s>0:
        block(x,.011,.906,.066,.451,.066,0)
        block(x,.216,.906,.106,.088,.103,4)
        block(x,-.14,.906,.502,.071,.081,4)
        for i in [-1,1]:block(x+.22*i,-.179,.906,.064,.089,.079,5)
        block(x,-.138,.906,.135,.108,.116,9)
        block(x,-.67,.906,.162,1.001,.044,10)
        block(x,-.662,.906,.102,.99,.064,9)
        block(x,-.64,.906,.042,.89,.068,2)
        for k in range(3):block(x,-1.19-k*.045,.906,.121-k*.041,.049,.043,9)
    else:
        for j in range(5):
            d=.482-abs(j-2)*.086
            block(x-.107,.0,.908+(j-2)*.096,.07,d,.098,4)
            block(x-.153,.0,.908+(j-2)*.096,.037,d-.066,.078,1)
        block(x-.18,0,.91,.03,.119,.119,9)
joint('Mantle',(0,.146,1.55),'Spine')
for i in range(9):
    for j in range(11-(i%3)):
        block((i-4)*(.046+.0029*j),.158+.025*j+.017*(i%2),1.52-.101*j,.049+.0029*j,.058,.108,
              4 if i in (0,8) or j==10-i%3 else (8,6,7)[i%3])
for i in range(5):
    for s in [-1,1]:
        block(s*(2-abs(i-2))*.055,.245+i*.025,1.402-.102*i,.055,.032,.084,4)
data=b.data.meshes.new('Ember');data.from_pydata(vs,[],fs);data.update()
body=b.data.objects.new('Sentinel',data);b.context.collection.objects.link(body)
for m in materials:data.materials.append(m)
for face,c in zip(data.polygons,colors):face.material_index=c
for name,indices in weights.items():body.vertex_groups.new(name=name).add(indices,1,'REPLACE')
b.ops.object.armature_add(enter_editmode=True)
rig=b.context.object;rig.name='SentinelRig'
rig.data.edit_bones.remove(rig.data.edit_bones[0])
for name,(pos,parent) in bones.items():
    bone=rig.data.edit_bones.new(name);bone.head=pos;bone.tail=Vector(pos)+Vector((0,0,.085))
    if parent:bone.parent=rig.data.edit_bones[parent]
b.ops.object.mode_set(mode='OBJECT')
body.parent=rig;body.modifiers.new('Skin','ARMATURE').object=rig
b.ops.export_scene.gltf(filepath=os.path.abspath('assets/ranger.glb'),export_animations=False,export_yup=True)
