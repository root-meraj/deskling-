# Builds Bijli, an original heroine who commands electricity, for assets/people/bijli.glb.
# blender --background --python tools/blender/bijli.py -- <folder with the unpacked CC0 makehuman_system_assets> <out.glb> [atlas size]
# Needs the MPFB extension. The general parts (body, hair, painting, export) are in person.py beside this file.
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from person import *

ASSETS, OUT, SIZE = (sys.argv[sys.argv.index('--') + 1:] + ['2048'])[:3]; SIZE = int(SIZE); K = SIZE / 2048
rnd = np.random.default_rng(7); at = lambda x, y, z: np.array([x, y, z], float)

# ---------- body and face ----------
clear()
LOOK = {'eyes/l-eye-scale-incr': 1.25, 'eyes/l-eye-height2-incr': 1.0, 'eyes/l-eye-height1-incr': 0.45, 'eyes/l-eye-height3-incr': 0.45, 'eyes/l-eye-corner2-up': 0.45, 'eyes/l-eye-trans-out': 0.12, 'eyes/l-eye-bag-decr': 0.6,
        'nose/nose-scale-horiz-decr': 0.35, 'nose/nose-nostrils-width-decr': 0.4, 'nose/nose-volume-decr': 0.35, 'nose/nose-point-up': 0.25, 'nose/nose-width2-decr': 0.3,
        'mouth/mouth-angles-up': 0.45, 'mouth/mouth-upperlip-volume-incr': 0.35, 'mouth/mouth-lowerlip-volume-incr': 0.35, 'mouth/mouth-cupidsbow-incr': 0.3, 'mouth/mouth-laugh-lines-in': 0.2,
        'chin/chin-width-decr': 0.9, 'chin/chin-jaw-drop-decr': 0.3, 'chin/chin-bones-decr': 0.4, 'head/head-oval': 0.6, 'head/head-fat-decr': 0.75, 'head/head-scale-horiz-decr': 0.25, 'cheek/l-cheek-bones-incr': 0.5, 'cheek/l-cheek-inner-decr': 0.2,
        'neck/neck-scale-horiz-decr': 0.35, 'neck/neck-scale-vert-incr': 0.25, 'expression/units/caucasian/mouth-corner-puller': 0.22, 'forehead/forehead-scale-vert-decr': 0.15}
MACRO = dict(gender=0.0, age=0.52, muscle=0.62, weight=0.40, proportions=0.9, height=0.62, cupsize=0.36, firmness=0.8, race=dict(asian=0.2, caucasian=0.55, african=0.25))
human, rig, J = body(MACRO, LOOK)
has = lambda name: np.array([any(g.group == human.vertex_groups[name].index and g.weight > 0 for g in v.groups) for v in human.data.vertices])
P = points(human); NECK = J['neck'][2]; c = at(0, J['neck'][1] - 0.02, NECK); P = c + (P - c) * (1 + 0.065 * ss(NECK - 0.01, NECK + 0.07, P[:, 2]))[:, None]; move(human, P)  # a slightly larger head, as in animated films
skin, tights = has('body'), has('helper-tights')
eye = P[has('helper-l-eye')]; EYE = (eye.min(0) + eye.max(0)) / 2; R = np.ptp(eye[:, 0]) / 2
lash_up, lash_low = P[has('helper-l-eyelashes-2')], P[has('helper-l-eyelashes-1')]; lips = has('lips'); has_ear = has('ears')
print('eye', EYE.round(4), R.round(4), 'lash', lash_up.min(0).round(4), lash_up.max(0).round(4), lash_low.min(0).round(4))
TALL = P[skin][:, 2].max() / 1.7331

head = take(human, skin & (P[:, 2] > NECK - 0.045) & (np.abs(P[:, 0]) < 0.12), 'head', nat=True)
# The inside of the mouth: whatever a look from the front does not meet first.
L = P[lips]; mouth_z = np.median(L[:, 2]); t = tree(head); head.data.materials.append(bpy.data.materials.new('skin')); head.data.materials.append(bpy.data.materials.new('inner'))
deep = set()
for f in head.data.polygons:
    c = Vector(f.center)
    if abs(c.x) < 0.045 and L[:, 2].min() - 0.03 < c.z < L[:, 2].max() + 0.012 and c.y < -0.03:
        hit = t.ray_cast(Vector((c.x, -1, c.z)), Vector((0, 1, 0)))[0]
        if hit is not None and c.y - hit.y > 0.004: deep.add(f.index)
by = {}; [by.setdefault(v, []).append(f.index) for f in head.data.polygons for v in f.vertices]
todo = [f.index for f in head.data.polygons if f.index in deep and abs(f.center.x) < 0.015 and abs(f.center.z - mouth_z) < 0.012]; found = set(todo)
while todo:
    for v in head.data.polygons[todo.pop()].vertices:
        for k in by[v]:
            if k in deep and k not in found: found.add(k); todo.append(k)
for k in found: head.data.polygons[k].material_index = 1
inner = {v for f in head.data.polygons if f.material_index for v in f.vertices}; outer = {v for f in head.data.polygons if not f.material_index for v in f.vertices}
hp = points(head); ring = hp[list(inner & outer)]; ring = ring[(ring[:, 1] < -0.08) & (np.abs(ring[:, 0]) < np.abs(L[:, 0]).max() * 0.97)]; line = []
for x in np.linspace(ring[:, 0].min() + 0.0005, ring[:, 0].max() - 0.0005, 25):
    near = ring[np.argsort(np.abs(ring[:, 0] - x))[:4]]; line.append(near.mean(0))
line = np.array(line)
zs = np.linspace(L[:, 2].min() + 0.004, L[:, 2].max() - 0.003, 60)
for i, x in enumerate(line[:, 0]):  # the crease: where the front of the closed lips lies deepest
    h = [t.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] for z in zs]; y = np.array([-9 if q is None else q.y for q in h]); near = np.abs(zs - mouth_z) < 0.008; k = np.argmax(np.where(near, y, -9)); line[i] = [x, min(y[k], line[i][1] + 0.004), zs[k]]
f2 = np.polyfit(line[:, 0] ** 2, line[:, 2], 1); print('crease off by', np.abs(np.polyval(f2, line[:, 0] ** 2) - line[:, 2]).max().round(5)); print('mouth line', line[0].round(4), line[12].round(4), line[-1].round(4), 'inner', len(inner), 'ring', len(ring))
bm = bmesh.new(); bm.from_mesh(head.data); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.0115 and e.verts[0].co.z > 1.44], cuts=1, use_grid_fill=True, smooth=0.6); bm.to_mesh(head.data); bm.free()
curve = part_lips(head, line, 1); mouth = mouth_back('mouth', line)
bm = bmesh.new(); bm.from_mesh(head.data); left, best = set(bm.verts), []
while left:
    todo = [left.pop()]; part = list(todo)
    while todo:
        for e in todo.pop().link_edges:
            for v in e.verts:
                if v in left: left.remove(v); todo.append(v); part.append(v)
    if len(part) > len(best): best = part
best = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in best], context='VERTS'); bm.to_mesh(head.data); bm.free()
mp = points(mouth); mp[:, 1] += 0.0012 + 0.008 * (np.abs(mp[:, 0]) / 0.026) ** 3; mp[:, 0] *= 1.35; move(mouth, mp); weights_from(mouth, human); bind_to(mouth, 'Head')
def closed_eye(*a, **k):
    o = eyeball(*a, **k); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); f = bm.faces.new([bm.verts[i] for i in range(24)]); f.normal_update()
    if f.normal.y > 0: f.normal_flip()
    bm.to_mesh(o.data); bm.free(); return o
eyes = [closed_eye('eye' + s, EYE * [d, 1, 1], R, n=(11, 24)) for s, d in (('L', 1), ('R', -1))]; [bind_to(e, 'Head') for e in eyes]
print('head', len(head.data.polygons))

def lashes(side):
    """A dark tapered fringe that grows from the edge of the upper lid."""
    q = lash_up * [side, 1, 1]; near = np.linalg.norm(q - EYE * [side, 1, 1], axis=1); xs = np.linspace(lash_up[:, 0].min() + 0.001, lash_up[:, 0].max() - 0.0065, 19); root = []
    for x in xs:
        k = np.abs(lash_up[:, 0] - x) < 0.0032; c = lash_up[k]; root.append(c[np.argmin(np.linalg.norm(c - EYE, axis=1))])
    root = np.array(root) + [0, -0.0011, -0.0004]; root = np.stack([xs, *(np.convolve(np.pad(root[:, i], 2, 'edge'), np.ones(5) / 5, 'valid') for i in (1, 2))], 1); v, f = [], []
    out = unit(root - EYE)
    for i, (r, o) in enumerate(zip(root, out)):
        s = i / 18; w = 0.00115; l = 0.0026 + 0.0036 * s ** 1.4; tip = r + (o * [0.5, 1, 0.3] + [0.55 * (s - 0.25), -0.15, 0.55]) * l; mid = r * 0.45 + tip * 0.55 + [0, -0.0006, -0.0008]; n = len(v)
        v += [r + [-w, 0.0005, -0.0002], r + [w, 0.0005, -0.0002], mid + [w * 0.95, 0, 0], mid + [-w * 0.95, 0, 0], tip]; f += [(n, n + 1, n + 2, n + 3), (n + 3, n + 2, n + 4)]
    n = len(v)  # the liner: a thin band along the lid's edge
    for r, o in zip(root, out): v += [r + o * 0.0002 + [0, 0.0003, -0.0013], r + o * 0.0010 + [0, 0, 0.0013]]
    f += [(n + 2 * i, n + 2 * i + 2, n + 2 * i + 3, n + 2 * i + 1) for i in range(18)]
    return mesh('lash', np.array(v) * [side, 1, 1], f)
lash = join('lashes', [lashes(1), lashes(-1)]); bind_to(lash, 'Head')

# ---------- suit (first the plain fabric) ----------
suit = take(human, tights & (P[:, 2] < NECK + 0.03), 'suit'); apply(suit, 'SUBSURF', levels=1)

