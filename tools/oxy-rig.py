# Риг Окси из Tripo (identity_26/2026_12_09_Окси_мен_Tripo_H3_1_текстуры_без_рига.glb):
# скелет — корпус + правая рука (плечо → локоть → кисть) + шлем; веса — автоматические (тепловые), экспорт assets/models/oxy.glb
# (Draco, текстуры WebP 1024). Модель смотрит на +X, рост 1, правая сторона фигуры — −Y.
# Запуск:  blender -b -P tools/oxy-rig.py -- <src.glb> [--preview путь]   (превью — поза с поднятой рукой для проверки весов)
import bpy, sys, os, math, mathutils
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'models', 'oxy.glb')
a = sys.argv[sys.argv.index('--') + 1:]; SRC = a[0]; PREVIEW = a[a.index('--preview') + 1] if '--preview' in a else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True); bpy.context.view_layer.objects.active = mesh
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
mesh.name = 'oxyMesh'
# лёгкая чистка для тепловых весов: склеить дубли вершин
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0004); bpy.ops.object.mode_set(mode='OBJECT')

V = mathutils.Vector
J = {  # суставы (по рендерам сбоку и сзади)
    'hip': V((0.0, 0.0, -0.06)), 'chest': V((0.0, 0.0, 0.24)), 'neck': V((0.0, 0.0, 0.33)), 'head': V((0.0, 0.0, 0.5)),
    'shR': V((0.0, -0.125, 0.285)), 'elR': V((0.005, -0.14, 0.105)), 'wrR': V((0.02, -0.135, -0.045)), 'tipR': V((0.03, -0.13, -0.105)),
}
arm = bpy.data.armatures.new('oxyRig'); rig = bpy.data.objects.new('oxyRig', arm); scn.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
def bone(name, h, t, parent=None, connect=False):
    b = arm.edit_bones.new(name); b.head = h; b.tail = t
    if parent: b.parent = arm.edit_bones[parent]; b.use_connect = connect
    return b
bone('body', V((0, 0, -0.5)), J['hip'])
bone('spine', J['hip'], J['chest'], 'body', True)
bone('helmet', J['neck'], J['head'], 'spine')
bone('armR', J['shR'], J['elR'], 'spine')
bone('elbowR', J['elR'], J['wrR'], 'armR', True)
bone('wristR', J['wrR'], J['tipR'], 'elbowR', True)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); mesh.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# веса руки — по геометрии: тепловые веса растаскивают пиджак и брюки. Вершина принадлежит руке, если она внутри «капсулы»
# вокруг отрезков плечо→локоть→кисть→кончики и снаружи корпуса (y меньше границы бока); у плеча — плавный переход к корпусу
def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.dot(ab))); return (p - (a + ab * t)).length, t
G = {g.name: g for g in mesh.vertex_groups}
segs = [('armR', J['shR'], J['elR'], 0.06), ('elbowR', J['elR'], J['wrR'], 0.05), ('wristR', J['wrR'], J['tipR'] + (J['tipR'] - J['wrR']) * 0.08, 0.036)]
armVerts = 0
# глянец по текстуре: кисти манекена в ORM-карте гладкие (зелёный канал — шероховатость низкая), ткань — шероховатая
import numpy as np
orm = next((im for im in bpy.data.images if im.name.startswith('ORM')), None)
gloss = {}
if orm:
    W, H = orm.size; px = np.empty(W * H * 4, dtype=np.float32); orm.pixels.foreach_get(px); px = px.reshape(H, W, 4)
    uv = mesh.data.uv_layers.active.data
    for poly in mesh.data.polygons:
        for li in poly.loop_indices:
            u, vv = uv[li].uv; x = min(W - 1, max(0, int(u * W))); y = min(H - 1, max(0, int(vv * H)))
            vi = mesh.data.loops[li].vertex_index; gloss[vi] = min(gloss.get(vi, 1.0), float(px[y, x, 1]))
