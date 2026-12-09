# Запекание света для страниц «О нас» и «Контакты» (assets/about.js).
# Запуск:  blender -b -P tools/bake-about.py  [-- --preview путь]   (превью — два кадра Cycles вместо запекания, для подбора света)
# Строит статичную часть сцены в координатах three.js (x — вдоль коридора, y — вверх, z — поперёк):
#   пол-брусчатка коридора, левая стена, свод подворотни, неоновые арки (свет), мостовая площади,
#   Александровская колонна и фасад Зимнего дворца (из assets/models/palace.glb, на своих местах).
# Запекает в Cycles освещение (diffuse direct + indirect, без цвета) → лайтмапы JPG (×0.5; в three lightMapIntensity = 2π)
# и экспортирует assets/about/scene.glb (UV0 — тайлинг/исходная, UV1 — лайтмап). Окси, искры и огонёк — живые, в three.
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'about'); os.makedirs(OUT, exist_ok=True)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
SAMPLES = int(os.environ.get('SAMPLES', '160'))

def B(x, y, z): return (x, -z, y)            # three.js → Blender

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = bool(PREVIEW)
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.002, 0.002, 0.002, 1)
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            pr.compute_device_type = t; pr.get_devices()
            if any(d.type == t for d in pr.devices):
                for d in pr.devices: d.use = True
                sc.cycles.device = 'GPU'; print('BAKE device', t); break
        except Exception: pass
except Exception as e: print('gpu?', e)

def mat(name, color=(0.3, 0.3, 0.3), rough=0.85, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    return m
M_FLOOR = mat('floor', (0.05, 0.047, 0.045), 0.6)
M_WALL = mat('wall', (0.07, 0.066, 0.064), 0.9)
M_VAULT = mat('vault', (0.05, 0.047, 0.046), 0.92)
M_PAVE = mat('pave', (0.05, 0.047, 0.045), 0.55)
CREAM = (1.0, 0.913, 0.855); RED = (1.0, 0.01, 0.012)
M_ARCH = mat('arch', (0, 0, 0), 1, CREAM, 5)

def link(o): sc.collection.objects.link(o); return o
def grid(name, rows, m):   # rows — список рядов точек three (одинаковой длины) → четырёхугольная сетка, UV 0..1 по рядам/столбцам
    bm = bmesh.new(); R = len(rows); C = len(rows[0]); vs = [[bm.verts.new(B(*p)) for p in r] for r in rows]
    uv = bm.loops.layers.uv.new('tile')
    for i in range(R - 1):
        for j in range(C - 1):
            f = bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
            for l, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): l[uv].uv = (b / (C - 1), a / (R - 1))
    bm.normal_update()   # у новых граней нормаль ещё не посчитана — без этого проверка ниже ничего не переворачивала
    if name in ('floor', 'pave'):
        for f in bm.faces:
            if f.normal.z < 0: f.normal_flip()
    if name == 'wall':
        for f in bm.faces:
            if f.normal.y > 0: f.normal_flip()   # стена смотрит в коридор (three +z = Blender −y)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.data.materials.append(m)
    lm = me.uv_layers.new(name='lm')
    for a, b in zip(me.uv_layers['tile'].data, lm.data): b.uv = a.uv
    return o
def plane3(name, x0, x1, z0, z1, y, m, nx=1, nz=1):   # горизонтальная плоскость (пол)
    return grid(name, [[(x0 + (x1 - x0) * j / nx, y, z0 + (z1 - z0) * i / nz) for j in range(nx + 1)] for i in range(nz + 1)], m)

# ---------- геометрия (как в about.js) ----------
floor = plane3('floor', -47, 143, -10, 30, 0.0, M_FLOOR, 1, 1)
# пол three: PlaneGeometry(190, 40) в (48, 0, 10), rotation.x −π/2 → UV (0,0) в (x0, z=30): ориентация V — от +z к −z
for l in floor.data.uv_layers['tile'].data: l.uv = (l.uv[0], 1 - l.uv[1])
for l in floor.data.uv_layers['lm'].data: l.uv = (l.uv[0], 1 - l.uv[1])
wall = grid('wall', [[(-47 + 190 * j, 26 * i, -7.0) for j in (0, 1)] for i in (0, 1)], M_WALL)
ARCH = dict(z0=-5.6, z1=19.0, h=5.2, t=0.075)
r = (ARCH['z1'] - ARCH['z0']) / 2; zc = (ARCH['z0'] + ARCH['z1']) / 2; rise = r * 0.62
prof = [(zc + r * math.cos(math.pi - math.pi * i / 48), ARCH['h'] + rise * math.sin(math.pi - math.pi * i / 48) + 0.12) for i in range(49)] + [(ARCH['z1'] + 0.12, 0.0)]
VX = [-26 + (106 + 26) * k / 66 for k in range(67)]
vault = grid('vault', [[(x, y, z) for x in VX] for (z, y) in prof], M_VAULT)
# неоновые арки: две опоры и полуэллиптический свод — кривой с толщиной (светятся и освещают)
def arch_at(x):
    cu = bpy.data.curves.new('arch', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = ARCH['t']; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); pts = [(ARCH['z0'], 0.0), (ARCH['z0'], ARCH['h'])] + [(zc + r * math.cos(math.pi - math.pi * i / 48), ARCH['h'] + rise * math.sin(math.pi - math.pi * i / 48)) for i in range(1, 48)] + [(ARCH['z1'], ARCH['h']), (ARCH['z1'], 0.0)]
    sp.points.add(len(pts) - 1)
    for p, (z, y) in zip(sp.points, pts): p.co = (*B(x, y, z), 1)
    o = link(bpy.data.objects.new('arch', cu)); o.data.materials.append(M_ARCH); return o
