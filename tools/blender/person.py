# Builds a rigged, painted, single-mesh person for Deskling out of an MPFB (MakeHuman) body.
# General parts only: a character is a second script that imports this one and gives its own values.
# Needs Blender 5.3 with the MPFB extension (GPL tool, CC0 output) and the CC0 "makehuman_system_assets" files unpacked in a folder.
# Units are metres, Blender axes: x = the person's left, -y = forward, z = up.
import bpy, bmesh, importlib, math, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

BONES = {'pelvis': 'Hips', 'spine_01': 'Spine02', 'spine_02': 'Spine01', 'spine_03': 'Spine', 'neck_01': 'neck', 'head': 'Head'}
for side, s in (('Left', 'l'), ('Right', 'r')):
    BONES |= {f'clavicle_{s}': f'{side}Shoulder', f'upperarm_{s}': f'{side}Arm', f'lowerarm_{s}': f'{side}ForeArm', f'hand_{s}': f'{side}Hand', f'thigh_{s}': f'{side}UpLeg', f'calf_{s}': f'{side}Leg', f'foot_{s}': f'{side}Foot', f'ball_{s}': f'{side}ToeBase'}
    BONES |= {f'{f}_0{n}_{s}': f'{side}Hand{f.title()}{n}' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for n in (1, 2, 3)}

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
mix = lambda a, b, w: a + (np.asarray(b, float) - a) * np.asarray(w, float)[..., None]
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def srgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])

# ---------- body ----------
def service(name): return getattr(importlib.import_module(f'bl_ext.user_default.mpfb.services.{name.lower()}'), name)
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def points(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def move(o, co): o.data.vertices.foreach_set('co', np.asarray(co, float).ravel()); o.data.update()
def normals(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3).astype(float)
def tree(*objs):
    v, f = [], []
    for o in objs: n = len(v); v += [tuple(p) for p in points(o)]; f += [tuple(i + n for i in p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons(v, f)
def group(o, prefix):
    ids = {g.index for g in o.vertex_groups if g.name.startswith(prefix)}
    return np.array([any(g.group in ids and g.weight > 0 for g in v.groups) for v in o.data.vertices])

def body(macros, targets):
    """MakeHuman body with the given parameters, on a skeleton with the app's bone names. A target named .../l-x also sets r-x."""
    human, target = service('HumanService'), service('TargetService'); folder = os.path.join(service('LocationService').get_mpfb_data('targets'), '')
    o = human.create_human(mask_helpers=False, macro_detail_dict=macros)
    for name, w in targets.items():
        for n in ({name, name.replace('/l-', '/r-')}): target.load_target(o, f'{folder}{n}.target.gz', weight=w, name=n.replace('/', '_'))
    target.bake_targets(o); rig = human.add_builtin_rig(o, 'game_engine')
    joints = {g.name[6:]: points(o)[group(o, g.name)].mean(0) for g in o.vertex_groups if g.name.startswith('joint-')}
    for g in o.vertex_groups:
        if g.name in BONES: g.name = BONES[g.name]
    o.modifiers.clear(); o.parent = None; bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones; eb.remove(eb['Root'])
    for b in eb: b.name = BONES[b.name]
    bpy.ops.object.mode_set(mode='OBJECT')
    return o, rig, joints

def nudge(o, spots):
    """Small sculpting by hand: each spot is (point, radius, shift), fading out softly."""
    p = points(o); q = p.copy()
    for at, r, d in spots: q += np.exp(-((p - at) ** 2).sum(1) / r ** 2)[:, None] * d
    move(o, q)

# ---------- cutting and shaping ----------
def take(o, keep, name, nat=False):
    """A copy of the faces whose corners are all in `keep` (bone weights come along). nat: keep the original UVs too, as the layer "nat"."""
    c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.scene.collection.objects.link(c)
    bm = bmesh.new(); bm.from_mesh(c.data); bm.verts.ensure_lookup_table(); keep = np.asarray(keep)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep[v.index] for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(c.data); bm.free(); c.data.materials.clear()
    for u in [u.name for u in c.data.uv_layers][nat:]: c.data.uv_layers.remove(c.data.uv_layers[u])
    if nat: c.data.uv_layers[0].name = 'nat'
    return c
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, v in k.items(): setattr(m, a, v)
    active(o); bpy.ops.object.modifier_apply(modifier=m.name)
def cut(o, at, away, only=None, drop=True):
    """Cuts along a plane and drops the side `away` points to. only: a test on a face's middle for what may be cut."""
    bm = bmesh.new(); bm.from_mesh(o.data); fs = [f for f in bm.faces if only is None or only(f.calc_center_median())]; at, away = Vector(at), Vector(away).normalized()
    bmesh.ops.bisect_plane(bm, geom=fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts}), plane_co=at, plane_no=away, dist=1e-5)
    if drop:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median() - at).dot(away) > 0 and (only is None or only(f.calc_center_median()))], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()
def edges(o): a = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', a); return a.reshape(-1, 2)
def relax(o, times, weight=1.0, pin_border=True):
    """Laplacian smoothing, by default with the open edges only moving along themselves."""
    co, e = points(o), edges(o); w = np.full(len(co), 1.0) * weight; n = np.zeros(len(co)); np.add.at(n, e.ravel(), 1)
    if pin_border:
        b = border(o); be = e[b[e].all(1)]; bn = np.zeros(len(co)); np.add.at(bn, be.ravel(), 1)
    for _ in range(times):
        s = np.zeros_like(co); np.add.at(s, e[:, 0], co[e[:, 1]]); np.add.at(s, e[:, 1], co[e[:, 0]]); t = s / np.maximum(n, 1)[:, None]
        if pin_border: s = np.zeros_like(co); np.add.at(s, be[:, 0], co[be[:, 1]]); np.add.at(s, be[:, 1], co[be[:, 0]]); t[b] = (s / np.maximum(bn, 1)[:, None])[b]
        co = co + (t - co) * (0.5 * w)[:, None]
    move(o, co)
