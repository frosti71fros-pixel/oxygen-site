# Запекание света для зала наград (awards.html).
# Запуск:  blender -b -P tools/bake-awards.py
# Строит в Blender ту же геометрию, что использует assets/awards.js (координаты three.js: x, y-вверх, z-к зрителю),
# ставит свет (прожекторы над постаментами, светящиеся прорези, красный неон, короба рейтингов, кольцо у финала),
# запекает в Cycles только освещение (diffuse direct + indirect, без цвета) в лайтмапы и экспортирует
#   assets/awards/hall.glb  — геометрия: UV0 — тайлинг бетона, UV1 — лайтмап
#   assets/awards/lm-floor.png, lm-wall.png, lm-props.png — лайтмапы (линейные, ×0.5; в three lightMapIntensity = 2)
import bpy, bmesh, math, os, sys
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'awards')
SAMPLES = int(os.environ.get('SAMPLES', '160'))
SP = 12.0
PX = lambda i: i * SP
NAW = 6
SX = PX(-1) - 5            # искра у входа
RX = 85.0                  # центр стены рейтингов
FX = 122.0                 # финал: кольцо и большая искра (подальше от стены рейтингов, чтобы она не попадала в кадр финала)

def B(x, y, z):            # three.js -> Blender (Z вверх)
    return (x, -z, y)

# ---------- сцена ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.004, 0.004, 1)
# GPU, если есть
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            pr.compute_device_type = t; pr.get_devices()
            if any(d.type == t for d in pr.devices):
                for d in pr.devices: d.use = True
                sc.cycles.device = 'GPU'; print('bake device', t); break
        except Exception: pass
except Exception as e: print('gpu?', e)

def mat(name, color=(0.3, 0.3, 0.3), rough=0.85, emit=None, strength=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    return m

def box(name, center, size, m):  # center/size в координатах three
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(*center))
    o = bpy.context.active_object; o.name = name
    o.scale = (size[0], size[2], size[1]); bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m); return o

def plane(name, center, w, h, facing, m):  # facing: 'up' (пол) или 'z' (стена лицом к зрителю)
    bpy.ops.mesh.primitive_plane_add(size=1, location=B(*center))
    o = bpy.context.active_object; o.name = name
    if facing == 'up': o.scale = (w, h, 1)
    else: o.rotation_euler = (math.pi / 2, 0, 0); o.scale = (w, h, 1)
    bpy.ops.object.transform_apply(rotation=True, scale=True)
    o.data.materials.append(m); return o

M_FLOOR = mat('floor', (0.11, 0.105, 0.1), 0.55)
M_WALL = mat('wall', (0.08, 0.078, 0.075), 0.9)
M_PED = mat('ped', (0.34, 0.32, 0.3), 0.85)
CREAM = (1.0, 0.9, 0.82); RED = (1.0, 0.01, 0.012)
M_SLIT = mat('emi_cream', (0, 0, 0), 1, CREAM, 18)
M_NEON = mat('emi_red', (0, 0, 0), 1, RED, 40)
M_PANEL = mat('emi_panel', (0, 0, 0), 1, CREAM, 4.5)

# пол и стена — одной плоскостью каждая (UV 0..1 = лайтмап)
floor = plane('floor', (48, 0, 10), 190, 40, 'up', M_FLOOR)
wall = plane('wall', (48, 13, -7), 190, 26, 'z', M_WALL)

# постаменты
peds = []
for i in range(NAW):
    x = PX(i)
    peds.append(box(f'ped{i}', (x, 0.85, 0), (5.2, 1.7, 2.8), M_PED))

# светящиеся прорези в стене — кроме места финального кольца (рейтинги — HTML-плашками поверх зала, в 3D их нет)
for k in range(-27, 141, 6):
    if FX - 10 < k < FX + 12: continue
    box(f'emi_cream_slit{k}', (k, 7.5, -6.95), (0.12, 9, 0.05), M_SLIT)


# финал: только искра (живая, в three) и её красный свет — без кольца