# ---------- armour: every piece is a patch on a smooth tube around a limb ----------
class Tube:
    """A smooth surface around the line a -> b. angle 0 is the side `ref` points to, in degrees; v runs 0..1 from a to b."""
    def __init__(self, src, a, b, ref=(0, -1, 0), hull=False, reach=0.2, soft=(2, 2), grow=0.0, centre=False):
        self.a, self.b = np.array(a, float), np.array(b, float); self.len = np.linalg.norm(self.b - self.a); self.ax = (self.b - self.a) / self.len; r = np.array(ref, float); self.e1 = unit(r - self.ax * (r @ self.ax)); self.e2 = np.cross(self.ax, self.e1)
        self.nv, self.na = 41, 72; A = np.radians(np.arange(self.na) * 5); D = np.cos(A)[:, None] * self.e1 + np.sin(A)[:, None] * self.e2; R = np.full((self.nv, self.na), np.nan)
        for i, v in enumerate(np.linspace(0, 1, self.nv)):
            for j, d in enumerate(D):
                h = src.ray_cast(Vector(self.a + (self.b - self.a) * v), Vector(d), reach)
                if h[0] is not None: R[i, j] = h[3]
        R = np.where(np.isnan(R), np.nanmedian(R, 0, keepdims=True), R); C = np.cos(A[:, None] - A[None])
        if hull:
            S = (R[:, None, :] * np.where(C > 0, C, 0)).max(2); R = np.where(C > 0.05, S[:, None, :] / np.maximum(C, 0.05), 9).min(2)
        for _ in range(4 * soft[0]): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        for _ in range(4 * soft[1]): Q = np.pad(R, ((1, 1), (0, 0)), 'edge'); R = (Q[:-2] + 2 * R + Q[2:]) / 4
        self.R = R + grow
    def r(self, ang, v):
        a = (np.asarray(ang, float) / 5) % self.na; w = np.clip(np.asarray(v, float), 0, 1) * (self.nv - 1); i = np.minimum(w.astype(int), self.nv - 2); f = w - i; j = a.astype(int) % self.na; k = (j + 1) % self.na; g = a - a.astype(int); R = self.R
        return (R[i, j] * (1 - g) + R[i, k] * g) * (1 - f) + (R[i + 1, j] * (1 - g) + R[i + 1, k] * g) * f
    def at(self, ang, v, h=0.0):
        t = np.radians(ang)[..., None]; v = np.asarray(v, float); return self.a + (self.b - self.a) * v[..., None] + (self.r(ang, v) + h)[..., None] * (np.cos(t) * self.e1 + np.sin(t) * self.e2)

curve_of = lambda pts: (lambda q: lambda u: np.interp(u, np.linspace(0, 1, len(q)), q))(np.atleast_1d(np.array(pts, float)))
PLATES, METAL = [], {}  # every plate with what its painting needs
def plate(name, tube, left, right, top, bottom, thick=0.006, lift=0.004, crown=0.004, n=(14, 12), bevel=0.0035, bone=None, trim=0.0045, glow=(), rivets=True, flare=0.0, tone=0, ridge=0.0, both=True, weights=None):
    """left, right: angles from top to bottom; top, bottom: v from left to right. flare: how far the lower edge stands off. ridge: a raised middle line."""
    u, w = np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]); U, W = np.meshgrid(u, w); lf, rt, tp, bt = (curve_of(c) for c in (left, right, top, bottom))
    def surface(U, W, h): return tube.at(lf(W) * (1 - U) + rt(W) * U, tp(U) * (1 - W) + bt(U) * W, h)
    mid = surface(U, W, 0.0); lu, lw = np.linalg.norm(np.diff(mid, axis=1), axis=2).sum(1).mean(), np.linalg.norm(np.diff(mid, axis=0), axis=2).sum(0).mean(); bu, bw = bevel / lu, bevel / lw
    ring = lambda x, b: np.concatenate([[0, 0, b * 0.35, b], x[1:-1] * (1 - 2 * b * 1.6) + b * 1.6, [1 - b, 1 - b * 0.35, 1, 1]])
    side = lambda m: np.concatenate([[-1, 0, 0.72, 1], np.ones(m - 2), [1, 0.72, 0, -1]]); uu, ww = ring(u, bu), ring(w, bw); hu, hw = side(n[0]), side(n[1]); U, W = np.meshgrid(uu, ww); E = np.minimum(hu[None], hw[:, None])
    lifted = lift + np.where(E < 0, -lift - 0.001, (thick - bevel) + bevel * np.maximum(E, 0)) + crown * np.sin(math.pi * np.clip(U, 0, 1)) ** 0.6 * np.sin(math.pi * np.clip(W, 0, 1)) ** 0.6 * (E >= 0.99) + flare * W ** 2 * (E >= 0) + ridge * np.maximum(0, 1 - np.abs(U - 0.5) / 0.10) * (E >= 0.99)
    o = grid(name, surface(U, W, lifted)); k = U.shape; l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi)
    su, sw = uu, ww; pad = 0.0035; su = (su * lu + pad * np.select([hu < 0], [np.where(uu < 0.5, -1, 1)], 0)); sw = (sw * lw + pad * np.select([hw < 0], [np.where(ww < 0.5, -1, 1)], 0)); SU, SW = np.meshgrid(su, sw); full = (lu + 2 * pad, lw + 2 * pad)
    l.data.foreach_set('uv', np.stack([(SU + pad) / full[0], 1 - (SW + pad) / full[1]], -1).reshape(-1, 2)[vi].ravel())
    ex = np.stack([SU, SW], -1).reshape(-1, 2); n0 = normals(o); c = tube.a + (tube.b - tube.a) * 0.5; p = points(o)
    if np.median((((p - c) - ((p - c) @ tube.ax)[:, None] * tube.ax) * n0).sum(1)) < 0: o.data.flip_normals()
    METAL[name] = dict(size=(lu, lw), full=full, pad=pad, trim=trim, glow=glow, rivets=rivets, tone=tone)
    out = [o]
    if both: out.append(mirrored(o))
    for i, x in enumerate(out):
        b = bone if i == 0 or bone is None else {k.replace('Left', 'Right'): v for k, v in bone.items()}
        if b is None: weights_from(x, suit)
        else:
            for g, q in b.items(): (x.vertex_groups.get(g) or x.vertex_groups.new(name=g)).add(list(range(len(x.data.vertices))), q, 'REPLACE')
    if both: ex = np.vstack([ex, ex]); o = join(name, out)
    PLATES.append((o, ex, full)); return o
def mirrored(o):
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); move(c, points(o) * [-1, 1, 1]); c.data.flip_normals(); c.vertex_groups.clear(); return c

GLOW = '#5fd4ff'; COPPER, INDIGO, NIGHT = srgb('#bd7341'), srgb('#2a2f7a'), srgb('#191c46')
def paint_plate(name):
    m = METAL[name]; W, H = m['size']; T = m['trim']
    def fn(px):
        q = px.extra; x, y = q[..., 0], q[..., 1]; d = np.minimum(np.minimum(x, W - x), np.minimum(y, H - y)); p = px.p
        wear = fbm(p, 0.012); fine = noise(p * [1, 1, 0.12], 0.0012); base = [INDIGO, NIGHT, srgb('#2f3589')][m['tone']] if m['tone'] < 3 else COPPER * 0.95
        c = np.broadcast_to(base, x.shape + (3,)) * (0.80 + 0.30 * wear + 0.10 * fine)[..., None]; c = c * (1.12 - 0.35 * np.clip(y / H, 0, 1))[..., None]
        if m['tone'] != 3 and min(W, H) > 0.09:  # an inner panel, set a little lower, with short engraved traces
            k = T * 3.6; inner = ss(k - 0.0005, k + 0.0005, d); c = c * (0.66 + 0.56 * inner)[..., None]; h0 = -0.0005 * inner; tr = ss(0.0012, 0.0006, np.abs(np.abs(x - W / 2) - W * 0.5 + k + 0.006)) * (np.abs((y / 0.030) % 1 - 0.5) < 0.28) * inner; c = c * (1 - 0.45 * tr)[..., None]; h0 = h0 - 0.0004 * tr; c = mix(c, srgb('#7f88d8'), 0.55 * ss(0.0009, 0.0002, np.abs(d - k - 0.0009)))
        else: h0 = 0
        metal = np.full(x.shape, 0.55); rough = 0.36 + 0.16 * wear; h = h0 + 0.00003 * fine
        g = np.exp(-((d - T * 1.75) / 0.0007) ** 2) * (d > T); h = h - 0.0006 * g; c = c * (1 - 0.6 * g)[..., None]  # a groove inside the trim
        if m['tone'] != 3: edge = ss(0.004, 0.0, np.abs(d - T * 2.2)) * ss(0.55, 0.75, fbm(p, 0.005)); c = mix(c, srgb('#6f78c4'), 0.35 * edge)
        t = ss(T + 0.0004, T - 0.0004, d); cop = COPPER * (0.78 + 0.34 * wear + 0.14 * fine)[..., None]; cop = mix(cop, srgb('#ffd3a0'), 0.75 * ss(0.0018, 0.0002, np.abs(d - 0.0012))); cop = mix(cop, srgb('#5a2f1c'), 0.55 * ss(0.62, 0.85, fbm(p + 3, 0.018)))
        c, metal, rough, h = mix(c, cop, t), metal + (0.95 - metal) * t, rough + (0.27 + 0.18 * wear - rough) * t, h + 0.0008 * t
        if m['rivets']:
            nx, ny = max(1, round(W / 0.045)), max(1, round(H / 0.045)); i = T * 3.0; r = np.full(x.shape, 1.0)
            for a in {i, W - i}:
                for b in np.linspace(i, H - i, 2): r = np.minimum(r, np.hypot(x - a, y - b))
            s = ss(0.0026, 0.0020, r); c, h = mix(c, COPPER * 1.1, s), h + 0.0010 * np.sqrt(np.clip(1 - (r / 0.0026) ** 2, 0, 1)); metal = metal + (0.95 - metal) * s; c = c * (1 - 0.5 * ss(0.0040, 0.0026, r) * (1 - s))[..., None]
        for line in m['glow']:
            e, _ = polyline(np.stack([x / W, y / H], -1) * [W, H], np.array(line) * [W, H]); a = ss(0.0042, 0.0034, e); c = mix(c, COPPER * 0.75, a); h = h - 0.0006 * ss(0.0030, 0.0022, e); a = ss(0.0026, 0.0018, e); c = mix(c, srgb(GLOW), a); metal, rough = metal * (1 - a), rough + (0.4 - rough) * a
        return np.clip(c, 0, 1), h, rough, metal
    return fn