def border(o):
    bm = bmesh.new(); bm.from_mesh(o.data); b = np.array([v.is_boundary for v in bm.verts]); bm.free(); return b
def mesh(name, co, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in co], [], [tuple(int(i) for i in f) for f in faces]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def grid(name, P, close=False):
    """A surface through a grid of points [rows][columns]."""
    P = np.asarray(P); r, c = P.shape[:2]; f = [(i * c + j, i * c + (j + 1) % c, (i + 1) * c + (j + 1) % c, (i + 1) * c + j) for i in range(r - 1) for j in range(c if close else c - 1)]
    return mesh(name, P.reshape(-1, 3), f)
def join(name, objs):
    active(objs[0]); [o.select_set(True) for o in objs]; bpy.ops.object.join(); objs[0].name = name; return objs[0]
def weights_from(o, src):
    """Bone weights of the nearest points of another mesh."""
    o.vertex_groups.clear(); co = points(src); t = KDTree(len(co)); [t.insert(p, i) for i, p in enumerate(co)]; t.balance(); names = [g.name for g in src.vertex_groups]
    for i, p in enumerate(points(o)):
        near = t.find_n(p, 4); tot = sum(1 / (d + 1e-4) for _, _, d in near); acc = {}
        for _, j, d in near:
            for g in src.data.vertices[j].groups:
                if names[g.group] in set(BONES.values()): acc[names[g.group]] = acc.get(names[g.group], 0) + g.weight / (d + 1e-4) / tot
        for n, w in acc.items(): (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([i], w, 'REPLACE')
def bind_to(o, bone): o.vertex_groups.clear(); o.vertex_groups.new(name=bone).add(list(range(len(o.data.vertices))), 1, 'REPLACE')

def drape(o, colliders, pin, frames=40, grow=0.0, gap=0.004, stiff=8.0, bend=1.0):
    """Lets a piece of clothing fall into real folds. pin: 0..1 per point. grow: extra cloth, which makes more folds."""
    s = bpy.context.scene; s.frame_set(1); mods = []
    for c in colliders: m = c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = gap; c.collision.cloth_friction = 12; c.collision.use_normal = True; mods.append((c, m))
    g = o.vertex_groups.new(name='pin'); [g.add([int(i)], float(w), 'REPLACE') for i, w in enumerate(pin) if w > 0]
    m = o.modifiers.new('cloth', 'CLOTH'); c = m.settings; c.quality = 6; c.mass = 0.25; c.tension_stiffness = c.compression_stiffness = stiff; c.shear_stiffness = stiff * 0.5; c.bending_stiffness = bend
    c.tension_damping = c.compression_damping = 12; c.air_damping = 2; c.shrink_min = -grow; c.vertex_group_mass = 'pin'; c.pin_stiffness = 1
    m.collision_settings.distance_min = gap; m.collision_settings.collision_quality = 3; m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); a = np.empty(len(o.data.vertices) * 3); e.data.vertices.foreach_get('co', a)
    o.modifiers.remove(m); [b.modifiers.remove(n) for b, n in mods]; o.vertex_groups.remove(g); s.frame_set(1); move(o, a.reshape(-1, 3))
def push_out(o, inner, gap):
    """Moves points that are inside or too close to `inner` back out. Points beside an open edge of `inner` are left alone."""
    t = tree(inner) if not isinstance(inner, BVHTree) else inner; co = points(o); n = 0
    for i, p in enumerate(co):
        q, no, _, d = t.find_nearest(p)
        if q is None: continue
        off = Vector(p) - q; up = off.dot(no)
        if up < gap and d < 0.06 and (off - no * up).length < 0.003: co[i] = q + no * gap; n += 1
    move(o, co); return n
def patch(name, target, centre, out, up, size, height, n=(12, 14), corner=0.25, soft=0.18):
    """A raised rounded rectangle on a surface: pockets, flaps, buttons. out: the direction it faces."""
    out = Vector(out).normalized(); up = Vector(up); up = (up - out * up.dot(out)).normalized(); right = up.cross(out); P = []
    for v in np.linspace(-1, 1, n[1]):
        row = []
        for u in np.linspace(-1, 1, n[0]):
            uu, vv = u, v
            if corner: k = max(0, abs(u) - (1 - corner)) / corner, max(0, abs(v) - (1 - corner)) / corner; l = math.hypot(*k); f = max(k) / l if l > 0 else 1; uu = math.copysign(1 - corner + k[0] * f * corner, u) if k[0] else u; vv = math.copysign(1 - corner + k[1] * f * corner, v) if k[1] else v
            p = Vector(centre) + right * uu * size[0] / 2 + up * vv * size[1] / 2 + out * 0.12; hit, no, _, _ = target.ray_cast(p, -out, 0.3)
            if hit is None: hit, no, _, _ = target.find_nearest(p - out * 0.12)
            if no.dot(out) < 0: no = -no
            edge = min(1, (1 - max(abs(u), abs(v))) / soft); row.append(hit + (no * 0.5 + out * 0.5).normalized() * (height * math.sqrt(1 - (1 - edge) ** 2) - 0.002 * (edge == 0)))
        P.append(row)
    return grid(name, P)

