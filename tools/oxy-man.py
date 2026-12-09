# Окси — персонаж Oxygen (шлем, костюм, наплечник, чёрные руки) для страницы «О нас».
# Запуск:  blender -b -P tools/oxy-man.py  [-- --preview путь.png]
# Строит фигуру из колец (лофт по высоте) + сабдив, экспортирует assets/models/oxy.glb.
# Масштаб — метры, рост ~1.86; смотрит на −Y (в three.js после экспорта — на +Z).
# Узлы для анимации в three.js (пустышки в суставах правой руки): armR → elbowR → wristR → fingerR / thumbR; шлем — helmet.
import bpy, bmesh, math, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'models', 'oxy.glb')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

# ---------- материалы ----------
def mat(name, color, rough, metal=0.0, coat=0.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k in ('Coat Weight', 'Clearcoat'):
        if k in b.inputs: b.inputs[k].default_value = coat; break
    if emit:
        for k in ('Emission Color', 'Emission'):
            if k in b.inputs: b.inputs[k].default_value = (*emit, 1); break
        if 'Emission Strength' in b.inputs: b.inputs['Emission Strength'].default_value = 4
    return m
SUIT = mat('suit', (0.028, 0.024, 0.024), 0.82)
KNIT = mat('knit', (0.016, 0.016, 0.026), 0.95)
GLOSS = mat('gloss', (0.012, 0.011, 0.011), 0.12, 0.35, 1.0)
VISOR = mat('visor', (0.004, 0.004, 0.005), 0.04, 0.6, 1.0)
SOLE = mat('sole', (0.02, 0.02, 0.02), 0.7)
SILVER = mat('silver', (0.8, 0.78, 0.75), 0.22, 1.0)

def link(o, parent=None):
    scn.collection.objects.link(o)
    if parent: o.parent = parent
    return o
def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None); e.location = loc; e.empty_display_size = 0.05; return link(e, parent)
def finish(o, m, sub=2, smooth=True):
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if sub: md = o.modifiers.new('sub', 'SUBSURF'); md.levels = sub; md.render_levels = sub
    return o