skin_suit = tree(suit); full_suit = suit; sh, el, wr = J['l-shoulder'], J['l-elbow'], J['l-hand']; hip, kn, an = J['l-upper-leg'] if 'l-upper-leg' in J else at(0.095, -0.01, 0.90), J['l-knee'], J['l-ankle']
Z = lambda z: (z - 0.92 * TALL) / ((1.50 - 0.92) * TALL)
torso = Tube(skin_suit, (0, -0.012, 0.92 * TALL), (0, -0.012, 1.50 * TALL), hull=True, reach=0.19 * TALL, soft=(2, 1))
upper = Tube(skin_suit, sh, el, ref=(1, 0, 1), reach=0.09); fore = Tube(skin_suit, el, wr, ref=(1, 0, 1), reach=0.09); thigh = Tube(skin_suit, hip, kn, reach=0.12); shin = Tube(skin_suit, kn, an, reach=0.10)

near_skin = Tube(skin_suit, torso.a, torso.b, reach=0.19 * TALL, soft=(2, 1)); torso.R += (near_skin.R - torso.R) * ss(0.76, 0.90, np.linspace(0, 1, 41))[:, None]
# chest, back, stomach, belt
plate('chest', torso, [-50, -58, -74, -66], [50, 58, 74, 66], [0.93, 0.965, 0.955, 0.925, 0.955, 0.965, 0.93], [0.52, 0.49, 0.455, 0.43, 0.455, 0.49, 0.52], thick=0.009, lift=0.004, crown=0.006, n=(34, 20), ridge=0.003, both=False,
      glow=([(0.5, 0.68), (0.5, 0.93)], [(0.46, 0.52), (0.36, 0.42), (0.22, 0.40), (0.12, 0.10)], [(0.54, 0.52), (0.64, 0.42), (0.78, 0.40), (0.88, 0.10)]))
plate('back', torso, [128, 112, 108, 118], [232, 248, 252, 242], [0.95, 0.965, 0.965, 0.965, 0.95], [0.50, 0.47, 0.44, 0.47, 0.50], thick=0.008, crown=0.005, n=(24, 16), ridge=0.004, both=False, glow=([(0.42, 0.12), (0.42, 0.45), (0.5, 0.60), (0.5, 0.95)], [(0.58, 0.12), (0.58, 0.45), (0.5, 0.60)]))
for i, (a, b, s) in enumerate(((0.43, 0.345, 46), (0.335, 0.25, 43), (0.24, 0.155, 40))):
    plate(f'waist{i}', torso, [-s, -s + 4], [s, s - 4], [a + 0.05, a + 0.02, a, a + 0.02, a + 0.05], [b + 0.05, b + 0.02, b, b + 0.02, b + 0.05], thick=0.006, lift=0.003 - 0.0006 * i, crown=0.002, n=(20, 6), both=False, rivets=False, trim=0.0035, ridge=0.002, tone=1)
    plate(f'spine{i}', torso, [180 - s * 0.55] * 2, [180 + s * 0.55] * 2, [a + 0.045, a + 0.02, a + 0.045], [b + 0.045, b + 0.02, b + 0.045], thick=0.006, lift=0.003, crown=0.002, n=(12, 6), both=False, rivets=False, trim=0.0035, tone=1)
hips = Tube(skin_suit, (0, 0.0, 0.80 * TALL), (0, -0.008, 1.02 * TALL), hull=True, reach=0.24 * TALL, soft=(2, 2), grow=0.002)
plate('belt', hips, [-179.5] * 2, [179.5] * 2, [0.86, 0.80, 0.76, 0.80, 0.86], [0.70, 0.62, 0.57, 0.62, 0.70], thick=0.007, lift=0.004, crown=0.001, n=(56, 5), both=False, trim=0.006, rivets=False, tone=1)
plate('buckle', hips, [-17, -11], [17, 11], [0.80, 0.85, 0.80], [0.60, 0.50, 0.60], thick=0.007, lift=0.012, crown=0.004, n=(10, 9), both=False, trim=0.0045, rivets=False, tone=3, glow=([(0.5, 0.2), (0.38, 0.5), (0.62, 0.5), (0.5, 0.8)],))
plate('tasset', hips, [40, 52], [104, 92], [0.63, 0.62, 0.63], [0.16, 0.02, 0.10], thick=0.007, lift=0.009, crown=0.005, n=(14, 12), flare=0.016, bone={'Hips': 0.55, 'LeftUpLeg': 0.45}, glow=([(0.5, 0.16), (0.5, 0.55), (0.36, 0.80)],))
plate('tasset2', hips, [58, 62], [90, 84], [0.60, 0.60], [0.34, 0.26, 0.34], thick=0.006, lift=0.020, crown=0.003, n=(8, 7), flare=0.006, bone={'Hips': 0.6, 'LeftUpLeg': 0.4}, trim=0.004, rivets=False, tone=3)

# shoulders: two lames over a dome
class Dome:
    """A flattened ball patch: angle and v become sideways and downward turns away from the pole."""
    def __init__(self, c, pole, down, size): self.c, self.p = np.array(c, float), unit(np.array(pole, float)); d = np.array(down, float); self.d = unit(d - self.p * (d @ self.p)); self.s = np.cross(self.d, self.p); self.size = size; self.a, self.b, self.ax = self.c - 1e-3 * self.d, self.c + 1e-3 * self.d, np.zeros(3)
    def at(self, ang, v, h=0.0): a, b = np.radians(ang), np.radians((np.asarray(v, float) - 0.5) * 180); q = np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], -1); n = q; q = q * self.size; k = q + n * np.asarray(h)[..., None]; return self.c + k[..., :1] * self.s + k[..., 1:2] * self.d + k[..., 2:] * self.p
arm = unit(el - sh); dome = Dome(sh + arm * 0.018 + [0.0, 0, 0.004], unit(at(1, 0, 0.75)), arm, (0.068, 0.082, 0.066))
B = {'LeftArm': 1}  # rigid: the dome turns around the joint, so the plates ride up with the arm
plate('pauldron3', dome, [-62, -56], [62, 56], [0.66, 0.68, 0.66], [0.92, 0.98, 0.92], thick=0.006, lift=-0.004, crown=0.002, n=(16, 7), bone=B, rivets=False, trim=0.004, tone=1)
plate('pauldron2', dome, [-68, -66], [68, 66], [0.50, 0.50], [0.76, 0.81, 0.76], thick=0.007, lift=0.003, crown=0.003, n=(18, 8), bone=B, rivets=False, flare=0.003)
plate('pauldron', dome, [-60, -76], [60, 76], [0.17, 0.10, 0.17], [0.60, 0.65, 0.60], thick=0.009, lift=0.011, crown=0.006, n=(20, 14), bone=B, ridge=0.004, flare=0.004, glow=([(0.5, 0.22), (0.5, 0.80)], [(0.5, 0.45), (0.28, 0.72)], [(0.5, 0.45), (0.72, 0.72)]))
# arms: a band, the gauntlet and its fin, the back of the hand
plate('armband', upper, [-179] * 2, [179] * 2, [0.60] * 2, [0.74] * 2, thick=0.005, lift=0.002, crown=0.001, n=(28, 4), bone={'LeftArm': 1}, trim=0.004, rivets=False, tone=3)
plate('elbow', fore, [-160, -150], [-20, -30], [-0.02, -0.12, -0.02], [0.10, 0.18, 0.10], thick=0.006, lift=0.008, crown=0.008, n=(12, 9), bone={'LeftForeArm': 0.75, 'LeftArm': 0.25}, rivets=False, tone=0)
plate('gauntlet', fore, [-179] * 2, [179] * 2, [0.30, 0.20, 0.26, 0.20, 0.30], [0.90] * 2, thick=0.007, lift=0.004, crown=0.001, n=(32, 12), bone={'LeftForeArm': 1}, rivets=False, tone=1)
plate('gauntlet2', fore, [-58, -40], [58, 40], [0.12, 0.05, 0.12], [0.84, 0.90, 0.84], thick=0.008, lift=0.012, crown=0.006, n=(14, 16), bone={'LeftForeArm': 1}, ridge=0.003, glow=([(0.5, 0.18), (0.5, 0.86)], [(0.5, 0.36), (0.30, 0.52), (0.30, 0.74)], [(0.5, 0.36), (0.70, 0.52), (0.70, 0.74)]))
# legs
plate('thigh', thigh, [-128, -112], [-28, -44], [0.36, 0.30, 0.34], [0.74, 0.80, 0.74], thick=0.007, lift=0.003, crown=0.005, n=(16, 14), bone={'LeftUpLeg': 1}, glow=([(0.66, 0.14), (0.66, 0.55), (0.45, 0.84)],))
plate('knee2', thigh, [-54, -48], [54, 48], [0.83, 0.79, 0.83], [0.96, 0.98, 0.96], thick=0.005, lift=0.004, crown=0.002, n=(16, 6), bone={'LeftUpLeg': 0.8, 'LeftLeg': 0.2}, rivets=False, tone=1, trim=0.004)
plate('greave', shin, [-92, -78, -70], [92, 78, 70], [0.20, 0.13, 0.08, 0.13, 0.20], [0.86, 0.90, 0.86], thick=0.008, lift=0.007, crown=0.004, n=(26, 18), bone={'LeftLeg': 1}, ridge=0.005, glow=([(0.5, 0.30), (0.5, 0.86)], [(0.40, 0.22), (0.24, 0.40), (0.24, 0.72)], [(0.60, 0.22), (0.76, 0.40), (0.76, 0.72)]))
plate('knee', shin, [-50, -56, -40], [50, 56, 40], [-0.10, -0.13, -0.10], [0.13, 0.19, 0.13], thick=0.008, lift=0.011, crown=0.013, n=(14, 12), bone={'LeftUpLeg': 0.4, 'LeftLeg': 0.6}, rivets=False, ridge=0.004, glow=([(0.5, 0.25), (0.38, 0.5), (0.62, 0.5), (0.5, 0.75)],))