def mouth_back(name, line, depth=0.0018, up=0.010, down=0.022):
    """A dark sheet behind the lips, so that an open mouth does not look through the head. line: points along the closed lips."""
    line = np.asarray(line); line = line[np.argsort(line[:, 0])]; mid = line[:, 0].mean(); rows = []
    for h in (up, up / 3, -down / 2, -down):  # the wide middle strip is what stretches when the jaw drops
        q = line + [0, depth + 0.45 * max(0, -h), h]; q[:, 0] = mid + (q[:, 0] - mid) * 1.02; rows.append(q)
    return grid(name, rows)
def part_lips(o, line, inner_slot, reach=0.0025):
    """Removes the inside of the mouth (faces with that material slot) and parts the lips along z = a + c * x * x, so that the jaw can drop without dragging the upper lip. Returns a, c."""
    line = np.asarray(line); c, a = np.polyfit(line[:, 0] ** 2, line[:, 2], 1); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == inner_slot], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
    p, n = points(o), normals(o); k = np.argsort(line[:, 0]); z = a + c * p[:, 0] ** 2; y = np.interp(p[:, 0], line[k, 0], line[k, 1]); m = (np.abs(p[:, 0]) < np.abs(line[:, 0]).max() * 0.93) & (np.abs(p[:, 2] - z) < reach) & (p[:, 1] > y - 0.0012) & (p[:, 1] < y + 0.02)
    p[:, 2] = np.where(m & (n[:, 2] < 0), np.maximum(p[:, 2], z + 0.0002), np.where(m, np.minimum(p[:, 2], z - 0.0002), p[:, 2])); move(o, p)
    bm = bmesh.new(); bm.from_mesh(o.data); side = lambda v: v.co.z > a + c * v.co.x ** 2; near = lambda v: abs(v.co.x) < np.abs(line[:, 0]).max() * 0.95 and abs(v.co.z - a - c * v.co.x ** 2) < 0.006 and v.co.y < 0
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(near(v) for v in f.verts) and len({side(v) for v in f.verts}) == 2], context='FACES'); bm.to_mesh(o.data); bm.free(); return a, c
def band(name, garment, at, axis, height, out=0.0025, start=0.0, columns=40, roll=0.004, reach=0.14):
    """A clean cuff around the end of a sleeve or leg, hiding whatever edge the cloth has. at: middle of the opening. axis: pointing out of the opening. It covers `height` metres back from `start` past the opening."""
    t = garment if isinstance(garment, BVHTree) else tree(garment); axis = Vector(axis).normalized(); e = axis.cross(Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))).normalized(); f = axis.cross(e); at = Vector(at); A = np.linspace(0, 2 * math.pi, columns, endpoint=False); D = [e * math.cos(a) + f * math.sin(a) for a in A]; rows = np.linspace(-height, start, 6); R = np.full((6, columns), np.nan)
    for i, h in enumerate(rows):
        for j, d in enumerate(D):
            hit = t.ray_cast(at + axis * min(h, -.006), d, reach)
            if hit[0] is not None: R[i, j] = hit[3]
    R = np.where(np.isnan(R), np.nanmedian(R), R); R = np.median(R, 0, keepdims=True) * .75 + R * .25; F = np.fft.rfft(R, axis=1); F[:, 5:] = 0; R = np.fft.irfft(F, columns, axis=1) + out; R[0] -= out * .9
    ring = lambda h, r: [at + axis * h + d * float(q) for d, q in zip(D, r)]; P = [ring(h, r) for h, r in zip(rows, R)] + [ring(start + .0012, R[-1] - .0015), ring(start, R[-1] - roll), ring(start - .012, R[-1] - roll - .001)]
    P = [r + [r[0]] for r in P]; o = grid(name, P); n = columns + 1; m = len(P); l = o.data.uv_layers.new(name='loc'); i = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', i); l.data.foreach_set('uv', np.stack([(i % n) / columns, (i // n) / (m - 1)], 1).ravel())
    v = np.array([(*D[j % columns],) for _ in range(m) for j in range(n)]); v[(m - 2) * n:] *= -1; o.data.attributes.new('bend', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.ravel()); return o
def rebind(o, old, new, share):
    """Moves a share (one number per point) of the weight of some bones to another, e.g. so that a shirt hem hangs from the hips and does not follow the legs."""
    ids = {g.index for g in o.vertex_groups if g.name in old}; to = o.vertex_groups.get(new) or o.vertex_groups.new(name=new)
    for v in o.data.vertices:
        moved = 0
        for g in v.groups:
            if g.group in ids: moved += g.weight * share[v.index]; g.weight *= 1 - share[v.index]
        if moved: to.add([v.index], moved, 'ADD')
def eyeball(name, c, r, n=(14, 28)):
    """The visible front of an eye, its middle being the top of the picture's circle."""
    P = [[(c[0] + r * math.sin(a) * math.cos(b), c[1] - r * math.cos(a), c[2] + r * math.sin(a) * math.sin(b)) for b in np.linspace(0, 2 * math.pi, n[1], endpoint=False)] for a in np.linspace(0.03, 1.75, n[0])]
    return grid(name, P, close=True)

# ---------- glasses ----------
def sweep(name, path, side, up, w, h, close=False, bulge=1.0):
    """A bar with rounded corners along a path. side and up are its two directions at each point, w and h its half sizes there."""
    a = np.linspace(0, 2 * math.pi, 9)[:-1] + math.pi / 8; c, s = np.cos(a), np.sin(a); k = (np.abs(c) ** 4 + np.abs(s) ** 4) ** -0.25 * bulge; path = np.asarray(path); n = len(path)
    w, h = np.broadcast_to(w, n), np.broadcast_to(h, n); P = path[:, None] + np.asarray(side)[:, None] * (c * k)[None, :, None] * w[:, None, None] + np.asarray(up)[:, None] * (s * k)[None, :, None] * h[:, None, None]
    m = len(a); f = [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n if close else n - 1) for j in range(m)]
    if not close: f += [tuple(range(m))[::-1], tuple(range((n - 1) * m, n * m))]
    return mesh(name, P.reshape(-1, 3), f)