for v in mesh.data.vertices:
    p = v.co; best = None
    for nm, a0, b0, r in segs:
        d, t = seg_dist(p, a0, b0)
        if d < r and (best is None or d < best[1]): best = (nm, d, t)
    for g in ('armR', 'elbowR', 'wristR'): G[g].remove([v.index])
    if -0.135 < p.z < -0.02 and p.y < -0.08 and -0.07 < p.x < 0.08 and gloss.get(v.index, 1.0) < 0.45:   # любой глянец у бедра справа — это кисть
        for g in ('body', 'spine', 'helmet'): G[g].remove([v.index])
        G['wristR'].add([v.index], 1.0, 'REPLACE'); armVerts += 1; continue
    if best:
        nm, d, t = best; r = dict((s[0], s[3]) for s in segs)[nm]
        ss = lambda e0, e1, x: (lambda u: u * u * (3 - 2 * u))(max(0.0, min(1.0, (x - e0) / (e1 - e0))))
        w = ss(r, r * 0.55, d) * ss(-0.088, -0.128, p.y)          # мягко: ближе к оси рукава и дальше от бока — сильнее
        if nm == 'armR': w *= ss(0.0, 0.35, t)                     # у плеча — почти корпус
        if nm == 'wristR': w = max(w, ss(r, r * 0.7, d) * ss(-0.105, -0.12, p.y))   # кисть — целиком на кости, но не бедро рядом
        if p.z < J['wrR'].z - 0.075: w = 0.0                           # ниже кончиков пальцев — брюки и полы пиджака не трогаем
        if nm in ('wristR', 'elbowR') and -0.112 < p.z < -0.025 and p.y < -0.085:   # зона кисти: глянец — кисть целиком, матовое — ткань, не трогаем
            if gloss.get(v.index, 1.0) < 0.45: nm, w = 'wristR', 1.0
            elif nm == 'wristR': w = 0.0
        if w > 0.01:
            armVerts += 1
            for g in ('body', 'helmet'): G[g].remove([v.index])
            G['spine'].add([v.index], 1 - w, 'REPLACE'); G[nm].add([v.index], w, 'REPLACE')
print('RIG armVerts', armVerts)
# перемычки: грани, у которых часть вершин на кисти/предплечье, а часть — на корпусе (ладонь срослась с полой пиджака) — убираем,
# иначе при подъёме руки они растягиваются полосой. В покое это место закрыто самой кистью
import bmesh
wi = {G[n].index for n in ('wristR', 'elbowR')}
def armw(v): return sum(g.weight for g in v.groups if g.group in wi)
aw = [armw(v) for v in mesh.data.vertices]
bm = bmesh.new(); bm.from_mesh(mesh.data); bm.faces.ensure_lookup_table()
bad = [] if os.environ.get('KEEP_BRIDGES') else [f for f in bm.faces if max(aw[v.index] for v in f.verts) > 0.5 and min(aw[v.index] for v in f.verts) < 0.08 and f.calc_center_median().z < J['elR'].z]
bmesh.ops.delete(bm, geom=bad, context='FACES_ONLY'); bm.to_mesh(mesh.data); bm.free(); mesh.data.update()
print('RIG bridges removed', len(bad))
vg = [g.name for g in mesh.vertex_groups]; print('RIG groups', vg)
cnt = {g: 0 for g in vg}
for v in mesh.data.vertices:
    for gr in v.groups:
        if gr.weight > 0.3: cnt[mesh.vertex_groups[gr.group].name] += 1
print('RIG weights', cnt)

if PREVIEW:   # поза щелчка: рука вперёд-вверх, предплечье согнуто
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE')
    pb = rig.pose.bones
    for b in pb: b.rotation_mode = 'XYZ'
    ax = os.environ.get('AX', 'z')
    setattr(pb['armR'].rotation_euler, ax, math.radians(float(os.environ.get('RX', '-70'))))
    setattr(pb['elbowR'].rotation_euler, ax, math.radians(float(os.environ.get('EX', '-70'))))
    bpy.ops.object.mode_set(mode='OBJECT')
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.7, 0.7, 0.72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.5
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try: scn.render.engine = eng; break
        except Exception: pass
    scn.render.resolution_x, scn.render.resolution_y = 500, 700
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scn.collection.objects.link(cam); scn.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.15
    for nm, loc, rot in (('side', (0, -3, 0), (math.pi / 2, 0, 0)), ('front', (3, 0, 0), (math.pi / 2, 0, math.pi / 2))):
        cam.location = loc; cam.rotation_euler = rot; scn.render.filepath = PREVIEW + '_' + nm + '.png'; bpy.ops.render.render(write_still=True)
    print('RIG preview')
else:
    for im in bpy.data.images:   # текстуры 2048 → 1024 для веба
        if im.size[0] > 1024: im.scale(1024, 1024)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_skins=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_image_format='WEBP')
    print('RIG exported', OUT, os.path.getsize(OUT))