plate('bootcuff', shin, [-179] * 2, [179] * 2, [0.40] * 2, [0.50] * 2, thick=0.005, lift=0.010, crown=0.001, n=(26, 4), bone={'LeftLeg': 1}, trim=0.004, rivets=False, tone=3)
plate('ankle', shin, [-70, -56], [70, 56], [0.88, 0.86, 0.88], [1.06, 1.12, 1.06], thick=0.006, lift=0.010, crown=0.003, n=(14, 8), bone={'LeftLeg': 0.35, 'LeftFoot': 0.65}, rivets=False, flare=0.012, tone=1, trim=0.004)

# collar: a standing ring, open at the front
neck = Tube(tree(head), (0, J['neck'][1] - 0.012, 1.44 * TALL), (0, J['head'][1] + 0.01, 1.585 * TALL), hull=True, reach=0.12, soft=(3, 3))
def collar():
    a = np.linspace(24, 336, 53); f = np.abs(a - 180) / 156; low = 0.02+ 0 * f; high = 0.60 - 0.10 * f ** 2 + 0.10 * ss(0.62, 0.86, f) - 0.10 * ss(0.9, 1, f); rows = []
    for s, h in ((-0.02, 0.016), (0.30, 0.019), (0.65, 0.022), (0.93, 0.026), (0.985, 0.0265), (1.0, 0.0245), (0.985, 0.0215), (0.93, 0.020), (0.65, 0.0155), (0.25, 0.012)):
        v = low + (high - low) * s; p = neck.at(a, v, 0.0); axis = neck.a + (neck.b - neck.a) * v[:, None]; d = unit(p - axis); rows.append(axis + d * (0.050 + 0.35 * (np.linalg.norm(p - axis, axis=1) - 0.050) + h + 0.006)[:, None] + [0, 0.0, 0])
    o = grid('collar', np.array(rows)); W = 0.42; k = 10; e = np.stack([np.tile(np.linspace(0, W, 53), k), np.repeat([0.001, 0.02, 0.045, 0.066, 0.070, 0.0715, 0.073, 0.077, 0.10, 0.13], 53)], 1); l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.stack([e[:, 0] / W, 1 - e[:, 1] / 0.131], 1)[vi].ravel()); weights_from(o, suit)
    for v in o.data.vertices:  # stands on the chest, bends only a little with the neck
        i = v.index; s = 0.30 * min(1, e[i, 1] / 0.07)
        for g in list(o.vertex_groups): g.remove([i])
        (o.vertex_groups.get('Spine') or o.vertex_groups.new(name='Spine')).add([i], 1 - s, 'REPLACE'); (o.vertex_groups.get('neck') or o.vertex_groups.new(name='neck')).add([i], s, 'REPLACE')
    METAL['collar'] = dict(size=(W, 0.0725), trim=0.005, glow=([(0.06, 0.45), (0.30, 0.45), (0.36, 0.62), (0.64, 0.62), (0.70, 0.45), (0.94, 0.45)],), rivets=False, tone=0); PLATES.append((o, e, (W, 0.131))); return o
collar()

# conductors: copper rails with a glowing core that run over the fabric
RAILS = []
def rail(path, bone=None, width=0.0042, both=True, target=None, off=0.0006):
    """path: points that are first laid onto the suit."""
    t = target or skin_suit; path = np.array(path, float); s = np.linspace(0, len(path) - 1, max(8, int(np.linalg.norm(np.diff(path, axis=0), axis=1).sum() / 0.016))); P = np.stack([np.interp(s, range(len(path)), path[:, i]) for i in range(3)], 1); N = []
    for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    for i, p in enumerate(P): q, n, _, _ = t.find_nearest(Vector(p)); P[i] = q + n * off; N.append(n)
    N = np.array(N); T = unit(np.gradient(P, axis=0)); B = np.cross(T, N); prof = ((-1.15, -0.4), (-0.9, 0.55), (-0.42, 0.62), (0, 0.95), (0.42, 0.62), (0.9, 0.55), (1.15, -0.4)); G = np.stack([P + B * width * x + N * width * y for x, y in prof], 1); o = grid('rail', G)
    l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); uv = np.array([((j + 0.5) / 7, 0.05 + 0.9 * (i / (len(P) - 1))) for i in range(len(P)) for j in range(7)]); l.data.foreach_set('uv', uv[vi].ravel())
    c = P.mean(0); 
    if ((points(o) - P.repeat(7, 0)) * normals(o)).sum() < 0: o.data.flip_normals()
    for x in [o] + ([mirrored(o)] if both else []): weights_from(x, suit); RAILS.append(x)
tq = lambda tube, *pts: [tube.at(np.array(a, float), np.array(v, float), 0.0) for a, v in pts]
rail(tq(torso, (62, 0.50), (70, 0.38), (66, 0.26), (74, 0.10)))
rail(tq(torso, (118, 0.48), (122, 0.34), (112, 0.20), (118, 0.08)))
rail(tq(upper, (20, 0.42), (24, 0.58), (8, 0.78), (0, 1.0)) + tq(fore, (0, 0.05)))
rail(tq(thigh, (-10, 0.16), (-16, 0.36), (-22, 0.62), (-10, 0.80)))
rail(tq(thigh, (-150, 0.12), (-146, 0.40), (-160, 0.70), (-168, 0.95)) + tq(shin, (-168, 0.12), (-150, 0.4), (-150, 0.8)))