def glasses(eye, size, y, ear, thick=(0.0017, 0.0016), wrap=0.09, drop=0.006, rivets=2):
    """Frames without lenses. eye: middle of the left lens. size: lens width and height. ear: (x, y, z) where the left arm rests."""
    W, H = size[0] / 2, size[1] / 2; parts = []; X0 = eye[0]; bend = lambda x: y + wrap * max(0, abs(x) - 0.012) ** 1.6 * 2.0
    rim = []
    for t in np.linspace(0, 2 * math.pi, 44, endpoint=False):
        c, s = math.cos(t), math.sin(t); p = 3.7 if s > 0 else 2.9; k = (abs(c) ** p + abs(s) ** p) ** (-1 / p); x, z = W * c * k, H * s * k; x *= 1 + 0.05 * z / H; x += 0.0030 * ss(0.2, -0.8, z / H) * ss(0.2, -0.9, x / W); z += 0.0012 * c * (s > 0); rim.append((X0 + x, z))
    for d in (1, -1):
        P = np.array([(d * x, bend(x), eye[2] - 0 + z) for x, z in rim]); T = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); f = np.tile([0, -1.0, 0], (len(P), 1)); out = unit(np.cross(T, f)); top = 1 + 0.35 * ss(0.2, 1, (P[:, 2] - eye[2]) / H)
        parts.append(sweep('rim', P, out, f, thick[0] * top, thick[1], close=True))
        hx = X0 + W * 1.04; hz = eye[2] + H * 0.62; L = [(hx, bend(hx), hz), (hx + 0.0045, bend(hx) + 0.0005, hz + 0.001), (hx + 0.0072, bend(hx) + 0.004, hz + 0.001), (hx + 0.0078, bend(hx) + 0.012, hz)]
        far = np.array(ear) + [0.004, 0, 0.004]; L += [tuple(np.array(L[-1]) * (1 - q) + far * q) for q in (0.2, 0.4, 0.6, 0.8, 1.0)] + [(far[0] - 0.001, far[1] + 0.012, far[2] - 0.006), (far[0] - 0.003, far[1] + 0.022, far[2] - 0.020), (far[0] - 0.004, far[1] + 0.027, far[2] - 0.032)]
        L = np.array(L) * [d, 1, 1]; T = unit(np.gradient(L, axis=0)); up = np.tile([0, 0, 1.0], (len(L), 1)); up = unit(up - T * (up * T).sum(1)[:, None]); parts.append(sweep('arm', L, np.cross(T, up), up, [0.0017] * 3 + [0.0015] * (len(L) - 3), [0.0036, 0.0036, 0.0034, 0.0032] + [0.0026] * (len(L) - 4)))
        for r in range(rivets):
            q = np.array([d * (hx + 0.0008 + 0.0026 * r), bend(hx) - thick[1] - 0.0004, hz + 0.0012]); parts.append(mesh('rivet', [q + [0, -0.0004, 0]] + [q + [0.0009 * math.cos(a), 0, 0.0009 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 9)[:-1]], [(0, i + 1, (i + 1) % 8 + 1) for i in range(8)]))
    b = X0 - W * 0.99; x = np.linspace(-b, b, 11); P = np.stack([x, y - 0.001 + 0.0 * x, eye[2] + H * 0.52 + 0.0022 * np.cos(x / b * math.pi / 2)], 1); T = unit(np.gradient(P, axis=0)); f = np.tile([0, -1.0, 0], (len(P), 1)); parts.append(sweep('bridge', P, np.cross(T, f), f, thick[0] * 1.15, thick[1]))
    return join('glasses', parts)