# ---------- свет ----------
def spot(name, pos, target, energy, size, blend=0.6, color=(1, 0.94, 0.89)):
    l = bpy.data.lights.new(name, 'SPOT'); l.energy = energy; l.spot_size = size; l.spot_blend = blend; l.color = color; l.shadow_soft_size = 0.4
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = B(*pos)
    d = np.array(B(*target)) - np.array(B(*pos)); d = d / np.linalg.norm(d)
    o.rotation_euler = (0, 0, 0); o.rotation_mode = 'QUATERNION'
    from mathutils import Vector
    o.rotation_quaternion = Vector(d).to_track_quat('-Z', 'Y')
    return o
for i in range(NAW):
    x = PX(i); spot(f'sp{i}', (x, 11, 4.5), (x, 1.2, 0), 9000, math.radians(48))
spot('sp_rt', (RX, 14, 8), (RX, 0, 2), 6000, math.radians(70), 0.9)
spot('sp_fin', (FX, 14, 8), (FX, 0, 1), 5000, math.radians(60), 0.9, (1, 0.6, 0.55))
def point(name, pos, energy, color, r=0.3):
    l = bpy.data.lights.new(name, 'POINT'); l.energy = energy; l.color = color; l.shadow_soft_size = r
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = B(*pos)
point('star', (SX, 3, 1.5), 4500, RED, 1.2)
point('fin', (FX, 6, -2), 6000, RED, 1.5)

# ---------- UV: UV0 — тайлинг бетона (кубическая проекция, 1 тайл = 4 м), UV1 — лайтмап ----------
def uvs(o, lm_smart):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    me = o.data
    tile = me.uv_layers[0] if len(me.uv_layers) else me.uv_layers.new(); tile.name = 'tile'
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    me.uv_layers.active = tile; bpy.ops.uv.cube_project(cube_size=4.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    lm = me.uv_layers.new(name='lm')
    if lm_smart:
        me.uv_layers.active = lm
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')
    else:  # плоскость: UV 0..1 по всей площади
        pass
    me.uv_layers.active = lm
    return o

# пол и стена: lm = исходная UV примитива (0..1), её копируем во второй слой
for o in (floor, wall):
    me = o.data; src = me.uv_layers[0]
    lm = me.uv_layers.new(name='lm')
    for a, b in zip(src.data, lm.data): b.uv = a.uv
    src.name = 'tile'
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    me.uv_layers.active = src
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=4.0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = lm

# постаменты — одним объектом, лайтмап атласом
bpy.ops.object.select_all(action='DESELECT')
for p in peds: p.select_set(True)
bpy.context.view_layer.objects.active = peds[0]; bpy.ops.object.join()
props = bpy.context.active_object; props.name = 'props'
uvs(props, True)

# ---------- запекание ----------
def bake(o, name, w, h):
    img = bpy.data.images.new(name, w, h, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    for m in o.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img
        m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.data.uv_layers.active = o.data.uv_layers['lm']
    sc.render.bake.margin = 12
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=12)
    px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    px *= 0.5; px[3::4] = 1.0                                        # запас по яркости: в three lightMapIntensity = 2
    out = bpy.data.images.new(name + '_8', w, h, float_buffer=False); out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(np.clip(px, 0, 1))
    out.filepath_raw = os.path.join(OUT, f'{name}.png'); out.file_format = 'PNG'; out.save()
    for m in o.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes.active)
    print('baked', name)

bake(floor, 'lm-floor', 4096, 1024)
bake(wall, 'lm-wall', 4096, 1024)
bake(props, 'lm-props', 2048, 2048)

# ---------- экспорт ----------
for o in sc.objects:
    if o.type == 'MESH':
        o.data.uv_layers.active = o.data.uv_layers[0]
bpy.ops.object.select_all(action='DESELECT')
for o in sc.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'hall.glb'), export_format='GLB', use_selection=True,
                          export_materials='NONE', export_texcoords=True, export_normals=True, export_apply=True, export_yup=True)
print('done')