# the spark gap on the chest: two copper prongs around a glowing crystal
def gem():
    c = torso.at(np.array(0.0), np.array(0.655), 0.021); v = [c + [x * 0.019, y, z * 0.031] for x, z, y in ((0, 1.25, 0.004), (1, 0.35, 0.004), (1, -0.35, 0.004), (0, -1.25, 0.004), (-1, -0.35, 0.004), (-1, 0.35, 0.004), (0, 0.6, -0.007), (0.5, 0.16, -0.007), (0.5, -0.16, -0.007), (0, -0.6, -0.007), (-0.5, -0.16, -0.007), (-0.5, 0.16, -0.007))]
    f = [(i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6) for i in range(6)] + [(6, 11, 10, 9, 8, 7)]; o = mesh('gem', v, f); fr = []
    for d in (1, -1):
        P = np.array([c + [x * 0.0245 * d, y, z * 0.031] for x, z, y in ((0.14, 1.62, 0.000), (0.62, 1.15, -0.002), (1.08, 0.50, -0.003), (1.16, 0, -0.003), (1.08, -0.50, -0.003), (0.62, -1.15, -0.002), (0.14, -1.62, 0.000))]); T = unit(np.gradient(P, axis=0)); F = np.tile([0, -1.0, 0], (7, 1)); fr.append(sweep('prong', P, np.cross(T, F), F, [0.0020, 0.0040, 0.0050, 0.0055, 0.0050, 0.0040, 0.0020], [0.004] * 7))
    fr = join('prongs', fr)
    for x in (o, fr): bind_to(x, 'Spine')
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bm = bmesh.new(); bm.from_mesh(fr.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(fr.data); bm.free(); return o, fr
gem, prongs = gem()

# ---------- boots and gloves ----------
def boot():
    t = P[tights & (P[:, 0] > 0) & (P[:, 2] < 0.13)]; ys = np.linspace(t[:, 1].min() - 0.016, 0.050, 22); lo = t[t[:, 2] < 0.075]
    A = np.linspace(0, math.pi, 17); front, heel = ys[0], ys[-1]
    W = np.array([np.ptp(lo[np.abs(lo[:, 1] - y) < 0.022][:, 0]) / 2 if (np.abs(lo[:, 1] - y) < 0.022).sum() > 3 else np.nan for y in ys]); X = np.array([np.median([lo[np.abs(lo[:, 1] - y) < 0.022][:, 0].min(), lo[np.abs(lo[:, 1] - y) < 0.022][:, 0].max()]) if (np.abs(lo[:, 1] - y) < 0.022).sum() > 3 else np.nan for y in ys]); H = np.array([t[np.abs(t[:, 1] - y) < 0.014][:, 2].max() if (np.abs(t[:, 1] - y) < 0.014).any() else np.nan for y in ys])
    fill = lambda a: np.interp(ys, ys[~np.isnan(a)], a[~np.isnan(a)]); W, X, H = blur(fill(W)[:, None], 2)[:, 0], np.poly1d(np.polyfit(ys, fill(X), 1))(ys), blur(fill(H)[:, None], 2)[:, 0]
    end = np.sqrt(np.clip(1 - np.clip((front + 0.040 - ys) / 0.040, 0, 1) ** 2.4, 0.0, 1)) * np.sqrt(np.clip(1 - np.clip((ys - heel + 0.034) / 0.034, 0, 1) ** 2.4, 0.0, 1)); W = (np.maximum(W, 0.034) + 0.007) * np.maximum(end, 0.06); H = (np.maximum(np.minimum(H, 0.125), 0.045) + 0.008) * np.maximum(end, 0.12) ** 0.7
    pw = lambda v, e: np.sign(v) * np.abs(v) ** e
    up = [[(x + w * pw(math.cos(a), 0.75), y, 0.004 + h * pw(math.sin(a), 0.80)) for a in A] for x, y, w, h in zip(X, ys, W, H)]; o = grid('upper', up)
    sw = W + 0.005; S = [[(x + w * k, y - 0.005 * (y < 0) + 0.004 * (y > 0), z) for k, z in ((0, -0.022), (-0.9, -0.022), (-1, -0.017), (-1.03, 0.004), (-0.96, 0.009), (-0.80, 0.010), (0.80, 0.010), (0.96, 0.009), (1.03, 0.004), (1, -0.017), (0.9, -0.022), (0, -0.022))] for x, y, w in zip(X, ys, sw)]; s = grid('sole', S)
    cap = grid('toecap', [[(x + (w + 0.0035) * pw(math.cos(a), 0.75), y - 0.003, 0.004 + (h + 0.0035) * pw(math.sin(a), 0.80)) for a in A] for x, y, w, h in zip(X[:6], ys[:6], W[:6], H[:6])])
    out = []
    for q in (o, s, cap):
        pass
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        if sum((f.calc_center_median() - c).dot(f.normal) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(q.data); bm.free(); r = mirrored(q)
        for b, d in ((q, 'Left'), (r, 'Right')):
            y = points(b)[:, 1]; k = ss(ball + 0.02, ball - 0.02, y); f, g = b.vertex_groups.new(name=d + 'Foot'), b.vertex_groups.new(name=d + 'ToeBase'); [(f.add([i], 1 - w, 'REPLACE'), g.add([i], w, 'REPLACE')) for i, w in enumerate(k)]
        out.append(join(q.name, [q, r]))
    return out
ball = J['l-foot-1'][1]; upper_boot, sole, toecap = boot(); TOE_END = points(toecap)[:, 1].max()
A = np.linspace(-180, 180, 33); rows = [shin.at(A, np.full(33, v), h) for v, h in ((1.02, 0.012), (0.93, 0.009), (0.84, 0.008), (0.72, 0.008), (0.60, 0.008), (0.50, 0.009), (0.44, 0.011), (0.425, 0.0105), (0.44, 0.006))]; o = grid('shaft', rows); o.data.flip_normals() if ((points(o) - an) * normals(o))[:, :2].sum() < 0 else None; r = mirrored(o); bind_to(o, 'LeftLeg'); bind_to(r, 'RightLeg'); shaft = join('shaft', [o, r])
gloves = []
for d, n in ((1, 'Left'), (-1, 'Right')):
    s = (P - wr * [d, 1, 1]) @ (unit(wr - el) * [d, 1, 1]); g = take(human, skin & (s > -0.05) & (P[:, 0] * d > 0.3), 'glove'); relax(g, 3, 0.8); move(g, points(g) + normals(g) * 0.0016); gloves.append(g)
glove = join('gloves', gloves); apply(glove, 'DECIMATE', ratio=0.72)

def drop_hidden():
    p = points(suit); q = np.abs(p[:, 0]); r = p.copy(); r[:, 0] = q; fa = ((r - el) @ (wr - el)) / ((wr - el) @ (wr - el)); lg = ((r - kn) @ (an - kn)) / ((an - kn) @ (an - kn))
    ang = np.degrees(np.arctan2(p[:, 0], -(p[:, 1] - torso.a[1]))); v = (p[:, 2] - torso.a[2]) / torso.len; front = (np.abs(ang) < 50) & (v > 0.56) & (v < 0.90); back = (np.abs(ang) > 125) & (v > 0.54) & (v < 0.92)
    gone = ((fa > 0.36) & (q > 0.3)) | ((lg > 0.56) & (p[:, 2] < kn[2])) | ((front | back) & (q < 0.13)); bm = bmesh.new(); bm.from_mesh(suit.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(gone[x.index] for x in f.verts)], context='FACES'); bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS'); bm.to_mesh(suit.data); bm.free()

# ---------- the coat tail: one side only, from the left hip round the back to the right ----------
def tail():
    na, nv = 40, 22; a = np.linspace(108, 258, na); s = np.linspace(0, 1, nv)[:, None]; side = (a - 108) / 150; long = 0.34 + 0.36 * ss(0.05, 0.75, side) - 0.22 * ss(0.80, 1.0, side)
    z0 = hips.at(a, np.full(na, 0.66), 0.012); d = z0 - [0, hips.a[1], 0]; d[:, 2] = 0; d = unit(d); fold = np.sin(side * 2 * math.pi * 5.5 + 0.6); G = []
    for q in np.linspace(0, 1, nv): G.append(z0 + d * (0.006 + 0.062 * q ** 0.8 + 0.055 * q * long / 0.7 + 0.026 * fold * q ** 0.9)[:, None] + np.stack([0 * a, 0 * a, -long * q * TALL], 1))
    G = np.array(G); o = grid('tail', G); n = normals(o)
    if (n * d[None].repeat(nv, 0).reshape(-1, 3)).sum() < 0: o.data.flip_normals(); n = -n
    b = grid('lining', (points(o) - n * 0.0035).reshape(nv, na, 3)); 
    if (normals(b) * n).sum() > 0: b.data.flip_normals()
    ex = np.stack([np.tile(side, nv), np.repeat(np.linspace(0, 1, nv), na), np.tile(long, nv)], 1)
    for x in (o, b):
        l = x.data.uv_layers.new(name='loc'); vi = np.empty(len(x.data.loops), int); x.data.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.stack([ex[:, 0], 1 - ex[:, 1]], 1)[vi].ravel()); p = points(x); g = {k: x.vertex_groups.new(name=k) for k in ('Hips', 'LeftUpLeg', 'RightUpLeg')}
        for i, (c, e) in enumerate(zip(p, ex)): w = 0.55 * ss(0.05, 0.6, e[1]); r = float(ss(-0.10, 0.10, c[0])); g['Hips'].add([i], 1 - w, 'REPLACE'); g['LeftUpLeg'].add([i], w * r, 'REPLACE'); g['RightUpLeg'].add([i], w * (1 - r), 'REPLACE')
    return o, b, ex
coat, lining, coat_ex = tail()

hp = points(head)
# ---------- hair: parted, combed back over the ears into one long braid over the left shoulder ----------
C0 = at(0, (hp[hp[:, 2] > EYE[2]][:, 1].min() + hp[hp[:, 2] > EYE[2]][:, 1].max()) / 2, EYE[2] + 0.018); skull = tree(head)
def on_head(d, h=0.0):
    """The point of the head in direction d from its middle, lifted by h."""
    d = unit(np.asarray(d, float)); r = np.array([(skull.ray_cast(Vector(C0 + q * 0.3), Vector(-q), 0.3)[3] or 0.2) for q in d]); return C0 + d * (0.3 - r + h)[:, None]
def way(az, el): az, el = np.radians(az), np.radians(el); return np.stack([np.sin(az) * np.cos(el), -np.cos(az) * np.cos(el), np.sin(el)], -1)  # az 0 = front, 90 = her left; el = up
def slerp(a, b, t): o = np.arccos(np.clip((a * b).sum(-1), -0.99999, 0.99999))[..., None]; return (np.sin((1 - t) * o) * a + np.sin(t * o) * b) / np.sin(o)
# where the strands start (along the parting, then down the hairline to the nape) and which side they pass; angles for her left side
START = np.array([[179, 62], [178, 76], [100, 89.3], [6, 78], [2.5, 60], [2, 45], [11, 42.5], [22, 39], [33, 33], [42, 24], [48, 13], [53, 2], [59, -9], [66, -15], [74, -12], [86, -9], [100, -12], [112, -26], [120, -38], [132, -50], [152, -56], [178, -57]], float)
PASS = np.array([[176, 25], [160, 32], [128, 36], [92, 38], [76, 34], [69, 29], [70, 27], [73, 23], [78, 19], [84, 15], [89, 11], [94, 7], [98, 2], [102, -3], [106, -7], [112, -10], [118, -16], [127, -20], [134, -30], [142, -39], [154, -45], [170, -48]], float)
KNOT = way(np.array(168.0), np.array(-42.0))  # the braid starts here, low at the back and a little to her left
def spread_u(A, n): u = np.linspace(0, len(A) - 1, n); return np.stack([np.interp(u, range(len(A)), A[:, i]) for i in range(A.shape[1])], 1)
def comb(side, nu=84, ns=23):
    """One half of the hair as a grid: columns are strands, rows run from the hairline to the braid. The surface is ridged like combed hair."""
    w = lambda A: (lambda q: way(q[:, 0], q[:, 1]) * [side, 1, 1])(spread_u(A, nu)); a, m = w(START), w(PASS); a = unit(blur(a[:, None], 2)[:, 0]); m = unit(blur(m[:, None], 4)[:, 0]); k = np.broadcast_to(KNOT, a.shape); u = np.linspace(0, 1, nu); rows = []
    ph = rnd.uniform(0, 6.28, 6); ridge = sum(np.sin(u * f + ph[i]) * g for i, (f, g) in enumerate(((38, 0.45), (71, 0.35), (127, 0.3), (190, 0.25)))); part = np.exp(-((u - 0.0) / 0.31) ** 8); low = ss(0.50, 0.60, u)  # 1 along the parting, 1 beside and behind the ear
    for s in np.linspace(0, 1, ns) ** 1.25:
        d = unit(slerp(slerp(a, m, s), slerp(m, k, s), s)); lift = -0.001 - 0.003 * low + 0.0045 * ss(0.0, 0.06, s) * (1 - 0.6 * low) + 0.0092 * (1 - low) * ss(0.0, 0.30, s) + 0.0110 * low * ss(0.05, 0.55, s) * (1 - 0.35 * ss(0.7, 1, s)) + 0.0022 * part * ss(0.0, 0.10, s) * (1 - s); rows.append(on_head(d, lift + 0.0016 * ridge * ss(0.02, 0.25, s) * (1 - 0.4 * s)))
    G = np.array(rows); 
    for _ in range(2): G[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4
    o = grid('comb', G); l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.stack([np.tile(u, ns) * 0.86, 1 - np.repeat(np.linspace(0, 1, ns) ** 1.25, nu)], 1)[vi].ravel())
    if ((points(o) - C0) * normals(o)).sum() < 0: o.data.flip_normals()
    return o, G