# ---------- hair ----------
class Hair:
    """Hair as clumps of fine strands (tapering, slightly arched ribbons) that flow over a smooth base. `skull` is a BVH tree of what the hair lies on.
    The texture is one picture of `variants` strands side by side, u across and v from root to tip. The shading normals follow the head, not the single ribbon: that is what makes it look soft."""
    def __init__(self, skull, seed=1, variants=8): self.skull, self.v, self.f, self.uv, self.n, self.variants, self.rng = skull, [], [], [], [], variants, np.random.default_rng(seed)
    @staticmethod
    def shell(scalp, height, rounds=6):
        """The volume of the whole hairstyle as a smooth surface; clumps can then lie on tree(shell, head)."""
        o = scalp.copy(); o.data = scalp.data.copy(); o.name = 'shell'; bpy.context.scene.collection.objects.link(o); p = points(o); h = height(p); n = normals(scalp); move(o, p + n * h[:, None]); relax(o, rounds, pin_border=False); return o
    def path(self, root, flow, height, length, steps=14, wave=0.0, turns=1.0, phase=0.0):
        """One line of hair. flow(p, s) -> direction at a point, s = 0 root .. 1 tip. height(s): how far it floats over the skull."""
        q, n, _, _ = self.skull.find_nearest(root); p = q + n * height(0); P, N = [p], [n]; h = length / steps
        for i in range(1, steps + 1):
            s = i / steps; d = Vector(flow(np.array(p), s)); d = (d - n * d.dot(n)).normalized(); d = (d + n.cross(d) * wave * math.sin(phase + turns * 6.28 * s)).normalized(); r = p + d * h
            q, n2, _, _ = self.skull.find_nearest(r); away = r - q; n = (n * 0.55 + (away.normalized() if away.length > 0.006 else n2) * 0.45).normalized(); p = q + n * height(s); P.append(p); N.append(n)
        P, N = np.array(P), np.array(N)
        for _ in range(3): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; N[1:-1] = (N[:-2] + 2 * N[1:-1] + N[2:]) / 4
        return P, unit(N)
    def strand(self, P, N, width, tip=0.05):
        T = unit(np.gradient(P, axis=0)); N = unit(N - T * (N * T).sum(1)[:, None]); B = np.cross(T, N); base = len(self.v); k = int(self.rng.integers(self.variants)); m = len(P)
        for i in range(m):
            s = i / (m - 1); w = width / 2 * (0.5 + 0.5 * min(1, s / 0.2)) * (1 - (1 - tip) * max(0, (s - 0.4) / 0.6) ** 1.5)
            for c in (-1, 0, 1): self.v.append(P[i] + B[i] * w * c - N[i] * w * 0.30 * abs(c)); self.n.append(N[i] + B[i] * 0.45 * c); self.uv.append(((k + 0.5 + 0.44 * c) / self.variants, 0.02 + 0.96 * s))
        for i in range(m - 1):
            for c in (0, 1): j = base + i * 3 + c; self.f.append((j, j + 1, j + 4, j + 3))
    def clump(self, root, flow, height, length, spread=0.026, count=6, width=0.0095, steps=8, gather=0.55, lift=0.004, loose=0.006, **k):
        """Strands that start side by side, flow together and end at slightly different places in a soft curve."""
        P, N = self.path(root, flow, height, length, **k); T = unit(np.gradient(P, axis=0)); B = np.cross(T, N); g = np.linspace(0, 1, len(P)); U = self.rng.uniform; at = lambda A, s: np.stack([np.interp(s, g, A[:, i]) for i in range(3)], 1)
        for i in range(count):
            a = ((i + 0.5) / count * 2 - 1) * 0.9 + U(-.12, .12); s = np.linspace(U(0, .10), U(.80, 1.0), steps + 1); side = spread / 2 * a * (1 - gather * s ** 1.4) + U(-1, 1) * loose * s ** 2.5; up = lift * (0.25 + 0.75 * U(0, 1)) * (1 - 0.5 * a * a) * np.sin(np.pi * np.clip(s * 0.9 + 0.04, 0, 1)) ** 0.7
            n = at(N, s); self.strand(at(P, s) + at(B, s) * side[:, None] + n * up[:, None], n, width * U(.75, 1.2))
    def cap(self, o, bands=24):
        """The solid base under the strands."""
        base = len(self.v); co = points(o); c = co.mean(0); lo = co[:, 2].min(); self.v += list(co); self.n += list(normals(o)); self.uv += [((0.5 + 0.44 * math.sin(bands / 4 * math.atan2(p[0] - c[0], p[1] - c[1]))) / self.variants, 0.75 - 0.5 * (p[2] - lo) / np.ptp(co[:, 2])) for p in co]; self.f += [tuple(base + i for i in p.vertices) for p in o.data.polygons]
    def build(self, top=None, above=None):
        """top: the height that the highest hair must have; points over `above` are scaled to reach it."""
        v = np.array(self.v)
        if top: m = v[:, 2] > above; v[m, 2] = above + (v[m, 2] - above) * (top - above) / (v[:, 2].max() - above)
        o = mesh('hair', v, self.f); l = o.data.uv_layers.new(name='loc'); i = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', i); l.data.foreach_set('uv', np.array(self.uv)[i].ravel())
        o.data.attributes.new('bend', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', unit(np.array(self.n)).ravel()); return o
def strands(px, variants=8, dark='#131215', light='#3a383f', shine='#5a5862'):
    """The picture for Hair: fine lines along each strand, a soft highlight in the middle, darker roots."""
    k = np.floor(px.u * variants); u = px.u * variants - k; q = np.stack([px.u * variants + .03 * np.sin(px.v * 4 + k * 2), px.v * .10, 0 * k + .5], -1); s = noise(q, .07) * .5 + noise(q + 7, .17) * .3 + noise(q + 9, .035) * .2; tone = noise(np.stack([k, 0 * k, 0 * k], -1) + .5, 1.0)
    c = mix(np.broadcast_to(srgb(dark), s.shape + (3,)), srgb(light), ss(.25, .8, s) * .70 + .25 * tone); c = mix(c, srgb(shine), .42 * ss(.3, .8, s) * np.exp(-((px.v - .42) / .20) ** 2)) * (.62 + .38 * ss(0, .35, px.v))[..., None] * (.86 + .14 * np.sin(np.pi * u))[..., None]; return c, .00010 * s, .52, 0

# ---------- painting: every pixel knows where on the body it lies ----------
def _hash(i): n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 % 4294967291) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.0
def noise(p, size):
    """Smooth 3D noise 0..1 with blobs of about `size` metres (one number, or one for each axis)."""
    p = np.asarray(p, np.float64) / size + 1000; i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for d in np.ndindex(2, 2, 2): r = r + _hash(i + np.array(d)) * np.prod(np.where(np.array(d) == 1, f, 1 - f), -1)
    return r
def fbm(p, size, octaves=3): return sum(noise(p, np.asarray(size) / 2 ** k) / 2 ** k for k in range(octaves)) / sum(0.5 ** k for k in range(octaves))
def polyline(P, L):
    """Distance from 2D points to a line of points, and how far along it the nearest place is (0..1)."""
    L = np.asarray(L, float); best = np.full(P.shape[:-1], 1e9); at = np.zeros_like(best); n = len(L) - 1
    for i in range(n):
        a, d = L[i], L[i + 1] - L[i]; t = np.clip(((P - a) @ d) / (d @ d + 1e-12), 0, 1); r = np.linalg.norm(P - a - t[..., None] * d, axis=-1); m = r < best; best[m] = r[m]; at[m] = ((i + t) / n)[m]
    return best, at