# лофт: кольца (z, rx, ry, cx=0, cy=0) вокруг вертикали; крышки сверху/снизу по желанию
def loft(name, rings, m, seg=24, cap0=True, cap1=True, parent=None, loc=(0, 0, 0), sub=2):
    bm = bmesh.new(); loops = []
    for r in rings:
        z, rx, ry = r[:3]; cx = r[3] if len(r) > 3 else 0; cy = r[4] if len(r) > 4 else 0
        loops.append([bm.verts.new((cx + rx * math.cos(2 * math.pi * i / seg), cy + ry * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(loops, loops[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if cap0: bm.faces.new(list(reversed(loops[0])))
    if cap1: bm.faces.new(loops[-1])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me), parent); o.location = loc
    return finish(o, m, sub)

def prim(kind, name, m, loc, scale=(1, 1, 1), rot=(0, 0, 0), parent=None, sub=1, **kw):
    getattr(bpy.ops.mesh, 'primitive_' + kind + '_add')(**kw)
    o = bpy.context.active_object; o.name = name; o.location = loc; o.scale = scale; o.rotation_euler = rot
    if parent: o.parent = parent
    return finish(o, m, sub)

root = empty('oxy', (0, 0, 0))

# цельная гладкая форма: скелет из вершин (позиция, радиус по x, радиус по y) + рёбра → скин-модификатор → сабдив
def skin(name, pts, edges, m, parent=None, sub=2, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata([p for p, rx, ry in pts], edges, [])
    o = link(bpy.data.objects.new(name, me), parent); o.location = loc
    md = o.modifiers.new('skin', 'SKIN'); md.use_smooth_shade = True
    for i, (p, rx, ry) in enumerate(pts): me.skin_vertices[0].data[i].radius = (rx, ry)   # радиусы задаются после модификатора (в 5.x слой bmesh не подхватывается)
    me.update()
    s = o.modifiers.new('sub', 'SUBSURF'); s.levels = sub; s.render_levels = sub
    o.data.materials.append(m); return o
def chain(n): return [(i, i + 1) for i in range(n - 1)]

# ---------- брюки: широкие, прямые, укороченные; кеды ----------
skin('trousers', [((0, 0, 1.0), 0.2, 0.135), ((0, 0, 0.9), 0.215, 0.14),
                  ((-0.115, 0, 0.84), 0.125, 0.125), ((-0.12, -0.005, 0.5), 0.12, 0.118), ((-0.12, 0, 0.16), 0.118, 0.114),
                  ((0.115, 0, 0.84), 0.125, 0.125), ((0.12, -0.005, 0.5), 0.12, 0.118), ((0.12, 0, 0.16), 0.118, 0.114)],
     [(0, 1), (1, 2), (2, 3), (3, 4), (1, 5), (5, 6), (6, 7)], SUIT, root)
for s, nm in ((-1, 'R'), (1, 'L')):
    x = s * 0.12
    loft('sock' + nm, [(0.07, 0.048, 0.048, x), (0.17, 0.05, 0.05, x)], KNIT, parent=root, sub=1)
    skin('shoe' + nm, [((x, 0.04, 0.065), 0.05, 0.05), ((x, -0.04, 0.06), 0.055, 0.055), ((x, -0.13, 0.045), 0.05, 0.04), ((x, -0.17, 0.038), 0.04, 0.032)], chain(4), SOLE, root)
    prim('cube', 'sole' + nm, SOLE, (x, -0.06, 0.012), (0.062, 0.135, 0.012), parent=root, sub=2)

# ---------- пиджак: свободный, плечи с плечевыми накладками, полы чуть расходятся ----------
skin('jacket', [((0, 0, 0.84), 0.27, 0.17), ((0, 0, 0.98), 0.26, 0.165), ((0, 0, 1.16), 0.255, 0.158), ((0, 0, 1.36), 0.275, 0.165),
                ((0, 0, 1.5), 0.24, 0.14), ((0, 0, 1.57), 0.11, 0.095),
                ((-0.27, 0, 1.49), 0.095, 0.09), ((0.27, 0, 1.49), 0.095, 0.09)],
     [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (4, 6), (4, 7)], SUIT, root)
# вырез: водолазка клином и лацканы (тонкие пластины перед грудью)
def plate(name, pts, y, m, th=0.008, parent=root):
    bm = bmesh.new(); vs = [bm.verts.new((x, y, z)) for x, z in pts]; f = bm.faces.new(vs)
    bmesh.ops.solidify(bm, geom=[f], thickness=th)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me), parent); o.data.materials.append(m); return o
plate('vee', [(-0.105, 1.55), (0.105, 1.55), (0.0, 1.17)], -0.168, KNIT)
plate('lapelL', [(0.105, 1.55), (0.17, 1.5), (0.13, 1.4), (0.035, 1.16), (0.0, 1.17)], -0.172, SUIT, 0.012)
plate('lapelR', [(-0.105, 1.55), (-0.17, 1.5), (-0.13, 1.4), (-0.035, 1.16), (0.0, 1.17)], -0.172, SUIT, 0.012)
for z in (1.1, 0.98): prim('cylinder', 'button', SUIT, (0, -0.172, z), (0.012, 0.012, 0.004), (math.pi / 2, 0, 0), sub=0, vertices=16)
for s in (-1, 1): prim('cube', 'flap', SUIT, (s * 0.15, -0.167, 1.0), (0.065, 0.008, 0.022), sub=1)
prim('cube', 'breastPocket', SUIT, (0.15, -0.17, 1.36), (0.045, 0.006, 0.006), sub=0)
# водолазка: горло
loft('neck', [(1.55, 0.095, 0.09), (1.6, 0.092, 0.088), (1.66, 0.088, 0.085), (1.7, 0.085, 0.082)], KNIT, parent=root, sub=1)
# кулон: цепочка и диск с искрой
prim('torus', 'chain', SILVER, (0, -0.06, 1.48), (1, 1.45, 1), (math.radians(68), 0, 0), sub=0, major_radius=0.1, minor_radius=0.0018, major_segments=48, minor_segments=6)
prim('cylinder', 'pendant', SILVER, (0, -0.172, 1.36), (0.022, 0.022, 0.004), (math.pi / 2, 0, 0), sub=0, vertices=24)

# ---------- шлем ----------
helmet = empty('helmet', (0, 0, 1.83), root)
loft('shell', [(-0.16, 0.06, 0.07), (-0.13, 0.14, 0.15), (-0.06, 0.168, 0.178), (0.03, 0.175, 0.185), (0.1, 0.162, 0.17), (0.16, 0.115, 0.122), (0.2, 0.03, 0.035)], GLOSS, parent=helmet, seg=32)
# визор: лицевая часть сферы чуть поверх оболочки
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1.0)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > -0.42 or v.co.z > 0.55 or v.co.z < -0.72], context='VERTS')
me = bpy.data.meshes.new('visor'); bm.to_mesh(me); bm.free()
vis = link(bpy.data.objects.new('visor', me), helmet); vis.scale = (0.178, 0.19, 0.185); vis.location = (0, 0.004, 0.01); finish(vis, VISOR, 1)
sol = vis.modifiers.new('th', 'SOLIDIFY'); sol.thickness = 0.03
# наушники: диск, ободок с рёбрами, центральная шайба
for s, nm in ((-1, 'R'), (1, 'L')):
    ear = empty('ear' + nm, (s * 0.172, 0.01, -0.005), helmet)
    prim('cylinder', 'pod' + nm, GLOSS, (s * 0.012, 0, 0), (0.068, 0.068, 0.024), (0, math.pi / 2, 0), parent=ear, sub=1, vertices=40)
    prim('cylinder', 'cap' + nm, GLOSS, (s * 0.036, 0, 0), (0.036, 0.036, 0.008), (0, math.pi / 2, 0), parent=ear, sub=1, vertices=32)
    for i in range(18):
        a = 2 * math.pi * i / 18
        prim('cube', 'rib', GLOSS, (s * 0.034, 0.052 * math.cos(a), 0.052 * math.sin(a)), (0.004, 0.003, 0.009), (a, 0, 0), parent=ear, sub=0)

