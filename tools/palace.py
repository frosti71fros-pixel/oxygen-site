# Дворцовая площадь для страницы «О нас»: Александровская колонна и фасад Зимнего дворца — чёрный глянец, тёплые окна.
# Запуск:  blender -b -P tools/palace.py  [-- --preview путь.png]
# Экспорт: assets/models/palace.glb — два корня: «column» (центр основания в 0,0,0; вершина пустая — там в three.js наша искра)
#          и «palace» (фасад вдоль X, смотрит на −Y, низ на z=0, центр по X в 0). Единицы — как в сцене about.js.
import bpy, bmesh, math, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'models', 'palace.glb')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

def mat(name, color, rough, metal=0.0, coat=0.0, emit=None, es=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    return m
STONE = mat('stone', (0.018, 0.017, 0.017), 0.28, 0.1, 0.6)        # чёрный полированный камень
MATTE = mat('stoneMatte', (0.022, 0.02, 0.02), 0.6)                 # стена фасада — чуть матовее, чтобы читались глянцевые колонны
BRONZE = mat('bronze', (0.05, 0.035, 0.025), 0.3, 1.0)              # тёмная бронза: рельефы, капители
GLASS = mat('window', (0.02, 0.015, 0.01), 0.5, emit=(1.0, 0.72, 0.45), es=2.2)

def link(o, parent=None):
    scn.collection.objects.link(o)
    if parent: o.parent = parent
    return o
def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); e.location = loc; return link(e, parent)
def mesh_obj(name, bm, m, parent, smooth=False, bevel=0.0, sub=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me), parent); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = smooth
    if bevel: b = o.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    if sub: s = o.modifiers.new('sub', 'SUBSURF'); s.levels = sub; s.render_levels = sub
    return o
def box(name, size, loc, m, parent, bevel=0.03):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]; v.co.x += loc[0]; v.co.y += loc[1]; v.co.z += loc[2]
    return mesh_obj(name, bm, m, parent, bevel=bevel)