def inside(P, L):
    """Signed distance to a closed 2D outline, positive inside."""
    L = np.asarray(L, float); d, _ = polyline(P, np.vstack([L, L[:1]])); c = np.zeros(P.shape[:-1], bool)
    for i in range(len(L)): a, b = L[i], L[i - 1]; c ^= ((a[1] > P[..., 1]) != (b[1] > P[..., 1])) & (P[..., 0] < (b[0] - a[0]) * (P[..., 1] - a[1]) / (b[1] - a[1] + 1e-15) + a[0])
    return np.where(c, d, -d)
def blur(a, r):
    if r < 1: return a
    k = np.exp(-np.linspace(-2, 2, 2 * r + 1) ** 2); k /= k.sum()
    for ax in (0, 1): p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], 'edge'); a = sum(w * np.take(p, np.arange(j, j + a.shape[ax]), ax) for j, w in enumerate(k))
    return a
def hairs(q, density, direction, n, length, width=1.0, curve=0.0, seed=1):
    """Draws n short tapering hairs and returns how much each pixel is covered, 0..1. q: 2D position of every pixel in metres. density: where hairs grow.
    direction: 2D unit vectors for every pixel. length: metres, a (low, high) pair. width: pixels."""
    rng = np.random.default_rng(seed); h, w = density.shape; gx, gy = np.gradient(q, axis=1), np.gradient(q, axis=0); det = gx[..., 0] * gy[..., 1] - gx[..., 1] * gy[..., 0]; ok = (np.abs(det) > 1e-10) & (np.abs(det) < 4e-6); weight = (density * np.abs(det) * ok).ravel(); out = np.zeros((h, w))
    if weight.sum() <= 0: return out
    i = rng.choice(len(weight), n, p=weight / weight.sum()); y, x = np.divmod(i, w); a = rng.normal(0, .22, n); d = direction.reshape(-1, 2)[i]; d = np.stack([d[:, 0] * np.cos(a) - d[:, 1] * np.sin(a), d[:, 0] * np.sin(a) + d[:, 1] * np.cos(a)], 1) * rng.uniform(*length, n)[:, None]; J = [g.reshape(-1, 2)[i] for g in (gx, gy)]; D = det.ravel()[i]
    px = np.stack([(d[:, 0] * J[1][:, 1] - d[:, 1] * J[1][:, 0]) / D, (d[:, 1] * J[0][:, 0] - d[:, 0] * J[0][:, 1]) / D], 1); L = np.linalg.norm(px, axis=1); px *= (np.minimum(L, 40) / np.maximum(L, 1e-6))[:, None]; bow = rng.uniform(-1, 1, n) * curve; dark = rng.uniform(.6, 1, n); steps = int(np.ceil(np.minimum(L, 40).max() * 1.5)); across = np.stack([-px[:, 1], px[:, 0]], 1) / np.maximum(np.minimum(L, 40), 1e-6)[:, None]
    for t in np.linspace(0, 1, steps):
        for o in ((-.25, .25) if width <= 1 else (-width / 2, 0, width / 2)):
            c = np.stack([x, y], 1) + px * t + across * (o * (1 - .7 * t) + bow * np.sin(np.pi * t) * np.minimum(L, 40) )[:, None]; f = np.floor(c).astype(int); r = c - f; v = dark * min(1, (1 - t) * 2.2) * min(1, .4 + t * 4)
            for dy in (0, 1):
                for dx in (0, 1): X, Y = f[:, 0] + dx, f[:, 1] + dy; m = (X >= 0) & (X < w) & (Y >= 0) & (Y < h); np.maximum.at(out, (Y[m], X[m]), (v * np.abs(1 - dx - r[:, 0]) * np.abs(1 - dy - r[:, 1]) * 1.5)[m])
    return np.clip(out, 0, 1)
def brow(q, line, thick, side, seed=1, n=420):
    """A natural eyebrow: soft shadow plus single hairs, dense in the middle, thin at the outer end. line: 2D points from the inner to the outer end. side: 1 or -1, the way outwards along x."""
    line = np.asarray(line, float); t = np.linspace(0, 1, 28); c = np.stack([np.polyval(np.polyfit(np.linspace(0, 1, len(line)), line[:, i], 3), t) for i in (0, 1)], 1); r, at = polyline(q, c); prof = np.interp(at, [0, .10, .30, .55, .78, 1], [.50, .82, 1, .84, .48, .10]) * thick; m = ss(prof + .0010, prof - .0024, r) * ss(-.02, .16, at + .02) * (r < .02)
    a = np.interp(at, [0, .18, .45, .75, 1], [1.35, .95, .45, .10, -.25]); d = np.stack([np.cos(a) * side, np.sin(a)], -1); hair = hairs(q, m * (.25 + .75 * ss(prof, prof * .2, r)) * (r < prof + .0006), d, n, (.0042, .0072), 1.2, .06, seed); return np.clip(m * .42 + hair * .80 * (1 - m * .30), 0, .96)