# ---------- плечо: наплечник справа ----------
prim('uv_sphere', 'pad', GLOSS, (-0.3, 0.0, 1.5), (0.135, 0.14, 0.085), (0, math.radians(-24), 0), parent=root, sub=1, segments=32, ring_count=16)

# ---------- руки ----------
def arm(s, nm):
    sh = empty('arm' + nm, (s * 0.31, 0, 1.48), root)
    # рукав: от плеча до локтя и от локтя до манжеты — гладкие трубы, чуть шире у плеча
    skin('sleeveU' + nm, [((0, 0, 0.03), 0.088, 0.088), ((0, 0, -0.16), 0.08, 0.08), ((0, 0, -0.37), 0.074, 0.074)], chain(3), SUIT, sh, sub=1)
    el = empty('elbow' + nm, (0, 0, -0.32), sh)
    skin('sleeveF' + nm, [((0, 0, 0.06), 0.074, 0.074), ((0, 0, -0.14), 0.07, 0.07), ((0, 0, -0.3), 0.068, 0.068)], chain(3), SUIT, el, sub=1)
    wr = empty('wrist' + nm, (0, 0, -0.29), el); wr.scale = (1.45, 1.45, 1.45)
    # кисть манекена: чёрный глянец, ладонь смотрит к бедру, пальцы — фаланги одним скином
    skin('wristJ' + nm, [((0, 0, 0.03), 0.034, 0.034), ((0, 0, -0.02), 0.036, 0.04)], chain(2), GLOSS, wr)
    skin('palm' + nm, [((0, -0.005, 0.0), 0.032, 0.048), ((0, -0.005, -0.06), 0.03, 0.056), ((0, -0.005, -0.115), 0.026, 0.054)], chain(3), GLOSS, wr)
    for k, dy in enumerate((-0.036, -0.012, 0.012, 0.035)):
        L = (0.045, 0.05, 0.047, 0.038)[k]
        fp = empty(('finger' if k == 1 else 'f%d' % k) + nm, (0, dy, -0.1), wr)
        skin('fing', [((0, 0, 0), 0.012, 0.012), ((s * 0.004, 0, -L), 0.0115, 0.0115), ((s * 0.01, 0, -L * 1.8), 0.01, 0.01)], chain(3), GLOSS, fp)
    th = empty('thumb' + nm, (s * -0.02, -0.045, -0.04), wr); th.rotation_euler = (math.radians(-30), 0, 0)
    skin('thumbS', [((0, 0, 0), 0.014, 0.014), ((0, -0.01, -0.04), 0.013, 0.013), ((0, -0.015, -0.075), 0.011, 0.011)], chain(3), GLOSS, th)
    prim('cylinder', 'ring', SILVER, (0, 0, -0.03), (0.013, 0.013, 0.004), parent=fp, sub=0, vertices=16) if nm == 'R' else None
arm(-1, 'R'); arm(1, 'L')

# ---------- экспорт ----------
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True)
print('OXY exported', OUT, os.path.getsize(OUT))

# ---------- превью ----------
if PREVIEW:
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); scn.camera = cam
    cam.location = (1.4, -4.2, 1.2); cam.data.lens = 50
    tgt = empty('tgt', (0, 0, 0.95)); ct = cam.constraints.new('TRACK_TO'); ct.target = tgt; ct.track_axis = 'TRACK_NEGATIVE_Z'; ct.up_axis = 'UP_Y'
    for loc, en, col in (((2, -3, 3), 600, (1, 0.92, 0.85)), ((-2.5, 1.5, 2.5), 400, (1, 0.1, 0.05)), ((-2, -2.5, 1.5), 150, (1, 1, 1))):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = en; l.data.color = col; l.data.size = 2; l.location = loc
        l.rotation_euler = (0, 0, 0); link(l); c = l.constraints.new('TRACK_TO'); c.target = root; c.track_axis = 'TRACK_NEGATIVE_Z'
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.5, 0.52, 1)
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'CYCLES'):
        try: scn.render.engine = eng; break
        except Exception: pass
    if scn.render.engine == 'CYCLES': scn.cycles.samples = 48
    scn.render.resolution_x, scn.render.resolution_y = 900, 1200
    scn.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True); print('OXY preview', PREVIEW)