arches = [arch_at(x) for x in range(-14, 107, 12)]
pave = plane3('pave', 135, 295, -50, 70, -0.01, M_PAVE, 1, 1)
for l in pave.data.uv_layers['tile'].data: l.uv = (l.uv[0], 1 - l.uv[1])
for l in pave.data.uv_layers['lm'].data: l.uv = (l.uv[0], 1 - l.uv[1])

# колонна и дворец — из palace.glb, на тех же местах, что в about.js (десктоп)
COL = (140.0, 0.0, 26.0)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', 'palace.glb'))
def gather(rootname, loc, rot_y, scale):
    root = bpy.data.objects[rootname]; root.location = B(*loc); root.rotation_mode = 'XYZ'; root.rotation_euler = (0, 0, rot_y); root.scale = (scale,) * 3
    bpy.context.view_layer.update()
    kids = [o for o in root.children_recursive if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in kids: o.select_set(True)
    bpy.context.view_layer.objects.active = kids[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in kids:   # модификаторы (сабдив и т.п.) уже применены экспортом; копии мешей — делаем уникальными
        if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join(); o = bpy.context.active_object; o.name = rootname
    bpy.data.objects.remove(root)
    me = o.data
    while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='tile'); lm = me.uv_layers.new(name='lm'); me.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    return o
column = gather('column', COL, 0.0, 0.9)
palace = gather('palace', (172.0, 0.0, 8.0), -math.pi / 2, 1.0)
print('BAKE geometry ok', len(column.data.polygons), len(palace.data.polygons))

# ---------- свет ----------
def light(kind, name, pos, energy, color, size=0.5, target=None, spot_deg=60, blend=0.8):
    l = bpy.data.lights.new(name, kind); l.energy = energy; l.color = color; l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = math.radians(spot_deg); l.spot_blend = blend
    o = link(bpy.data.objects.new(name, l)); o.location = B(*pos)
    if target is not None:
        d = Vector(B(*target)) - Vector(B(*pos)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('-Z', 'Y')
    return o
WARM = (1.0, 0.89, 0.81)
for k, x in enumerate(range(-14, 107, 12)):
    light('SPOT', f'archSpot{k}', (x, ARCH['h'] + 6.5, zc - 3), float(os.environ.get('E_SPOT', 450)), WARM, 0.8, (x + 2, 0, zc - 2), 62, 0.9)   # тёплый конус из замка арки
    if k % 2: light('POINT', f'archRed{k}', (x + 6, 3.2, ARCH['z0'] + 0.8), float(os.environ.get('E_RED', 250)), RED, 0.6)            # красный отсвет на стене
light('SPOT', 'wash', (128, 34, 2), float(os.environ.get('E_WASH', 70000)), (1.0, 0.85, 0.75), 3, (172, 10, 8), 80, 0.6)                  # тёплая заливка фасада
light('SPOT', 'colKey', (COL[0] - 26, 22, COL[2] - 14), float(os.environ.get('E_KEY', 40000)), (1.0, 0.9, 0.84), 2, (COL[0], 14, COL[2]), 40, 0.7)
light('POINT', 'colRim', (COL[0] + 7, 16, COL[2] - 7), float(os.environ.get('E_RIM', 18000)), RED, 2)
light('POINT', 'finStar', (COL[0] - 6, 8.5, COL[2] + 2.2), float(os.environ.get('E_FIN', 2500)), RED, 1)                                     # искра у колонны

# ---------- превью: два кадра из камер страницы ----------
if PREVIEW:
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))); sc.camera = cam; cam.data.lens_unit = 'FOV'; cam.data.angle = math.radians(46 * 16 / 9 * 0.62)
    sc.render.resolution_x, sc.render.resolution_y = 960, 540
    for nm, p, t in (('corridor', (34, 3.4, 5), (54, 3.8, 10.2)), ('square', (106, 4.5, 5), (126, 10.5, 12))):
        cam.location = B(*p); d = Vector(B(*t)) - Vector(B(*p)); cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y')
        sc.render.filepath = f'{PREVIEW}_{nm}.png'; bpy.ops.render.render(write_still=True)
    print('BAKE preview done'); sys.exit(0)

# ---------- запекание ----------
ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
def bake(o, name, w, h):
    if ONLY and name not in ONLY: print('BAKE skip', name); return
    img = bpy.data.images.new(name, w, h, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    for m in o.data.materials:
        if not m.use_nodes: m.use_nodes = True
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.data.uv_layers.active = o.data.uv_layers['lm']
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8)
    px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    px *= 0.5; px[3::4] = 1.0
    out = bpy.data.images.new(name + '_8', w, h, float_buffer=False); out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(np.clip(px, 0, 1)); out.filepath_raw = os.path.join(OUT, f'{name}.jpg'); out.file_format = 'JPEG'
    sc.render.image_settings.quality = 90; out.save()
    for m in o.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes.active)
    print('BAKE baked', name, flush=True)
bake(floor, 'lm-floor', 4096, 1024)
bake(vault, 'lm-vault', 4096, 1024)
bake(wall, 'lm-wall', 4096, 1024)
bake(pave, 'lm-pave', 2048, 2048)
bake(column, 'lm-column', 2048, 2048)
bake(palace, 'lm-palace', 4096, 4096)

# ---------- экспорт ----------
for a in arches: bpy.data.objects.remove(a)
for o in sc.objects:
    if o.type == 'MESH': o.data.uv_layers.active = o.data.uv_layers['tile']
bpy.ops.object.select_all(action='DESELECT')
for o in sc.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'scene.glb'), export_format='GLB', use_selection=True, export_materials='EXPORT',
                          export_texcoords=True, export_normals=True, export_apply=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print('BAKE done', os.path.getsize(os.path.join(OUT, 'scene.glb')))