class Pixels: pass
def raster(tri_uv, attrs, w, h):
    """Fills triangles given in pixels; returns the interpolated attributes and which pixels are covered."""
    out = np.zeros((h, w, attrs.shape[-1]), np.float32); hit = np.zeros((h, w), bool)
    lo, hi = np.floor(tri_uv.min(1) - 0.5).astype(int), np.ceil(tri_uv.max(1) + 0.5).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, [w, h])
    for k in range(len(tri_uv)):
        (x0, y0), (x1, y1) = lo[k], hi[k]
        if x1 <= x0 or y1 <= y0: continue
        a, b, c = tri_uv[k]; det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        X, Y = np.arange(x0, x1) + 0.5, (np.arange(y0, y1) + 0.5)[:, None]; u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; m = (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02)
        if m.any(): i, j = np.nonzero(m); uu, vv = u[m][:, None], v[m][:, None]; A = attrs[k]; out[y0 + i, x0 + j] = A[0] * (1 - uu - vv) + A[1] * uu + A[2] * vv; hit[y0 + i, x0 + j] = True
    return out, hit
def spread(a, hit, times=8):
    a, hit = a.copy(), hit.copy()
    for _ in range(times):
        s = np.zeros_like(a); n = np.zeros(hit.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): h = np.roll(hit, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * h[..., None]; n += h
        new = ~hit & (n > 0); a[new] = s[new] / n[new][:, None]; hit |= new
    return a
def bumps(height, step):
    """Tangent-space normal colours from a height picture. step: metres per pixel in x and y."""
    gx = np.zeros_like(height); gy = gx.copy(); gx[:, 1:-1] = (height[:, 2:] - height[:, :-2]) / 2; gy[1:-1] = (height[2:] - height[:-2]) / 2
    n = unit(np.stack([-gx / step[0], -gy / step[1], np.ones_like(height)], -1)); return n * 0.5 + 0.5

class Atlas:
    def __init__(self, size=2048): self.size = size; self.color = np.full((size, size, 3), 0.5, np.float32); self.normal = np.tile(np.float32([0.5, 0.5, 1]), (size, size, 1)); self.mr = np.tile(np.float32([1, 0.8, 0]), (size, size, 1)); self.done = []
    def add(self, o, rect, paint, uv='smart', extra=None, strip=None, dark=0.75):
        """Gives `o` its rectangle (x, y, w, h, in pixels, y up) and paints it. paint(px) returns colour (sRGB), height (m), roughness, metal. dark: how strongly crevices are shaded."""
        self.done.append((o, rect, paint, uv, extra, strip, dark))
    def layout(self):
        for o, rect, _, uv, _, _, _ in self.done:
            me = o.data
            if uv == 'smart':
                l = me.uv_layers.new(name='loc'); me.uv_layers.active = l; active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.006, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); l = me.uv_layers['loc']
                a = np.empty(len(me.loops) * 2); l.data.foreach_get('uv', a); a = a.reshape(-1, 2); a = (a - a.min(0)) / (a.max(0) - a.min(0)); l.data.foreach_set('uv', a.ravel())
            a = np.empty(len(me.loops) * 2); me.uv_layers['loc'].data.foreach_get('uv', a); a = np.clip(a.reshape(-1, 2), 0, 1); x, y, w, h = rect; m = 3
            b = me.uv_layers.new(name='atlas'); b.data.foreach_set('uv', ((a * [w - 2 * m, h - 2 * m] + [x + m, y + m]) / self.size).ravel())
    def shade(self, rays=24, reach=0.10):
        """How open to light each point is, seen among all parts together."""
        objs = [d[0] for d in self.done]; t = tree(*objs); rng = np.random.default_rng(3); z = np.sqrt(rng.uniform(0.02, 1, rays)); a = np.arange(rays) * 2.39996; r = np.sqrt(1 - z * z); D = np.stack([r * np.cos(a), r * np.sin(a), z], 1); self.ao = {}
        for o in objs:
            co, n = points(o), normals(o); out = np.ones(len(co))
            for i, (p, m) in enumerate(zip(co, n)):
                e = np.cross(m, [0, 0, 1] if abs(m[2]) < 0.9 else [1, 0, 0]); e /= np.linalg.norm(e) + 1e-9; dirs = D @ np.array([e, np.cross(m, e), m]); s = Vector(p + m * 0.0012); out[i] = sum(1 if (h := t.ray_cast(s, Vector(d), reach))[0] is None else (h[3] / reach) ** 0.7 * 0.8 for d in dirs) / rays
            self.ao[o.name] = out
    def paint(self):
        for o, (x, y, w, h), fn, uv, extra, strip, dark in self.done:
            if fn is None: continue
            me = o.data; px = Pixels(); px.w, px.h = w, h
            if strip: px.u, px.v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h); hit = np.ones((h, w), bool); step = [np.full((h, w), strip[0] / w), np.full((h, w), strip[1] / h)]; ao = 1
            else:
                me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', L); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); V = vi[L]
                U = np.empty(len(me.loops) * 2); me.uv_layers['atlas'].data.foreach_get('uv', U); U = U.reshape(-1, 2)[L] * self.size - [x, y]; cols = [points(o), normals(o), self.ao[o.name][:, None]] + ([np.asarray(extra, float).reshape(len(me.vertices), -1)] if extra is not None else [])
                A = np.hstack(cols)[V]
                if 'nat' in me.uv_layers: N = np.empty(len(me.loops) * 2); me.uv_layers['nat'].data.foreach_get('uv', N); A = np.hstack([A, N.reshape(-1, 2)[L]])
                mi = np.empty(len(me.polygons), int); me.polygons.foreach_get('material_index', mi); pi = np.empty(n, int); me.loop_triangles.foreach_get('polygon_index', pi); A = np.hstack([A, np.repeat(mi[pi], 3)[:, None]])
                first = np.argsort(A[:, 6].reshape(-1, 3).mean(1), kind='stable')  # where UVs overlap, what is out in the open wins over what is hidden
                R, hit = raster(U.reshape(-1, 3, 2)[first], A.reshape(-1, 3, A.shape[1]).astype(np.float32)[first], w, h); R = spread(R, hit, 6); px.p, px.n, px.ao, px.zone = R[..., :3].astype(float), R[..., 3:6], R[..., 6], R[..., -1]; k = 7 + (extra is not None and np.asarray(extra).reshape(len(me.vertices), -1).shape[1]); px.extra = R[..., 7:k]; px.nat = R[..., k:k + 2]
                step = [np.maximum(np.linalg.norm(np.roll(px.p, -1, a) - np.roll(px.p, 1, a), axis=-1) / 2, 2e-5) for a in (1, 0)]; good = [np.median(s[hit]) for s in step]; step = [np.clip(s, g / 4, g * 4) for s, g in zip(step, good)]; ao = 1 - dark * (1 - np.clip(px.ao * 1.15, 0, 1)) ** 1.2
            color, height, rough, metal = fn(px); full = lambda v: np.broadcast_to(np.asarray(v, np.float32), (h, w)); color = np.clip(np.broadcast_to(color, (h, w, 3)) * (ao[..., None] if strip is None else 1), 0, 1); keep = np.concatenate([color, bumps(full(height).astype(float), step), np.stack([full(1), full(rough), full(metal)], -1)], -1)
            keep = keep if strip else spread(keep, hit, 8); s = (slice(y, y + h), slice(x, x + w)); self.color[s], self.normal[s], self.mr[s] = keep[..., :3], keep[..., 3:6], keep[..., 6:9]; print('painted', o.name, len(me.polygons), flush=True)
    def material(self):
        m = bpy.data.materials.new('person'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; made = []
        for name, a, cs in (('color', self.color, 'sRGB'), ('normal', self.normal, 'Non-Color'), ('metalrough', self.mr, 'Non-Color')):
            i = bpy.data.images.new(name, self.size, self.size, alpha=False); i.colorspace_settings.name = cs; i.pixels.foreach_set(np.dstack([a, np.ones(a.shape[:2], np.float32)]).astype(np.float32).ravel()); i.update(); i.pack(); x = t.nodes.new('ShaderNodeTexImage'); x.image = i; made.append(x)
        t.links.new(made[0].outputs[0], b.inputs['Base Color']); n = t.nodes.new('ShaderNodeNormalMap'); t.links.new(made[1].outputs[0], n.inputs['Color']); t.links.new(n.outputs[0], b.inputs['Normal']); c = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(made[2].outputs[0], c.inputs[0]); t.links.new(c.outputs[1], b.inputs['Roughness']); t.links.new(c.outputs[2], b.inputs['Metallic']); return m

def finish(atlas, rig, path, quality=88):
    """One skinned mesh, one material, at most four bones per point, written as a GLB."""
    m = atlas.material(); objs = [d[0] for d in atlas.done]; print('parts', {o.name: (o.data.calc_loop_triangles(), len(o.data.loop_triangles))[1] for o in objs})
    for o in objs:
        for u in [u.name for u in o.data.uv_layers if u.name != 'atlas']: o.data.uv_layers.remove(o.data.uv_layers[u])
        o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); [o.vertex_groups.remove(g) for g in list(o.vertex_groups) if g.name not in BONES.values()]
    o = join('person', objs); active(o); bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    lost = [v.index for v in o.data.vertices if not v.groups]; assert not lost, f'{len(lost)} points without a bone'
    if 'bend' in o.data.attributes:
        n = np.empty(len(o.data.vertices) * 3, np.float32); o.data.attributes['bend'].data.foreach_get('vector', n); n = n.reshape(-1, 3); own = normals(o); o.data.attributes.remove(o.data.attributes['bend']); o.data.normals_split_custom_set_from_vertices(np.where((np.abs(n).sum(1) > .1)[:, None], n, own).tolist())
    o.parent = rig; a = o.modifiers.new('rig', 'ARMATURE'); a.object = rig; o.data.calc_loop_triangles(); print('triangles', len(o.data.loop_triangles), 'points', len(o.data.vertices))
    for x in list(bpy.data.objects):
        if x not in (o, rig): bpy.data.objects.remove(x)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='JPEG', export_image_quality=quality, export_animations=False, export_yup=True, export_def_bones=False); print('size', os.path.getsize(path)); return o