def ribbon(name, P, width, thick, u0=0.0, u1=0.86, sides=5, tip=0.08, normal=None, start=0.35):
    """A tapered lock along P."""
    P = np.asarray(P, float); T = unit(np.gradient(P, axis=0)); N = unit(P - C0) if normal is None else normal; N = unit(N - T * (N * T).sum(1)[:, None]); B = np.cross(T, N); s = np.linspace(0, 1, len(P)); w = width / 2 * (start + (1 - start) * ss(0, 0.25, s)) * (1 - (1 - tip) * ss(0.45, 1.0, s)); A = np.linspace(0, 2 * math.pi, sides + 1); V, uv = [], []
    for i in range(len(P)): V.append(P[i] + B[i] * (np.cos(A) * w[i])[:, None] + N[i] * (np.sin(A) * thick / 2 * (w[i] / width * 2) ** 0.8 + thick * 0.25 * (1 - np.cos(A) ** 2))[:, None]); uv += [(u0 + (u1 - u0) * (0.5 - math.cos(q) / 2), 1 - s[i]) for q in A]
    o = grid(name, np.array(V)); l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.array(uv)[vi].ravel())
    if ((points(o) - np.repeat(P, sides + 1, 0)) * normals(o)).sum() < 0: o.data.flip_normals()
    return o
HAIR = []
combs = [comb(1), comb(-1)]
for (o, G), d in zip(combs, (1, -1)):
    bind_to(o, 'Head'); HAIR.append(o); nu = G.shape[1]
    for k in range(34):  # loose locks that lie on the combed surface and break its smoothness
        u = (k + rnd.uniform(0.1, 0.9)) / 34; s0, s1 = rnd.uniform(0.0, 0.22), rnd.uniform(0.75, 1.0); s = np.linspace(s0, s1, 12); q = np.clip(u + rnd.normal(0, 0.010) * (s - s0) / (s1 - s0), 0, 1) * (nu - 1); r = s * (G.shape[0] - 1)
        i, j = np.minimum(r.astype(int), G.shape[0] - 2), np.minimum(q.astype(int), nu - 2); f, g = (r - i)[:, None], (q - j)[:, None]; p = (G[i, j] * (1 - f) + G[i + 1, j] * f) * (1 - g) + (G[i, j + 1] * (1 - f) + G[i + 1, j + 1] * f) * g; p = p + unit(p - C0) * (0.0004 + 0.0014 * np.sin(np.linspace(0, math.pi, 12)))[:, None]
        c = rnd.uniform(0, 0.66); o = ribbon('lock', p, rnd.uniform(0.007, 0.013), 0.0026, c, c + 0.2, sides=4, tip=0.15); bind_to(o, 'Head'); HAIR.append(o)
# strands that frame the face
face = lambda pts: np.stack([np.interp(np.linspace(0, 1, 15), np.linspace(0, 1, len(pts)), np.array(pts)[:, i]) for i in range(3)], 1)
def smooth(p, n=3):
    p = p.copy()
    for _ in range(n): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return p
E0 = EYE
FRAME = []
for d, items in ((1, ((0, 0.0, 0.011, 1.0), (2.5, 0.002, 0.008, 0.85), (-3, 0.001, 0.005, 0.66))), (-1, ((1, 0.0, 0.010, 0.84), (4, 0.002, 0.007, 1.0)))):
    for da, dh, w, l in items:
        A = np.array([(20 + da, 45, 0.005), (31 + da, 40, 0.013), (43 + da, 28, 0.015), (52 + da, 12, 0.009), (55 + da, -6, 0.007), (54 + da, -24, 0.007), (51 + da, -40, 0.010), (50 + da, -51, 0.018)]); A = spread_u(A, 17)[:max(6, int(17 * l))]; q = smooth(on_head(way(A[:, 0], A[:, 1]), A[:, 2] + dh), 4); c = rnd.uniform(0, 0.6)
        o = ribbon('frame', q * [d, 1, 1], w, 0.003, c, c + 0.22, tip=0.05, start=0.5); bind_to(o, 'Head'); FRAME.append(o)
for d in (1, -1):  # short wisps in front of the ear
    for a0, a1, l, w in ((60, 64, 0.8, 0.006), (64, 68, 1.0, 0.007), (69, 72, 0.6, 0.005)):
        k = np.linspace(0, 1, 9); q = on_head(way(a0 + (a1 - a0) * k + 3 * np.sin(k * 3), 0 - 40 * l * k), 0.006 - 0.003 * k); o = ribbon('frame', q * [d, 1, 1], w, 0.002, 0.2, 0.4, tip=0.05, start=0.7); bind_to(o, 'Head'); FRAME.append(o)
frame = join('frame', FRAME)

# the braid's middle line: from the nape over the shoulder and down the chest, resting on the armour
body_top = tree(suit, *[p[0] for p in PLATES if p[0].name in ('chest', 'back', 'collar', 'pauldron', 'waist0', 'waist1', 'waist2')])
k0 = on_head(KNOT[None], 0.004)[0]; way_pts = [k0, k0 + [0.020, 0.020, -0.020], at(0.055, 0.045, 1.452 * TALL), at(0.084, 0.010, 1.432 * TALL), at(0.088, -0.045, 1.415 * TALL), at(0.080, -0.110, 1.360 * TALL), at(0.074, -0.150, 1.290 * TALL), at(0.074, -0.165, 1.20 * TALL), at(0.078, -0.160, 1.10 * TALL), at(0.082, -0.155, 1.03 * TALL)]
n = 104; way_pts = np.array(way_pts); g = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(way_pts, axis=0), axis=1))]); M = np.stack([np.interp(np.linspace(0, g[-1], n), g, way_pts[:, i]) for i in range(3)], 1); half = np.interp(np.linspace(0, 1, n), [0, 0.08, 0.5, 0.92, 1], [0.021, 0.0215, 0.0195, 0.0150, 0.0125]); M = smooth(M, 60)
UP = np.zeros_like(M)
for _ in range(6):
    for i, p in enumerate(M):
        h, no, _, ds = body_top.find_nearest(Vector(p)); v = Vector(p) - h; gap = half[i] * 0.62
        if v.dot(no) < gap and ds < 0.08: M[i] = np.array(h + no * gap)
        UP[i] = no
    M[1:] = smooth(M, 12)[1:]
for _ in range(20): UP[1:-1] = (UP[:-2] + 2 * UP[1:-1] + UP[2:]) / 4
TT = unit(np.gradient(M, axis=0)); UP = unit(UP - TT * (UP * TT).sum(1)[:, None]); SIDE = np.cross(TT, UP); arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))]); phi = np.concatenate([[0], np.cumsum(np.diff(arc) / (half[1:] * 4.3))]) * 2 * math.pi * 0.66
def braid_weights(o):
    p = points(o); t = KDTree(n); [t.insert(q, i) for i, q in enumerate(M)]; t.balance(); s = np.array([arc[t.find(q)[1]] for q in p]); o.vertex_groups.clear(); g = {k: o.vertex_groups.new(name=k) for k in ('Head', 'neck', 'Spine', 'Spine01')}; a = ss(0.10, 0.0, s) * 1.0; c = ss(0.28, 0.45, s) * 0.6
    for i in range(len(p)): r = float(a[i]); b = (1 - r) * float(ss(0.20, 0.06, s[i])) * 0.5; g['Head'].add([i], r, 'REPLACE'); g['neck'].add([i], b, 'REPLACE'); g['Spine'].add([i], (1 - r - b) * (1 - c[i]), 'REPLACE'); g['Spine01'].add([i], (1 - r - b) * c[i], 'REPLACE')
for k in range(3):
    f = phi + k * 2 * math.pi / 3; line3 = M + SIDE * (np.cos(f) * half * 0.62)[:, None] + UP * (np.sin(2 * f) * half * 0.34)[:, None]; T = unit(np.gradient(line3, axis=0)); N = unit(UP - T * (UP * T).sum(1)[:, None]); B3 = np.cross(T, N); A = np.linspace(0, 2 * math.pi, 8); V = np.array([line3[i] + B3[i] * (np.cos(A) * half[i] * 0.52)[:, None] + N[i] * (np.sin(A) * half[i] * 0.40)[:, None] for i in range(n)]); o = grid('plait', V)
    l = o.data.uv_layers.new(name='loc'); vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); uv = np.array([(0.86 * j / 7, 0.98 - 0.96 * abs(((arc[i] * 3.2 + k * 0.37) % 2) - 1)) for i in range(n) for j in range(8)]); l.data.foreach_set('uv', uv[vi].ravel())
    if ((points(o) - np.repeat(line3, 8, 0)) * normals(o)).sum() < 0: o.data.flip_normals()
    braid_weights(o); HAIR.append(o)
    if k == 0:  # a conductor wire plaited in
        W = line3 + N * (half * 0.42)[:, None]; o = sweep('wire', W[2:-2:2], B3[2:-2:2], N[2:-2:2], 0.0013, 0.0011); braid_weights(o); WIRE = o
end = M[-1]; down = unit(TT[-1] + [0, 0, -0.6])
for k in range(9):  # the loose end
    a = k * 2.4; r = 0.0075 * math.sqrt(k / 9); o0 = SIDE[-1] * math.cos(a) * r + UP[-1] * math.sin(a) * r; s = np.linspace(0, 1, 9)[:, None]; l = rnd.uniform(0.075, 0.105); p = end + o0 * (1 + 0.9 * np.sin(s * 2.4)) + down * s * l + SIDE[-1] * 0.012 * np.sin(s * 3 + k) * s; c = rnd.uniform(0, 0.6); o = ribbon('tuft', p, 0.012, 0.007, c, c + 0.24, tip=0.05, normal=np.tile(UP[-1] * math.sin(a + 0.4) + SIDE[-1] * math.cos(a + 0.4), (9, 1))); braid_weights(o); HAIR.append(o)
def ferrule(i, long, grow):
    """A copper sleeve around the braid."""
    P2 = M[i] + TT[i] * np.linspace(-long / 2, long / 2, 6)[:, None]; A = np.linspace(0, 2 * math.pi, 19); r = np.array([0.90, 1.06, 1.0, 1.0, 1.06, 0.90]) * grow; o = grid('ferrule', np.array([q + SIDE[i] * (np.cos(A) * half[i] * 1.10 * k)[:, None] + UP[i] * (np.sin(A) * half[i] * 0.86 * k)[:, None] for q, k in zip(P2, r)]))
    if ((points(o) - M[i]) * normals(o)).sum() < 0: o.data.flip_normals()
    braid_weights(o); return o