def lathe(name, prof, m, parent, loc=(0, 0, 0), seg=32, sub=0):
    bm = bmesh.new(); rings = []
    for r, z in prof: rings.append([bm.verts.new((loc[0] + r * math.cos(2 * math.pi * i / seg), loc[1] + r * math.sin(2 * math.pi * i / seg), loc[2] + z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    return mesh_obj(name, bm, m, parent, smooth=True, sub=sub)
# профиль, вытянутый вдоль X (карнизы, пояса, тяги): pts — (y, z) по контуру
def molding(name, pts, x0, x1, m, parent, y0=0.0, z0=0.0):
    bm = bmesh.new(); a = [bm.verts.new((x0, y0 + y, z0 + z)) for y, z in pts]; b = [bm.verts.new((x1, y0 + y, z0 + z)) for y, z in pts]
    n = len(pts)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(list(reversed(a))); bm.faces.new(b)
    return mesh_obj(name, bm, m, parent, smooth=False)
# статуя: скелет из вершин + скин-модификатор + сабдив — драпированная фигура в контрапосте
def statue(name, parent, loc, pose=0, scale=1.0, m=STONE):
    bm = bmesh.new(); sk = bm.verts.layers.skin.verify()
    def V(p, r): v = bm.verts.new(p); v[sk].radius = (r * 1.55, r * 1.55); return v   # потолще — читается силуэтом с площади
    def E(a, b): bm.edges.new((a, b))
    pel = V((0, 0, 1.0), 0.17); sp = V((0, 0.01, 1.28), 0.15); ch = V((0, 0, 1.48), 0.19); nk = V((0, 0, 1.66), 0.06); hd = V((0, -0.01, 1.8), 0.11); hd2 = V((0, 0, 1.9), 0.09)
    E(pel, sp); E(sp, ch); E(ch, nk); E(nk, hd); E(hd, hd2)
    # ноги: опорная прямая, свободная чуть согнута (контрапост)
    for s, bend in ((-1, 0.0), (1, 0.12)):
        hip = V((s * 0.11, 0, 0.95), 0.1); kn = V((s * 0.12, -bend, 0.52), 0.075); an = V((s * 0.12, 0, 0.1), 0.05); ft = V((s * 0.12, -0.14, 0.04), 0.045)
        E(pel, hip); E(hip, kn); E(kn, an); E(an, ft)
    poses = [((0.36, -0.05, 1.95), (0.42, -0.1, 2.3)), ((0.42, -0.3, 1.35), (0.45, -0.55, 1.4)), ((0.3, -0.15, 1.15), (0.1, -0.22, 1.32))]
    el, wr = poses[pose % 3]
    for s in (-1, 1):
        sh = V((s * 0.22, 0, 1.55), 0.07)
        e2, w2 = ((s * abs(el[0]), el[1], el[2]), (s * abs(wr[0]), wr[1], wr[2])) if s > 0 else ((-0.27, 0.02, 1.2), (-0.29, -0.04, 0.92))
        e = V(e2, 0.055); w = V(w2, 0.045); E(ch, sh); E(sh, e); E(e, w)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me), parent)
    o.modifiers.new('skin', 'SKIN'); s = o.modifiers.new('sub', 'SUBSURF'); s.levels = 2; s.render_levels = 2
    o.data.materials.append(m); o.location = loc; o.scale = (scale, scale, scale)
    # драпировка: гиматий от пояса до щиколоток
    d = lathe(name + '_robe', [(0.16, 0.12), (0.26, 0.16), (0.24, 0.5), (0.2, 0.9), (0.16, 1.15), (0.0, 1.2)], m, o, seg=24, sub=1)
    d.scale = (1, 0.8, 1)
    plinth = box(name + '_pl', (0.62, 0.5, 0.12), (0, 0, 0.06), m, o, 0.01)
    return o

# ---------------- Александровская колонна ----------------
col = empty('column')
# ступени и стилобат
for i, (w, h, z) in enumerate(((9.0, 0.45, 0.225), (8.0, 0.45, 0.675), (7.0, 0.45, 1.125))): box('step%d' % i, (w, w, h), (0, 0, z), STONE, col, 0.04)
# пьедестал: база с профилем, тело, карниз; на каждой грани — бронзовое рельефное поле в раме
box('pedBase', (6.0, 6.0, 0.7), (0, 0, 1.7), STONE, col, 0.08)
box('pedBase2', (5.6, 5.6, 0.3), (0, 0, 2.2), STONE, col, 0.06)
box('pedBody', (5.2, 5.2, 5.0), (0, 0, 4.85), STONE, col, 0.05)
box('pedCorn1', (5.7, 5.7, 0.35), (0, 0, 7.5), STONE, col, 0.06)
box('pedCorn2', (6.1, 6.1, 0.35), (0, 0, 7.85), STONE, col, 0.08)
for k in range(4):
    a = k * math.pi / 2; dx, dy = math.sin(a), -math.cos(a)
    fr = box('relFrame%d' % k, (3.9 if dy else 0.08, 0.08 if dy else 3.9, 3.2), (dx * 2.63, dy * 2.63, 4.85), BRONZE, col, 0.02)
    rp = box('relief%d' % k, (3.5 if dy else 0.06, 0.06 if dy else 3.5, 2.8), (dx * 2.66, dy * 2.66, 4.85), BRONZE, col, 0.01)
    # рельеф: доспехи и щит — несколько выпуклых форм на поле
    for j, (ox, oz, r) in enumerate(((-0.9, -0.3, 0.45), (0.0, 0.2, 0.6), (0.9, -0.3, 0.45), (0.0, -0.9, 0.3))):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r)
        o = bpy.context.active_object; o.name = 'relB%d%d' % (k, j); o.parent = col; o.data.materials.append(BRONZE)
        o.location = (dx * 2.68 + (ox if dy else 0), dy * 2.68 + (0 if dy else ox), 4.85 + oz); o.scale = (1 if dy else 0.25, 0.25 if dy else 1, 1)
        for p in o.data.polygons: p.use_smooth = True
# база колонны и ствол с энтазисом (монолит), капитель, абака, цилиндр-постамент под фигуру
lathe('colBase', [(1.75, 0), (1.75, 0.3), (1.55, 0.45), (1.6, 0.6), (1.4, 0.75), (1.3, 0.85)], STONE, col, (0, 0, 8.02), 48)
lathe('shaft', [(1.3, 0), (1.32, 2.0), (1.3, 5.0), (1.22, 9.0), (1.1, 13.0), (1.0, 16.0), (1.04, 16.2)], STONE, col, (0, 0, 8.85), 64)
lathe('capEch', [(1.05, 0), (1.15, 0.15), (1.45, 0.55), (1.6, 0.75)], BRONZE, col, (0, 0, 25.05), 48)
box('abacus', (3.5, 3.5, 0.55), (0, 0, 26.1), BRONZE, col, 0.05)
lathe('drum', [(0.95, 0), (0.95, 1.6), (1.05, 1.7), (1.05, 1.85), (0.7, 2.3), (0.0, 2.4)], BRONZE, col, (0, 0, 26.38), 40)
empty('columnTop', (0, 0, 29.2), col)   # сюда в three.js ставится искра

# ---------------- фасад Зимнего дворца ----------------
pal = empty('palace')
W, D = 120.0, 7.0
H1, H2, HT = 7.6, 19.2, 21.6         # верх первого этажа, верх второго ордера, верх аттика
x0, x1 = -W / 2, W / 2
box('body', (W, D, HT), (0, D / 2, HT / 2), MATTE, pal, 0.0)
# рустовка первого этажа: горизонтальные швы
for k in range(1, 9): molding('rust%d' % k, [(-0.06, 0), (0.0, 0), (0.0, 0.08), (-0.06, 0.08)], x0, x1, MATTE, pal, y0=0.0, z0=k * 0.82 - 0.04)
# цоколь, межэтажный пояс, антаблемент, карниз, аттик
molding('plinth', [(-0.5, 0), (0, 0), (0, 1.0), (-0.3, 1.0), (-0.3, 0.8), (-0.5, 0.7)], x0, x1, STONE, pal)
molding('belt', [(-0.55, 0), (0, 0), (0, 0.9), (-0.7, 0.9), (-0.7, 0.75), (-0.55, 0.6)], x0, x1, STONE, pal, z0=H1)
molding('entab', [(-0.95, 0), (0, 0), (0, 1.6), (-1.5, 1.6), (-1.5, 1.35), (-1.1, 1.2), (-0.95, 0.9)], x0, x1, STONE, pal, z0=H2)
molding('balBase', [(-0.4, 0), (0, 0), (0, 0.25), (-0.4, 0.25)], x0, x1, STONE, pal, y0=-0.55, z0=HT)
molding('balRail', [(-0.45, 0), (0, 0), (0, 0.22), (-0.45, 0.22)], x0, x1, STONE, pal, y0=-0.55, z0=HT + 1.15)
# колонны двух ордеров (полуколонны у стены), окна между парами, статуи и вазы над парами
STEP = 6.0; n = int(W / STEP)
def column(nm, x, y, z, h, r):
    lathe(nm + 'b', [(r * 1.35, 0), (r * 1.35, 0.15), (r * 1.15, 0.28), (r, 0.36)], STONE, pal, (x, y, z), 24)
    lathe(nm + 's', [(r, 0), (r * 1.02, h * 0.3), (r * 0.9, h - 0.9), (r * 0.92, h - 0.8)], STONE, pal, (x, y, z + 0.36), 28)
    lathe(nm + 'c', [(r * 0.92, 0), (r * 1.05, 0.25), (r * 1.4, 0.7), (r * 1.55, 0.8)], BRONZE, pal, (x, y, z + h - 0.44), 28)   # капитель «колоколом»
    box(nm + 'a', (r * 3.4, r * 3.4, 0.22), (x, y, z + h + 0.47), STONE, pal, 0.02)
baluster = None
for i in range(n + 1):
    xc = x0 + i * STEP
    for dx in (-0.62, 0.62):
        column('c1_%d_%d' % (i, dx > 0), xc + dx, -0.45, 1.0, H1 - 1.6, 0.36)
        column('c2_%d_%d' % (i, dx > 0), xc + dx, -0.45, H1 + 0.9, H2 - H1 - 1.6, 0.42)
    if i < n:
        xm = xc + STEP / 2
        # первый этаж: прямоугольное окно с замковым камнем
        box('w1_%d' % i, (1.7, 0.1, 3.2), (xm, -0.02, 3.6), GLASS, pal, 0.0)
        box('w1f_%d' % i, (2.1, 0.25, 0.25), (xm, -0.12, 5.35), STONE, pal, 0.02); box('w1k_%d' % i, (0.45, 0.3, 0.6), (xm, -0.14, 5.45), STONE, pal, 0.03)
        # второй этаж: высокое окно с полуциркульным верхом и наличником
        bm = bmesh.new(); pts = [(-0.95, 0), (0.95, 0)] + [(0.95 * math.cos(a), 4.2 + 0.95 * math.sin(a)) for a in [k * math.pi / 16 for k in range(17)]]
        pts = [(0.95, 0)] + [(0.95 * math.cos(k * math.pi / 16), 4.2 + 0.95 * math.sin(k * math.pi / 16)) for k in range(17)] + [(-0.95, 0)]
        f = bm.faces.new([bm.verts.new((xm + x, -0.03, H1 + 2.0 + z)) for x, z in pts]); bmesh.ops.solidify(bm, geom=[f], thickness=0.06)
        mesh_obj('w2_%d' % i, bm, GLASS, pal)
        bm = bmesh.new(); outer = [(1.25, -0.2)] + [(1.25 * math.cos(k * math.pi / 16), 4.2 + 1.25 * math.sin(k * math.pi / 16)) for k in range(17)] + [(-1.25, -0.2)]
        f = bm.faces.new([bm.verts.new((xm + x, -0.06, H1 + 2.0 + z)) for x, z in outer]); bmesh.ops.solidify(bm, geom=[f], thickness=0.2)
        fr = mesh_obj('w2f_%d' % i, bm, STONE, pal); fr.location.y = -0.02
        # балюстрада: балясины между пьедесталами
        for k in range(12):
            bx = xc + 1.4 + k * (STEP - 2.8) / 11
            if baluster is None:
                baluster = lathe('baluster', [(0.13, 0), (0.13, 0.08), (0.08, 0.15), (0.17, 0.45), (0.1, 0.72), (0.12, 0.82), (0.12, 0.9)], STONE, pal, (bx, -0.32, HT + 0.25), 12)
            else:
                o = baluster.copy(); o.location = (bx - baluster_x0, 0, 0); link(o, pal)
            if k == 0 and i == 0: baluster_x0 = bx
    # над парой колонн — пьедестал балюстрады и статуя (через одну — ваза)
    box('balPed%d' % i, (1.1, 1.0, 1.4), (xc, -0.35, HT + 0.7), STONE, pal, 0.04)
    if i % 2 == 0: statue('roofStatue%d' % i, pal, (xc, -0.35, HT + 1.4), pose=i // 2, scale=2.3)
    else: lathe('vase%d' % i, [(0.0, 0), (0.42, 0), (0.42, 0.15), (0.25, 0.28), (0.6, 0.85), (0.55, 1.3), (0.3, 1.5), (0.42, 1.6), (0.0, 1.62)], STONE, pal, (xc, -0.35, HT + 1.4), 24)

# ---------------- экспорт ----------------
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print('PALACE exported', OUT, os.path.getsize(OUT))

if PREVIEW:
    pal.location = (0, 40, 0); col.location = (-14, 6, 0)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); scn.camera = cam; cam.data.lens = 28
    cam.location = (-34, -38, 6); tgt = empty('tgt', (-6, 20, 13)); c = cam.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    for loc, en, colr in (((-30, -20, 40), 60000, (1, 0.9, 0.8)), ((10, 0, 20), 30000, (1, 0.1, 0.05)), ((-60, 20, 10), 15000, (0.8, 0.85, 1))):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = en; l.data.color = colr; l.data.size = 15; l.location = loc; link(l)
        t2 = l.constraints.new('TRACK_TO'); t2.target = tgt; t2.track_axis = 'TRACK_NEGATIVE_Z'
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.02, 0.025, 1)
    bpy.ops.mesh.primitive_plane_add(size=400); fl = bpy.context.active_object; fl.data.materials.append(STONE)
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try: scn.render.engine = eng; break
        except Exception: pass
    scn.render.resolution_x, scn.render.resolution_y = 1400, 900
    scn.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True); print('PALACE preview')