def entry(o, eyes, mouth, rims=None, curve=None):
    """The numbers the app's face shader needs, for a model that is 2 units tall. eyes: outline points of one eye. mouth: points along the closed lips. curve: what part_lips returned. rims: points of the glasses in front of the eyes."""
    p = points(o); low = p[:, 2].min(); k = 2 / (p[:, 2].max() - low); e, m = np.asarray(eyes), np.asarray(mouth); c = (e.max(0) + e.min(0)) / 2; half = (e.max(0) - e.min(0)) / 2; r = lambda v: round(float(v), 4)
    out = dict(scale=r(k), eye=[r(abs(c[0]) * k), r((c[2] - low) * k), r(half[0] * k), r(half[2] * k)], mouth=[r((np.median(m[:, 2]) - low) * k), r((m[:, 0].max() - m[:, 0].min()) / 2 * k)])
    if curve: out['mouth'][0] = r((curve[0] - low) * k); out['smile'] = r(curve[1] / k)
    if rims is not None:
        near = lambda q: (np.abs(np.abs(q[:, 0]) - abs(c[0])) < half[0] * 1.7) & (q[:, 2] > c[2] - half[2]) & (q[:, 2] < c[2] + half[2] * 3.6); out['glasses'] = [r(-rims[near(rims)][:, 1].max() * k)]
    return out