rings = join('rings', [ferrule(n - 3, 0.026, 1.12), ferrule(8, 0.020, 1.10)])
def earring(d):
    e = np.array([v for v in P[has_ear] if v[0] > 0]); q = e[np.argmin(e[:, 2])] + [0.0015, -0.001, 0.0035]; a = np.linspace(0, 2 * math.pi, 15)[:-1]; c = q + [0.001, 0, -0.0085]; ring = c + np.stack([0 * a, np.cos(a) * 0.0075, np.sin(a) * 0.0085], 1); o = sweep('ear', ring, np.tile([1.0, 0, 0], (14, 1)), unit(ring - c), 0.0013, 0.0011, close=True); move(o, points(o) * [d, 1, 1])
    if d < 0: o.data.flip_normals()
    bind_to(o, 'Head'); return o
ears = join('ears', [earring(1), earring(-1)])
hair = join('hair', HAIR)

# ---------- paint ----------
def picture(name):
    d = os.path.join(ASSETS, 'skins', name); i = bpy.data.images.load(os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.png')))); w, h = i.size; a = np.empty(w * h * i.channels, np.float32); i.pixels.foreach_get(a); a = a.reshape(h, w, -1)[..., :3].copy(); bpy.data.images.remove(i); return a
def sample(a, uv):
    h, w = a.shape[:2]; x, y = np.clip(uv[..., 0], 0, 1) * (w - 1), np.clip(uv[..., 1], 0, 1) * (h - 1); i, j = np.minimum(y.astype(int), h - 2), np.minimum(x.astype(int), w - 2); fy, fx = (y - i)[..., None], (x - j)[..., None]
    return (a[i, j] * (1 - fx) + a[i, j + 1] * fx) * (1 - fy) + (a[i + 1, j] * (1 - fx) + a[i + 1, j + 1] * fx) * fy
TONE, LIP = srgb('#ad744e'), srgb('#9c3f3b')
light, dark = picture('young_caucasian_female'), picture('young_african_female'); print('skins', light.shape, dark.shape)
BROW = np.array([[-0.0185, 0.0180], [-0.010, 0.0207], [0.0, 0.0236], [0.010, 0.0252], [0.0185, 0.0228], [0.0265, 0.0170]])
def paint_skin(px):
    p = px.p; a, b = sample(light, px.nat), sample(dark, px.nat); detail = a / (blur(a, int(26 * K)) + 0.02) * 0.65 + b / (blur(b, int(26 * K)) + 0.02) * 0.35; c = TONE * np.clip(detail, 0.55, 1.35) ** 0.75
    x, z = np.abs(p[..., 0]) - EYE[0], p[..., 2] - EYE[2]; front = ss(-0.02, -0.07, p[..., 1])
    c = mix(c, srgb('#c2654c'), 0.30 * front * np.exp(-((x - 0.013) / 0.021) ** 2 - ((z + 0.034) / 0.017) ** 2))  # cheeks
    c = mix(c, srgb('#bf6d50'), 0.22 * front * np.exp(-(p[..., 0] / 0.014) ** 2 - ((z + 0.036) / 0.014) ** 2))  # nose tip
    c = mix(c, srgb('#dca37c'), 0.35 * front * np.exp(-(p[..., 0] / 0.020) ** 2 - ((z - 0.045) / 0.025) ** 2))  # forehead
    lid = front * np.exp(-((x) / 0.019) ** 2 - ((z - 0.009) / 0.0085) ** 2); c = mix(c, srgb('#7d4334'), 0.55 * lid)  # eye shadow
    lp = ss(0.35, 0.65, px.extra[..., 0]); c = mix(c, LIP * (0.93 + 0.12 * noise(p * [1, 0.3, 0.3], 0.0009)[..., None]), 0.9 * lp); dz = p[..., 2] - curve[0] - curve[1] * p[..., 0] ** 2
    c = mix(c, srgb('#4a1a18'), front * lp * ss(0.0016, 0.0003, np.abs(dz))); c = mix(c, srgb('#d98078'), 0.35 * lp * np.exp(-((dz + 0.0052) / 0.0022) ** 2 - (p[..., 0] / 0.011) ** 2))
    near = px.extra[..., 1]; c = mix(c, srgb('#1a0d0b'), 0.92 * near * front)  # kajal on the lid edges
    q = np.stack([x, z], -1); d, s = polyline(q, BROW); up = q[..., 1] - np.interp(q[..., 0], BROW[:, 0], BROW[:, 1]); wide = 0.0043 * (0.42 + 0.58 * ss(0.0, 0.33, s)) * (1 - 0.82 * ss(0.40, 1.0, s)); hair = noise(np.stack([(q[..., 0] * 1.0 - up * 1.1) , up * 0.10, x * 0], -1), 0.0009)
    m = ss(1.1, 0.35, d / (wide + 1e-5)) * (0.72 + 0.42 * hair) * (0.35 + 0.65 * ss(0.0, 0.22, s)) * front * (p[..., 1] < EYE[1] + 0.02); c = mix(c, srgb('#1d120f'), np.clip(m, 0, 0.94))
    d = p - C0; az = np.degrees(np.arctan2(np.abs(d[..., 0]), -d[..., 1])); el2 = np.degrees(np.arcsin(np.clip(d[..., 2] / (np.linalg.norm(d, axis=-1) + 1e-9), -1, 1))); line = np.interp(az, START[5:, 0], START[5:, 1]); root = ss(-2.5, 2.5, el2 - line + 2.2 * (noise(p, 0.0016) - 0.5) - 1.0) ; root *= (1 - 0.75 * np.exp(-(p[..., 0] / 0.0011) ** 2) * (d[..., 2] > 0) * (el2 > line + 1)); c = mix(c, BLACK, 0.95 * root)  # the scalp under the hair
    h = 0.00006 * noise(p, 0.0011) + 0.00010 * lp * noise(p * [1, 0.25, 0.25], 0.0008); shine = np.exp(-(p[..., 0] / 0.02) ** 2 - ((z - 0.03) / 0.04) ** 2)
    return c, h, 0.56 - 0.10 * shine - 0.20 * lp + 0.05 * noise(p, 0.01), 0
def paint_eye(side):
    c0 = EYE * [side, 1, 1]
    def fn(px):
        d = px.p - c0; r = np.hypot(d[..., 0], d[..., 2] + 0.0004); a = np.arctan2(d[..., 2], d[..., 0]); I = R * 0.46; f = 0.5 + 0.5 * noise(np.stack([np.cos(a) * 9, np.sin(a) * 9, r / I * 1.2], -1), 0.55)
        c = mix(np.broadcast_to(srgb('#efe6df'), d.shape), srgb('#c79a8a'), ss(0.62, 1.0, r / R)); iris = mix(srgb('#2a120a') * f[..., None] * 1.4, srgb('#a8642c') * f[..., None] * 1.2, ss(0.35, 0.8, r / I) * (0.45 + 0.55 * ss(0.5, -0.9, np.sin(a))))
        iris = mix(iris, srgb('#140a08'), ss(0.80, 0.99, r / I)); c = mix(c, iris, ss(1.06, 0.95, r / I)); c = mix(c, srgb('#050303'), ss(0.48, 0.40, r / I)); c = c * (1 - 0.45 * ss(0.15, 0.62, d[..., 2] / R))[..., None]
        for x, z, s in ((-0.30, 0.36, 0.17), (0.30, -0.30, 0.09)): c = mix(c, [1, 1, 1], 0.95 * ss(s * 1.15, s * 0.8, np.hypot(d[..., 0] / I - x, d[..., 2] / I - z)))
        return c, 0, 0.12, 0
    return fn
def paint_suit(px):
    p = px.p; e = px.extra; rib = np.maximum.reduce([np.exp(-((p[..., 2] - kn[2]) / 0.05) ** 2), np.exp(-((np.linalg.norm(p * [0, 1, 1] + np.abs(p) * [1, 0, 0] - el, axis=-1)) / 0.07) ** 2), 0.8 * np.exp(-((p[..., 2] - 1.10 * TALL) / 0.07) ** 2) * (np.abs(p[..., 0]) < 0.2)]); rib = ss(0.25, 0.6, rib)
    arm = np.abs(p[..., 0]) > 0.21; along = np.where(arm, (np.abs(p[..., 0]) - p[..., 2]) * 0.7, p[..., 2]); r = np.abs(np.sin(along * math.pi / 0.011)); a, b = np.sin((p[..., 2] + np.abs(p[..., 0])) * 2 * math.pi / 0.0095), np.sin((p[..., 2] - np.abs(p[..., 0])) * 2 * math.pi / 0.0095); weave = ss(-0.2, 0.5, a * b)
    side = ss(0.055, 0.062, np.abs(p[..., 0])) * (np.abs(p[..., 0]) < 0.2) * (p[..., 2] > hip[2]); seam = np.exp(-((np.abs(p[..., 0]) - 0.0585) / 0.0016) ** 2) * (p[..., 2] > hip[2] - 0.35); c = np.broadcast_to(NIGHT * 0.62, p.shape) * (1 + 0.55 * side - 0.4 * seam)[..., None] * (0.86 + 0.16 * weave * (1 - rib) + 0.14 * fbm(p, 0.05))[..., None]; c = c * (1 - 0.45 * rib * (1 - r))[..., None]
    return c, 0.00035 * weave * (1 - rib) + 0.0011 * rib * r, 0.70 - 0.10 * weave, 0.05
def paint_glove(px):
    p = px.p; tip = ss(0.35, 0.7, px.extra[..., 0]); w = noise(p, 0.0022); c = np.broadcast_to(NIGHT * 0.85, p.shape) * (0.82 + 0.3 * w)[..., None]; band = ss(0.05, 0.25, px.extra[..., 0]) * (1 - ss(0.45, 0.6, px.extra[..., 0]))
    c = mix(c, COPPER * (0.85 + 0.25 * w)[..., None], tip); return mix(c, srgb(GLOW), band), 0.0002 * w, 0.62 - 0.32 * tip, 0.9 * tip
def paint_leather(color, rough=0.5, metal=0.0, grain=0.0035):
    def fn(px): n = fbm(px.p, grain); w = fbm(px.p, 0.03); return srgb(color) * (0.72 + 0.30 * n + 0.22 * w)[..., None], 0.0004 * n, rough + 0.2 * (w - 0.5), metal
    return fn
def paint_copper(px): w, f = fbm(px.p, 0.012), noise(px.p * [1, 1, 0.15], 0.0012); return np.clip(COPPER * (0.74 + 0.40 * w + 0.14 * f)[..., None], 0, 1), 0.00004 * f, 0.26 + 0.2 * w, 0.95
def paint_toe(px): c, h, r, m = paint_copper(px); y = np.abs(px.p[..., 1] - TOE_END); e = ss(0.010, 0.009, y); return mix(INDIGO * (0.7 + 0.5 * fbm(px.p, 0.02))[..., None], c, e), h, r + 0.1 * (1 - e), 0.6 + 0.35 * e
def paint_rail(px): u = px.u; core = ss(0.17, 0.13, np.abs(u - 0.5)); c = mix(np.broadcast_to(COPPER * 0.95, u.shape + (3,)), srgb(GLOW), core); return c, 0, 0.3 + 0.1 * core, 0.95 * (1 - core)
def paint_gem(px): return mix(np.broadcast_to(srgb(GLOW), px.p.shape), [0.9, 0.98, 1], 0.55 * ss(0.25, 0.9, -px.n[..., 1]) * ss(0.02, 0.0, np.abs(px.p[..., 0]))), 0, 0.15, 0
def paint_coat(px):
    s, t, l = (px.extra[..., i] for i in range(3)); W = 0.52; d = np.minimum(np.minimum(s, 1 - s) * W, (1 - t) * l); w = fbm(px.p, 0.03); th = noise(px.p, 0.003); c = np.broadcast_to(INDIGO * 0.80, s.shape + (3,)) * (0.80 + 0.25 * w + 0.10 * th)[..., None] * (1.1 - 0.35 * t)[..., None]
    tr = ss(0.0115, 0.0105, d); c = mix(c, COPPER * (0.8 + 0.3 * w)[..., None], tr); g = ss(0.0030, 0.0020, np.abs(d - 0.021)); c = mix(c, srgb(GLOW), g); z = ss(0.0035, 0.0025, np.abs(d - 0.032)); c = mix(c, COPPER * 0.8, z * 0.8)
    return c, 0.0002 * th + 0.0012 * tr, 0.66 - 0.25 * tr, 0.75 * tr
def paint_lining(px): w = fbm(px.p, 0.03); return srgb('#5a1d4a') * (0.7 + 0.4 * w)[..., None], 0.0002 * noise(px.p, 0.003), 0.5, 0
BLACK, WARM = srgb('#17100f'), srgb('#4a2f22')
def paint_hair(px):
        u, v = px.u, px.v; a = noise(np.stack([u * 150, v * 2.2, 0 * u], -1), 1.0); b = noise(np.stack([u * 60, v * 1.3 + 7, 0 * u], -1), 1.0); c = noise(np.stack([u * 330, v * 3.0, 0 * u + 3], -1), 1.0); k = 0.42 * a + 0.33 * b + 0.25 * c
        col = mix(np.broadcast_to(BLACK, u.shape + (3,)), WARM, ss(0.35, 0.95, k) * 0.75) * (0.62 + 0.75 * k)[..., None]; gloss = np.exp(-((v - 0.66) / 0.10) ** 2) + 0.7 * np.exp(-((v - 0.30) / 0.09) ** 2); col = mix(col, srgb('#8a6550'), 0.22 * gloss * ss(0.4, 0.9, k))
        return col, 0.0011 * b + 0.0007 * a + 0.0003 * c, 0.40 + 0.16 * (1 - k), 0
def one_spot(o): o.data.uv_layers.new(name='loc').data.foreach_set('uv', np.full(len(o.data.loops) * 2, 0.5))  # a plain part needs just one point of its colour
flat = lambda color, rough=0.6, metal=0: lambda px: (srgb(color), 0, rough, metal)

hp = points(head); liptree = KDTree(int(lips.sum())); [liptree.insert(q, i) for i, q in enumerate(P[lips])]; liptree.balance(); lp = np.array([liptree.find(q)[2] < 1e-4 for q in hp]).astype(float)
edge = np.vstack([lash_up[np.linalg.norm(lash_up - EYE, axis=1) < R + 0.0022], lash_low[np.linalg.norm(lash_low - EYE, axis=1) < R + 0.0022]]); edge = np.vstack([edge, edge * [-1, 1, 1]]); et = KDTree(len(edge)); [et.insert(q, i) for i, q in enumerate(edge)]; et.balance(); near = np.array([ss(0.0028, 0.0010, et.find(q)[2]) for q in hp])
mid = hp[:, 1].mean()
def unroll(p): a = np.arctan2(p[:, 0], -(p[:, 1] - mid)) / math.pi; z = (p[:, 2] - hp[:, 2].min()) / np.ptp(hp[:, 2]); return np.stack([0.5 + 0.5 * np.sign(a) * (1.75 * np.abs(a) - 0.75 * a * a), z], 1)
vi = np.empty(len(head.data.loops), int); head.data.loops.foreach_get('vertex_index', vi); u = unroll(hp)[vi]; n = 0
for f in head.data.polygons:  # faces across the seam at the back
    k = list(f.loop_indices)
    if np.ptp(u[k, 0]) > 0.6: u[k, 0] = np.where(u[k, 0] < 0.5, 1.0, u[k, 0])
head.data.uv_layers.new(name='loc').data.foreach_set('uv', u.ravel())

drop_hidden(); apply(suit, 'DECIMATE', ratio=0.86); atlas = Atlas(SIZE); atlas.color[:] = NIGHT; one_spot(mouth); one_spot(lash); px = lambda *r: tuple(int(v * K) for v in r)
atlas.add(head, px(0, 1088, 960, 960), paint_skin, uv='own', extra=np.stack([lp, near], 1), dark=0.55)
for i, e in enumerate(eyes): atlas.add(e, px(960, 1888 - 160 * i, 160, 160), paint_eye(1 - 2 * i), dark=0.3)
atlas.add(mouth, px(1120, 2016, 32, 32), flat('#2a0c0c', 0.8), uv='own', strip=(1, 1))
atlas.add(lash, px(1184, 2016, 32, 32), flat('#120b0a', 0.7), uv='own', strip=(1, 1))
atlas.add(suit, px(0, 0, 1000, 1000), paint_suit, extra=np.zeros(len(suit.data.vertices)))
tips = {g.index for g in glove.vertex_groups if g.name[-1] == '3'}; atlas.add(glove, px(1000, 0, 400, 400), paint_glove, extra=np.array([sum(g.weight for g in v.groups if g.group in tips) for v in glove.data.vertices]))
atlas.add(coat, px(1400, 0, 400, 520), paint_coat, uv='own', extra=coat_ex); atlas.add(lining, px(1800, 0, 120, 200), paint_lining, uv='own')
atlas.add(upper_boot, px(1000, 400, 200, 200), paint_leather('#1b1d3f', 0.42)); atlas.add(sole, px(1200, 400, 200, 120), paint_leather('#111220', 0.8)); atlas.add(toecap, px(1200, 520, 120, 80), paint_toe); atlas.add(shaft, px(1000, 600, 200, 160), paint_leather('#1b1d3f', 0.42))
atlas.add(hair, px(1120, 1560, 640, 440), paint_hair, uv='own', strip=(0.26, 0.26)); atlas.add(rings, px(1280, 600, 60, 60), paint_copper); atlas.add(ears, px(1280, 660, 40, 20), paint_copper); atlas.add(WIRE, px(1340, 600, 40, 40), flat(GLOW, 0.4), dark=0); atlas.add(prongs, px(1320, 520, 80, 80), paint_copper); atlas.add(gem, px(1200, 600, 80, 80), paint_gem, dark=0); atlas.add(join('rails', RAILS), px(1220, 2000, 48, 48), paint_rail, uv='own', strip=(0.01, 0.2))
# the plates share what is left; a simple shelf packing finds the largest scale that fits
AREAS = [(960, 1090, 1088, 470), (1200, 680, 200, 400), (1400, 520, 648, 560), (0, 1000, 1000, 88)]
def shelves(scale):
    spots, area, y, x, row = {}, 0, 0, 0, 0
    for i in sorted(range(len(PLATES)), key=lambda i: -PLATES[i][2][1]):
        w, h = (int(v * scale) + 6 for v in PLATES[i][2])
        while True:
            if area == len(AREAS): return None
            X, Y, WW, HH = AREAS[area]
            if x + w <= WW and y + h <= HH: spots[i] = (X + x, Y + y, w, h); x += w; row = max(row, h); break
            if x and w <= WW: y += row; x = row = 0
            else: area += 1; x = y = row = 0
    return spots
scale = next(k for k in range(1600, 100, -10) if shelves(k)); spots = shelves(scale); print('plates', len(PLATES), 'pixels per metre', scale)
for i, (o, ex, _) in enumerate(PLATES): atlas.add(o, px(*spots[i]), paint_plate(o.name), uv='own', extra=ex, dark=0.65)

atlas.layout(); atlas.shade()
# the loose strands move with the head but would leave a painted shadow, so they join after the shading
atlas2 = Atlas(8); atlas2.size = SIZE; atlas2.add(frame, px(1120, 1560, 640, 440), None, uv='own'); atlas2.layout(); atlas.paint(); atlas.done += atlas2.done
if os.environ.get('SHEET'): i = bpy.data.images.new('s', SIZE, SIZE); i.pixels.foreach_set(np.dstack([atlas.color, np.ones((SIZE, SIZE), np.float32)]).astype(np.float32).ravel()); i.filepath_raw = os.environ['SHEET']; i.file_format = 'PNG'; i.save()
opening = edge[edge[:, 0] > 0]
print({d[0].name: len(d[0].data.polygons) for d in atlas.done}); person = finish(atlas, rig, OUT); print('entry', json.dumps(entry(person, opening, line, curve=curve)))
