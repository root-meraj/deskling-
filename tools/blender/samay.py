# Builds Samay, an original guardian of time, for assets/people/samay.glb.
# blender --background --python tools/blender/samay.py -- <folder with the unpacked CC0 makehuman_system_assets> <out.glb> [atlas size]
# Needs the MPFB extension. The general parts (body, hair, painting, export) are in person.py beside this file.
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from person import *

ASSETS, OUT, SIZE = (sys.argv[sys.argv.index('--') + 1:] + ['2048'])[:3]; SIZE = int(SIZE); K = SIZE / 2048
at = lambda x, y, z: np.array([x, y, z], float); PI = math.pi

# ---------- body and face ----------
clear()
LOOK = {'eyes/l-eye-scale-incr': 1.1, 'eyes/l-eye-height2-incr': 0.6, 'eyes/l-eye-bag-decr': 0.5, 'eyes/l-eye-corner2-up': 0.1, 'eyes/l-eye-trans-out': 0.1, 'eyebrows/eyebrows-trans-forward': 0.35, 'eyebrows/eyebrows-angle-up': 0.2,
        'nose/nose-hump-incr': 0.35, 'nose/nose-width1-decr': 0.35, 'nose/nose-width3-decr': 0.35, 'nose/nose-volume-decr': 0.45, 'nose/nose-point-down': 0.15, 'nose/nose-nostrils-width-decr': 0.3,
        'mouth/mouth-angles-up': 0.45, 'mouth/mouth-scale-horiz-incr': 0.15, 'mouth/mouth-lowerlip-volume-incr': 0.35, 'mouth/mouth-upperlip-volume-incr': 0.15, 'mouth/mouth-dimples-in': 0.3,
        'chin/chin-width-incr': 0.25, 'chin/chin-prominent-incr': 0.45, 'chin/chin-bones-incr': 0.5, 'chin/chin-height-incr': 0.2, 'head/head-rectangular': 0.35, 'head/head-fat-decr': 0.45, 'cheek/l-cheek-bones-incr': 0.6, 'cheek/l-cheek-volume-decr': 0.35,
        'neck/neck-scale-horiz-incr': 0.2, 'neck/neck-scale-vert-incr': 0.15, 'expression/units/caucasian/mouth-corner-puller': 0.18, 'torso/torso-vshape-incr': 0.35}
MACRO = dict(gender=1.0, age=0.58, muscle=0.70, weight=0.44, proportions=1.0, height=0.60, cupsize=0.5, firmness=0.5, race=dict(asian=0.10, caucasian=0.72, african=0.18))
human, rig, J = body(MACRO, LOOK)
has = lambda name: np.array([any(g.group == human.vertex_groups[name].index and g.weight > 0 for g in v.groups) for v in human.data.vertices])
P = points(human); NECK = J['neck'][2]; c = at(0, J['neck'][1] - 0.02, NECK); P = c + (P - c) * (1 + 0.075 * ss(NECK - 0.01, NECK + 0.07, P[:, 2]))[:, None]; move(human, P)  # a slightly larger head, as in animated films
skin, tights = has('body'), has('helper-tights')
eye = P[has('helper-l-eye')]; EYE = (eye.min(0) + eye.max(0)) / 2; R = np.ptp(eye[:, 0]) / 2
lash_up, lash_low = P[has('helper-l-eyelashes-2')], P[has('helper-l-eyelashes-1')]; lips = has('lips'); TALL = P[skin][:, 2].max()
head = take(human, skin & (P[:, 2] > NECK - 0.05) & (np.abs(P[:, 0]) < np.where(P[:, 2] < NECK + .012, .072, .13)), 'head', nat=True)

# The inside of the mouth: whatever a look from the front does not meet first.
L = P[lips]; mouth_z = np.median(L[:, 2]); t = tree(head); head.data.materials.append(bpy.data.materials.new('skin')); head.data.materials.append(bpy.data.materials.new('inner')); deep = set()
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
hp = points(head); ring = hp[list(inner & outer)]; ring = ring[(ring[:, 1] < -0.08) & (np.abs(ring[:, 0]) < np.abs(L[:, 0]).max() * 0.97)]
line = np.array([ring[np.argsort(np.abs(ring[:, 0] - x))[:4]].mean(0) for x in np.linspace(ring[:, 0].min() + 0.0005, ring[:, 0].max() - 0.0005, 25)]); zs = np.linspace(L[:, 2].min() + 0.004, L[:, 2].max() - 0.003, 60)
for i, x in enumerate(line[:, 0]):  # the crease: where the front of the closed lips lies deepest
    y = np.array([-9 if (q := t.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]) is None else q.y for z in zs]); k = np.argmax(np.where(np.abs(zs - mouth_z) < 0.008, y, -9)); line[i] = [x, min(y[k], line[i][1] + 0.004), zs[k]]
bm = bmesh.new(); bm.from_mesh(head.data); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.0115 and e.verts[0].co.z > NECK - 0.02], cuts=1, use_grid_fill=True, smooth=0.6); bm.to_mesh(head.data); bm.free()
curve = part_lips(head, line, 1)
bm = bmesh.new(); bm.from_mesh(head.data); isle = {}
for v in bm.verts:  # number the connected pieces: what is left of the throat goes, or it would land on the nape in the texture
    if v.index in isle: continue
    todo = [v]; isle[v.index] = v.index
    while todo:
        for e in todo.pop().link_edges:
            for w in e.verts:
                if w.index not in isle: isle[w.index] = v.index; todo.append(w)
main = np.bincount(list(isle.values())).argmax()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if isle[v.index] != main], context='VERTS'); bm.to_mesh(head.data); bm.free()
mouth = mouth_back('mouth', line); weights_from(mouth, human); bind_to(mouth, 'Head')
eyes = [eyeball('eye' + s, EYE * [d, 1, 1], R) for s, d in (('L', 1), ('R', -1))]; [bind_to(e, 'Head') for e in eyes]
hp = points(head); C0 = at(0, (hp[hp[:, 2] > EYE[2]][:, 1].min() + hp[hp[:, 2] > EYE[2]][:, 1].max()) / 2, EYE[2] + 0.012); CHIN = hp[(np.abs(hp[:, 0]) < 0.01) & (hp[:, 1] < EYE[1])][:, 2].min()
print('eye', EYE.round(4), R.round(4), 'neck', NECK.round(4), 'tall', TALL.round(3), 'centre', C0.round(4), 'chin', CHIN.round(4), 'mouth', curve, 'joints', {k: v.round(3).tolist() for k, v in J.items() if k in ('l-shoulder', 'l-elbow', 'l-hand', 'l-upper-leg', 'l-knee', 'l-ankle', 'pelvis', 'spine1', 'spine2', 'spine3')})
azel = lambda p: (lambda d: (np.degrees(np.arctan2(np.abs(d[..., 0]), -d[..., 1])), np.degrees(np.arcsin(np.clip(d[..., 2] / (np.linalg.norm(d, axis=-1) + 1e-9), -1, 1)))))(np.asarray(p) - C0)

# ---------- beard: a short full one, silver at the chin ----------
def beard(p, soft=1.0):
    """How much beard grows at a point, 0..1."""
    az, _ = azel(p); z = p[..., 2]; m = curve[0]; dz = z - m - curve[1] * p[..., 0] ** 2; x = np.abs(p[..., 0])
    top = np.interp(az, [0, 9, 17, 27, 40, 55, 68, 78, 86], [m + .0155, m + .0170, m + .0145, m + .0095, m + .0060, m + .0200, m + .0400, EYE[2] - .004, EYE[2] + .012]); low = np.interp(az, [0, 25, 50, 75, 90], [CHIN - .016, CHIN - .012, CHIN + .004, CHIN + .026, CHIN + .040])
    k = ss(top + .0025 * soft, top - .0045 * soft, z) * ss(low - .004, low + .010 * soft, z) * ss(92, 80, az) * (p[..., 1] < 0.02)
    lip = ss(1.0, 1.32, np.hypot(x / 0.0290, np.where(dz > 0, dz / 0.0066, dz / 0.0100))); patch = 1 - 0.75 * np.exp(-((x - 0.018) / 0.006) ** 2 - ((dz + 0.0150) / 0.006) ** 2); return k * lip * patch * (1 - 0.5 * np.exp(-(x / 0.0035) ** 2) * (dz > 0))
move(head, hp + normals(head) * (0.0024 * beard(hp, 1.6))[:, None]); hp = points(head)

# ---------- eyelids ----------
def lid(side):
    """The dark edge of the upper lid with a hint of lashes."""
    xs = np.linspace(lash_up[:, 0].min() + 0.001, lash_up[:, 0].max() - 0.0065, 19); root = []
    for x in xs: q = lash_up[np.abs(lash_up[:, 0] - x) < 0.0032]; root.append(q[np.argmin(np.linalg.norm(q - EYE, axis=1))])
    root = np.array(root); root = np.stack([xs, *(np.convolve(np.pad(root[:, i], 2, 'edge'), np.ones(5) / 5, 'valid') for i in (1, 2))], 1); out = unit(root - EYE); v = []
    for i, (r, o) in enumerate(zip(root, out)): w = math.sin(PI * min(1, .15 + i / 21)); v += [r + o * 0.0003 + [0, 0, -0.0005], r + o * 0.0010 + [0, -0.0006 * w, 0.0004], r + o * 0.0009 + [0, 0, 0.0013]]
    o = grid('lid', np.array(v).reshape(19, 3, 3) * [side, 1, 1]); return o
lash = join('lashes', [lid(1), lid(-1)]); bind_to(lash, 'Head')

# ---------- hair: swept back, dark with silver temples ----------
LINE = np.array([(0, 38), (12, 39.5), (26, 45), (38, 42), (50, 31), (60, 17), (68, 2), (78, -8), (84, 0), (92, 15), (102, 13), (114, -6), (130, -24), (155, -33), (180, -34)], float)  # the hairline: angle from the front, height
def hairline(az): return np.interp(az, LINE[:, 0], LINE[:, 1])
class Mane(Hair):
    """Strands pick a dark or a silver picture depending on where they grow."""
    def strand(self, P, N, width, tip=0.05):
        n = len(self.uv); super().strand(P, N, width, tip); az, el = azel(P[0]); s = .80 * np.exp(-((az - 74) / 30) ** 2) * ss(40, 8, el) + .5 * np.exp(-((az - 20) / 5) ** 2) * (P[0][0] > 0) * (el < 50) + .03
        k = int(self.rng.integers(5, 8)) if self.rng.uniform() < s else int(self.rng.integers(0, 5)); old = int(self.uv[n][0] * self.variants); self.uv[n:] = [(u + (k - old) / self.variants, v) for u, v in self.uv[n:]]
haz, hel = azel(hp); scalp = take(head, hel > hairline(haz) + 1.0, 'scalp'); bulk = lambda p: (lambda a, e: -.0008 + (.004 + .013 * ss(25, 62, e) * ss(150, 40, a) + .007 * ss(10, 50, e)) * ss(1, 17, e - hairline(a)))(*azel(p))
def hairdo():
    base = Hair.shell(scalp, bulk, 8); cp = points(base); ca, ce = azel(cp); move(base, cp - normals(base) * (.007 * ss(9, 2, ce - hairline(ca)) * ss(92, 118, ca))[:, None]); ground = tree(base, head); h = Mane(ground, seed=11); rng = np.random.default_rng(5); h.cap(base)
    def flow(p, s):
        """One flow for all hair: up and back from the forehead, straight back over the ears, then down to the nape."""
        az, el = azel(p); side = 1.0 if p[0] > 0 else -1.0; top = float(ss(28, 55, el)); back = float(ss(105, 170, az)); part = .20 * math.tanh((p[0] + .020) / .018) * top * float(ss(110, 30, az))
        return at(part - side * .18 * back * (1 - top), 1.0 - .65 * back, -.16 - 1.5 * back - .30 * float(ss(24, 0, el)) * (1 - back) + .10 * top * (1 - s))
    def root(a, e, s): d = at(math.sin(math.radians(a)) * s * math.cos(math.radians(e)), -math.cos(math.radians(a)) * math.cos(math.radians(e)), math.sin(math.radians(e))); return ground.ray_cast(Vector(C0 + d * .3), Vector(-d), .3)[0]
    def grow(a, e, s, long, rise, **k): h.clump(root(a, e, s), flow, lambda t: .0004 + rise * math.sin(PI * min(1, t * 1.08)) ** .8, long, wave=.05, phase=rng.uniform(0, 6), **k)
    for s in (1, -1):
        for a in np.arange(1.5 + 2.5 * (s < 0), 70, 5.0):  # the front line: long locks that carry the shape
            f = float(ss(50, 16, a)); grow(a, hairline(a) + .3, s, .080 + .075 * f, .0030 + .0150 * f, spread=.019, count=8, width=.0050, gather=.25, lift=.003, loose=.005, steps=7)
        for e0 in (26, 37, 48, 59, 70, 81):  # rows that overlap like tiles, each hiding the ends of the one in front
            for a in np.arange(5 + 5 * (e0 % 2), 179, 13.5 / max(.30, math.cos(math.radians(e0)))):
                if e0 < hairline(a) + 5: continue
                f = float(ss(35, 60, e0) * ss(130, 60, a)); grow(a + rng.uniform(-2, 2), e0 + rng.uniform(-3, 3), s, .070 + .045 * f, .0025 + .0055 * f, spread=.023, count=6, width=.0060, gather=.3, lift=.0025, loose=.006, steps=6)
        for e0 in (18, 8, -2, -11, -19):
            for a in np.arange(98, 181, 10):
                if e0 < hairline(a) + 3: continue
                grow(a + rng.uniform(-3, 3), e0, s, .050 if e0 > -8 else .030, .0018, spread=.021, count=5, width=.0062, gather=.3, lift=.002, loose=.005, steps=4)
        for a in (71, 76): grow(a, 1, s, .030, .0008, spread=.012, count=5, width=.0040, gather=.3, lift=.001, loose=.002, steps=4)
    o = h.build(); bpy.data.objects.remove(base); return o
hair = hairdo(); bind_to(hair, 'Head'); print('hair', len(hair.data.polygons))

# ---------- painting ----------
def picture(name):
    i = bpy.data.images.load(os.path.join(ASSETS, 'skins', name)); w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(h, w, 4)[..., :3]
def sample(a, uv): h, w = a.shape[:2]; return a[np.clip((uv[..., 1] % 1 * h).astype(int), 0, h - 1), np.clip((uv[..., 0] % 1 * w).astype(int), 0, w - 1)]
OLDER, YOUNGER = picture('middleage_caucasian_male/middleage_lightskinned_male_diffuse.png'), picture('young_caucasian_male2/young_lightskinned_male_diffuse2.png')
TONE, LIP, INK, SILVER = srgb('#c58d69'), srgb('#a9614e'), srgb('#1d1a1b'), srgb('#b9b4ae')
BROW = np.array([(-.0165, .0170), (-.007, .0212), (.006, .0236), (.018, .0212), (.0265, .0140)])
def paint_skin(px):
    p = px.p; a, b = sample(OLDER, px.nat), sample(YOUNGER, px.nat); r = max(2, int(26 * K)); c = TONE * np.clip(a / (blur(a, r) + .02) * .62 + b / (blur(b, r) + .02) * .38, .6, 1.3) ** .8
    x, z = np.abs(p[..., 0]) - EYE[0], p[..., 2] - EYE[2]; front = ss(-.02, -.07, p[..., 1]); dz = p[..., 2] - curve[0] - curve[1] * p[..., 0] ** 2; az, el = azel(p)
    spot = lambda col, w, q: mix(c, srgb(col), w * front * np.exp(-q)); X = p[..., 0]
    c = spot('#b8654a', .30, ((x - .015) / .020) ** 2 + ((z + .034) / .017) ** 2); c = spot('#b56048', .25, (X / .014) ** 2 + ((z + .040) / .013) ** 2); c = spot('#dba883', .38, (X / .024) ** 2 + ((z - .046) / .022) ** 2); c = spot('#dba883', .35, (X / .0045) ** 2 + ((z + .012) / .020) ** 2)
    c = spot('#8d5743', .42, (x / .019) ** 2 + ((z - .0105) / .0075) ** 2); c = spot('#96604c', .28, ((x + .003) / .017) ** 2 + ((z + .0155) / .005) ** 2)
    for h, w in ((.056, .22), (.066, .16)): c = mix(c, srgb('#94583f'), w * front * np.exp(-((z - h - .002 * np.sin(X * 90)) / .0011) ** 2) * ss(.036, .020, np.abs(X)))  # the lines of a man who has seen a few centuries
    f1, _ = polyline(np.stack([np.abs(X), dz], -1), [(.0185, .030), (.0265, .018), (.0315, .006)]); c = mix(c, srgb('#8f5641'), .30 * front * ss(.0032, 0, f1))
    for k, d in ((0, .0045), (1, 0), (2, -.0045)): f1, s = polyline(np.stack([x, z], -1), [(.0195, .001 + d), (.0285, .002 + 2 * d)]); c = mix(c, srgb('#91583f'), .30 * front * ss(.0010, .0002, f1) * (1 - s))
    lp = ss(.35, .65, px.extra[..., 0]); c = mix(c, LIP * (.93 + .12 * noise(p * [1, .3, .3], .0009)[..., None]), .72 * lp); c = mix(c, srgb('#47201b'), front * lp * ss(.0014, .0002, np.abs(dz))); c = mix(c, srgb('#c98672'), .30 * lp * np.exp(-((dz + .0050) / .0022) ** 2 - (X / .012) ** 2))
    c = mix(c, srgb('#2a1610'), .70 * px.extra[..., 1] * front)
    q = np.stack([np.abs(X), p[..., 2]], -1); m = brow(q, BROW + [EYE[0], EYE[2]], .0040, 1, seed=3, n=int(900 * max(.5, K))) * front * (p[..., 1] < EYE[1] + .02); c = mix(c, INK * 1.15, .94 * m); c = mix(c, SILVER, .5 * hairs(q, (m > .3) * 1.0, np.broadcast_to([.8, .6], q.shape), 26, (.004, .006), 1.1, .05, 9) * front)
    B = beard(p); g = np.stack([np.radians(az) * .078, p[..., 2]], -1); lipup = (dz > 0) & (np.abs(X) < .032); D = np.where(lipup[..., None], np.stack([.85 * ss(0, .012, np.abs(X)) + .1, -.7 + 0 * X], -1), np.stack([-.45 * ss(20, 60, az), -1 + 0 * az], -1)); D = unit(D)
    skin_c = c; c = mix(c, srgb('#3a2b26'), .58 * B); n = int(15000 * max(.35, K)); c = mix(c, INK, .85 * hairs(g, B, D, n, (.0045, .0085), 1.0, .08, 1)); grey = B * (.10 + .75 * np.exp(-(az / 15) ** 2) * ss(-.010, -.022, dz) + .26 * np.exp(-((az - 74) / 12) ** 2)); G = hairs(g, grey, D, int(n * .42), (.0045, .0085), 1.0, .08, 2); c = mix(c, SILVER * .92, .72 * G)
    rear = ss(92, 118, az); g2 = el - hairline(az); c = mix(c, TONE * .96, rear * ss(-16, -8, g2)); root = ss(-3.0, 1.5, g2 + 3.0 * (noise(p, .0016) - .5)) * (1 - rear) + ss(-6, 3, g2) * rear; c = mix(c, INK, .88 * root)
    H = .00007 * noise(p, .0011) + .00010 * lp * noise(p * [1, .25, .25], .0008) + .00035 * B * noise(np.stack([g[..., 0], g[..., 1] * .16, 0 * az], -1), .0009); shine = np.exp(-(X / .02) ** 2 - ((z - .03) / .04) ** 2)
    return c, H, .56 - .09 * shine - .16 * lp + .12 * B + .05 * noise(p, .01), 0
def paint_eye(side):
    c0 = EYE * [side, 1, 1]
    def fn(px):
        d = px.p - c0; r = np.hypot(d[..., 0], d[..., 2]); a = np.arctan2(d[..., 2], d[..., 0]); I = R * .44; f = .5 + .5 * noise(np.stack([np.cos(a) * 9, np.sin(a) * 9, r / I * 1.2], -1), .5)
        c = mix(np.broadcast_to(srgb('#ece3db'), d.shape), srgb('#c39a88'), ss(.60, 1.0, r / R)); iris = mix(srgb('#4a2a12') * f[..., None] * 1.4, srgb('#c98b3a') * f[..., None] * 1.25, ss(.38, .75, r / I) * (.40 + .60 * ss(.5, -.9, np.sin(a)))); iris = mix(iris, srgb('#1c0f08'), ss(.80, .98, r / I))  # amber, like his dial
        c = mix(c, iris, ss(1.05, .95, r / I)); c = mix(c, srgb('#050303'), ss(.46, .39, r / I)); c = c * (1 - .50 * ss(.15, .60, d[..., 2] / R))[..., None]
        for x, z, s in ((-.30, .34, .17), (.30, -.30, .08)): c = mix(c, [1, 1, 1], .95 * ss(s * 1.15, s * .8, np.hypot(d[..., 0] / I - x, d[..., 2] / I - z)))
        return c, 0, .12, 0
    return fn
def paint_hair(px):
    a, h, r, m = strands(px, 8, '#141214', '#38353b', '#77727b'); b, _, _, _ = strands(px, 8, '#3b3839', '#8b8683', '#b9b4ae'); return np.where((px.u * 8 > 5)[..., None], b, a), h, r, m
flat = lambda color, rough=.6, metal=0: lambda px: (srgb(color), 0, rough, metal)

def own_uv(o, uv): vi = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', vi); l = o.data.uv_layers.get('loc') or o.data.uv_layers.new(name='loc'); l.data.foreach_set('uv', np.asarray(uv, float)[vi].ravel()); return o
liptree = KDTree(int(lips.sum())); [liptree.insert(q, i) for i, q in enumerate(P[lips])]; liptree.balance(); lp = np.array([liptree.find(q)[2] < 1.2e-3 for q in hp]).astype(float)
edge = np.vstack([lash_up[np.linalg.norm(lash_up - EYE, axis=1) < R + .0022], lash_low[np.linalg.norm(lash_low - EYE, axis=1) < R + .0022]]); edge = np.vstack([edge, edge * [-1, 1, 1]]); et = KDTree(len(edge)); [et.insert(q, i) for i, q in enumerate(edge)]; et.balance(); near = np.array([float(ss(.0022, .0008, et.find(q)[2])) for q in hp])
mid = hp[:, 1].mean(); a = np.arctan2(hp[:, 0], -(hp[:, 1] - mid)) / PI; u = np.stack([.5 + .5 * np.sign(a) * (1.75 * np.abs(a) - .75 * a * a), (hp[:, 2] - hp[:, 2].min()) / np.ptp(hp[:, 2])], 1); vi = np.empty(len(head.data.loops), int); head.data.loops.foreach_get('vertex_index', vi); u = u[vi]
for f in head.data.polygons:  # faces across the seam at the back
    k = list(f.loop_indices)
    if np.ptp(u[k, 0]) > .6: u[k, 0] = np.where(u[k, 0] < .5, 1.0, u[k, 0])
head.data.uv_layers.new(name='loc').data.foreach_set('uv', u.ravel())

atlas = Atlas(SIZE); px = lambda *r: tuple(int(v * K) for v in r)
atlas.add(head, px(0, 1088, 960, 960), paint_skin, uv='own', extra=np.stack([lp, near], 1), dark=.5)
for i, e in enumerate(eyes): atlas.add(e, px(960, 1888 - 160 * i, 160, 160), paint_eye(1 - 2 * i), dark=.3)
atlas.add(mouth, px(1120, 2016, 64, 32), flat('#2a0c0c', .8), dark=0); atlas.add(lash, px(1184, 2016, 32, 32), flat('#160d0a', .7), dark=0)
atlas.add(hair, px(960, 1504, 640, 224), paint_hair, uv='own', strip=(.075, .10))

# ---------- a smooth surface to build clothes and armour on ----------
class Tube:
    """The smoothed surface around the line a -> b. Angle 0 (degrees) is the side `ref` points to; v runs 0..1 from a to b. hull: bridges hollows, like stiff cloth does."""
    def __init__(self, src, a, b, ref=(0, -1, 0), hull=False, reach=.2, soft=(2, 2), grow=0.0):
        self.a, self.b = np.array(a, float), np.array(b, float); self.ax = unit(self.b - self.a); r = np.array(ref, float); self.e1 = unit(r - self.ax * (r @ self.ax)); self.e2 = np.cross(self.ax, self.e1); A = np.radians(np.arange(72) * 5); R = np.full((41, 72), np.nan)
        for i, v in enumerate(np.linspace(0, 1, 41)):
            for j, t in enumerate(A):
                h = src.ray_cast(Vector(self.a + (self.b - self.a) * v), Vector(self.e1 * math.cos(t) + self.e2 * math.sin(t)), reach); R[i, j] = np.nan if h[0] is None else h[3]
        R = np.where(np.isnan(R), np.nanmedian(R, 0, keepdims=True), R); C = np.cos(A[:, None] - A[None])
        if hull: H = (R[:, None, :] * np.where(C > 0, C, 0)).max(2); R = np.where(C > .05, H[:, None, :] / np.maximum(C, .05), 9).min(2)
        for _ in range(4 * soft[0]): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        for _ in range(4 * soft[1]): Q = np.pad(R, ((1, 1), (0, 0)), 'edge'); R = (Q[:-2] + 2 * R + Q[2:]) / 4
        self.R = R + grow
    def at(self, ang, v, h=0.0):
        ang, v = np.broadcast_arrays(np.asarray(ang, float), np.asarray(v, float)); a = (ang / 5) % 72; w = np.clip(v, 0, 1) * 40; i = np.minimum(w.astype(int), 39); f = w - i; j = a.astype(int) % 72; k = (j + 1) % 72; g = a - a.astype(int)
        r = (self.R[i, j] * (1 - g) + self.R[i, k] * g) * (1 - f) + (self.R[i + 1, j] * (1 - g) + self.R[i + 1, k] * g) * f + h; t = np.radians(ang)[..., None]; return self.a + (self.b - self.a) * v[..., None] + r[..., None] * (np.cos(t) * self.e1 + np.sin(t) * self.e2)
class Dome:
    """Part of a flattened ball, for shoulders: angle turns sideways and v downwards from the pole."""
    def __init__(self, c, pole, down, size): self.c, self.p = np.array(c, float), unit(np.array(pole, float)); d = np.array(down, float); self.d = unit(d - self.p * (d @ self.p)); self.s = np.cross(self.d, self.p); self.size = np.array(size)
    def at(self, ang, v, h=0.0): a, b = np.radians(ang), np.radians((np.asarray(v, float) - .5) * 180); q = np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], -1); k = q * self.size + q * np.asarray(h)[..., None]; return self.c + k[..., :1] * self.s + k[..., 1:2] * self.d + k[..., 2:] * self.p
def mirrored(o): c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); move(c, points(o) * [-1, 1, 1]); c.data.flip_normals(); return c
SWAP = lambda b: {k.replace('Left', 'Right'): v for k, v in b.items()}
def bind(o, b):
    o.vertex_groups.clear(); n = len(o.data.vertices)
    for g, w in b.items():
        vg = o.vertex_groups.new(name=g); w = np.broadcast_to(w, n); [vg.add([i], float(w[i]), 'REPLACE') for i in range(n) if w[i] > 0]
def outward(o, c):
    if ((points(o) - c) * normals(o)).sum() < 0: o.data.flip_normals()
    return o
def pair(o, b, ex=None):
    """The same piece for both sides, sharing one place in the texture."""
    m = mirrored(o); bind(o, b); bind(m, SWAP(b)); j = join(o.name, [o, m]); return (j, None if ex is None else np.vstack([ex, ex]))
curved = lambda pts: (lambda q: lambda u: np.interp(u, np.linspace(0, 1, len(q)), q))(np.atleast_1d(np.array(pts, float)))
PLATES = []  # (object, extra numbers, size in metres, paint)
def plate(name, surf, left, right, top, bottom, thick=.006, lift=.004, crown=.004, n=(14, 12), bevel=.003, bone=None, both=True, flare=0.0, ridge=0.0, fine=1.0, **look):
    """A bevelled sheet of metal on a surface. left, right: angles from top to bottom; top, bottom: v from left to right. flare: how far the lower edge stands off."""
    u, w = np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]); U, W = np.meshgrid(u, w); lf, rt, tp, bt = (curved(c) for c in (left, right, top, bottom))
    S = lambda U, W, h: surf.at(lf(W) * (1 - U) + rt(W) * U, tp(U) * (1 - W) + bt(U) * W, h); m = S(U, W, 0 * U); lu, lw = np.linalg.norm(np.diff(m, axis=1), axis=2).sum(1).mean(), np.linalg.norm(np.diff(m, axis=0), axis=2).sum(0).mean(); bu, bw = bevel / lu, bevel / lw
    ring = lambda x, b: np.concatenate([[0, 0, b * .35, b], x[1:-1] * (1 - 3.2 * b) + b * 1.6, [1 - b, 1 - b * .35, 1, 1]]); side = lambda m: np.concatenate([[-1, 0, .72, 1], np.ones(m - 2), [1, .72, 0, -1]]); uu, ww, hu, hw = ring(u, bu), ring(w, bw), side(n[0]), side(n[1]); U, W = np.meshgrid(uu, ww); E = np.minimum(hu[None], hw[:, None]); up = E >= .99
    h = lift + np.where(E < 0, -lift - .001, (thick - bevel) + bevel * np.maximum(E, 0)) + crown * np.sin(PI * U) ** .6 * np.sin(PI * W) ** .6 * up + flare * W ** 2 * (E >= 0) + ridge * np.maximum(0, 1 - np.abs(U - .5) / .10) * up
    G = S(U, W, h); o = outward(grid(name, G), (surf.c if hasattr(surf, 'c') else (m.reshape(-1, 3) * [1, 1, 1]).mean(0) * 0 + (surf.a + surf.b) / 2)); pad = .003; su = uu * lu + pad * np.where(hu < 0, np.where(uu < .5, -1, 1), 0); sw = ww * lw + pad * np.where(hw < 0, np.where(ww < .5, -1, 1), 0); X, Y = np.meshgrid(su, sw); full = (lu + 2 * pad, lw + 2 * pad); ex = np.stack([X, Y], -1).reshape(-1, 2)
    own_uv(o, np.stack([(ex[:, 0] + pad) / full[0], 1 - (ex[:, 1] + pad) / full[1]], 1))
    if both: o, ex = pair(o, bone, ex)
    elif bone: bind(o, bone)
    else: weights_from(o, suit)
    PLATES.append((o, ex, full, metal_sheet((lu, lw), **look), fine)); return o

# ---------- metal ----------
BRASS, DEEP, PALE, TEAL, RUST, NIGHT, GLOW = srgb('#cc8f3e'), srgb('#4a2a10'), srgb('#ffe6a6'), srgb('#17484f'), srgb('#7d2f1e'), srgb('#1c2226'), srgb('#6648f0')
def shiny(p, n, dirt, tint=BRASS):
    """Brass that looks like metal without a room to mirror: a painted sky, horizon and floor, wear and tarnish."""
    up = n[..., 2] * .75 - n[..., 1] * .35 + .09 + .22 * (fbm(p, .02) - .5); fine = noise(p * [1, 1, .15], .0011); c = mix(np.broadcast_to(tint * .46, p.shape), tint * 1.0, ss(-.45, .10, up)); c = mix(c, tint * .62, .75 * np.exp(-((up - .24) / .09) ** 2)); c = mix(c, PALE, .72 * ss(.32, .58, up) * ss(1.1, .74, up)); c = c * (.92 + .14 * fine)[..., None]
    return mix(c, DEEP, .34 * dirt)
def scratches(p, size=.012): return fbm(p, size), noise(p * [1, 1, .12], .0010)
def cog(x, y, r, teeth, depth):
    """Signed distance, roughly, to a gear's outline; positive inside."""
    a = np.arctan2(y, x); d = np.hypot(x, y); return r - depth * ss(-.35, .35, -np.cos(a * teeth)) - d
def works(c, h, metal, x, y, gears, p, n):
    """Cut-out windows with moving parts inside: draws gears that lie deeper than the plate. gears: (x, y, radius, teeth)."""
    for gx, gy, r, teeth in gears:
        q, w = x - gx, y - gy; d = np.hypot(q, w); hole = ss(r * 1.16, r * 1.16 - .0007, d); rim = np.exp(-((d - r * 1.20) / .0008) ** 2); c = mix(c, PALE, .75 * rim); c = mix(c, srgb('#0c0f11'), hole); h = h - .0016 * hole + .0005 * rim; metal = metal * (1 - hole)
        g = ss(0, .0006, cog(q, w, r * 1.02, teeth, r * .20)); a = np.arctan2(w, q); arm = ss(.0004, -.0004, np.abs(np.sin(a * 2.5)) * d - r * .13); body = g * np.maximum(np.maximum(ss(r * .52, r * .56, d), ss(r * .34, r * .30, d)), arm); lit = .85 + .35 * (w < 0) * ss(r * .7, r, d) - .25 * (w > 0) * ss(r * .7, r, d)
        c = mix(c, np.clip(srgb('#d9a551') * lit[..., None], 0, 1), body); c = mix(c, PALE, body * .8 * np.exp(-((d - r * .60) / .0006) ** 2)); s = ss(r * .15, r * .11, d); c = mix(c, srgb('#8d2b1c'), s); c = mix(c, [1, .86, .78], .8 * ss(r * .05, r * .02, np.hypot(q + r * .04, w + r * .04))); h = h + .0011 * body; metal = np.maximum(metal, .9 * body)
    return c, h, metal
def metal_sheet(size, trim=.0045, tone='teal', gears=(), glow=(), ticks=False, lines=(), rivets=True):
    W, H = size; T = trim
    def fn(px):
        x, y, p = px.extra[..., 0], px.extra[..., 1], px.p; d = np.minimum(np.minimum(x, W - x), np.minimum(y, H - y)); wear, fine = scratches(p); full = shiny(p, px.n, ss(.50, .80, fbm(p + 3, .016)))
        if tone == 'brass': c, metal, rough = full.copy(), np.full(x.shape, .95), .27 + .20 * wear
        else: base = srgb('#1d2a30') if tone == 'dark' else srgb('#123c43'); up = px.n[..., 2]; c = np.broadcast_to(base, p.shape) * (.72 + .55 * ss(-.4, .8, up) + .22 * wear)[..., None]; metal, rough = np.full(x.shape, .6), .34 + .2 * wear; c = mix(c, srgb('#6f9a9a'), .5 * ss(.0022, 0, np.abs(d - T * 1.9)) * ss(.45, .7, fbm(p, .006)))
        h = .00003 * fine; c, h, metal = works(c, h, metal, x, y, [(a * W, b * H, r, t) for a, b, r, t in gears], p, px.n)
        g = np.exp(-((d - T * 1.6) / .0006) ** 2) * (d > T); h = h - .0007 * g; c = c * (1 - .65 * g)[..., None]; e = ss(T + .0004, T - .0004, d); c = mix(c, np.clip(full * 1.08, 0, 1), e); c = mix(c, PALE, .75 * ss(.0016, .0003, np.abs(d - .0011)) * (.5 + .5 * wear)); metal, rough, h = metal + (.95 - metal) * e, rough + (.26 + .16 * wear - rough) * e, h + .0009 * e
        if ticks: s = np.abs((x / .0052) % 1 - .5) * .0052; m = ss(.0007, .0003, s) * ss(T * 1.9, T * 2.1, y) * ss(T * 1.9 + .0055, T * 1.9 + .0050, y); c = mix(c, PALE * .9, m); h = h + .0004 * m
        for l in lines: e, _ = polyline(np.stack([x, y], -1), np.array(l) * [W, H]); a = ss(.0014, .0006, e); c = mix(c, np.clip(full * 1.15, 0, 1), a); c = c * (1 - .5 * np.exp(-((e - .0021) / .0006) ** 2))[..., None]; h = h + .0008 * a; metal = np.maximum(metal, .9 * a)
        if rivets:
            i = T * 2.6; r = np.full(x.shape, 1.0)
            for a in (i, W - i):
                for b in (i, H - i): r = np.minimum(r, np.hypot(x - a, y - b))
            s = ss(.0024, .0019, r); c = mix(c, np.clip(BRASS * 1.3, 0, 1), s); c = mix(c, PALE, .8 * s * ss(.0012, .0004, r)); h = h + .0010 * np.sqrt(np.clip(1 - (r / .0024) ** 2, 0, 1)); c = c * (1 - .55 * ss(.0038, .0024, r) * (1 - s))[..., None]; metal = np.maximum(metal, .9 * s)
        for l in glow: e, _ = polyline(np.stack([x, y], -1), np.array(l) * [W, H]); a = ss(.0038, .0031, e); c = mix(c, DEEP * .7, a); h = h - .0008 * a; a = ss(.0022, .0016, e); c = mix(c, GLOW, a); metal, rough = metal * (1 - a), rough + (.4 - rough) * a
        return np.clip(c, 0, 1), h, rough, metal
    return fn
def paint_brass(px): w, _ = scratches(px.p); return np.clip(shiny(px.p, px.n, ss(.55, .85, fbm(px.p + 3, .014))), 0, 1), 0, .26 + .18 * w, .95
def wheel(name, centre, out, up, r, thick, teeth, depth, back=.004, turn=0.0, cap=None):
    """A real gear: its outline cut from thick sheet with bevelled teeth. The front is a flat picture, painted by `cap` or as spokes."""
    out = unit(np.array(out, float)); up = np.array(up, float); up = unit(up - out * (up @ out)); rt = np.cross(up, out); c = np.array(centre, float); pts = []
    for k in range(teeth):
        for da, q in ((-.30, 1 - depth), (-.17, 1), (.17, 1), (.30, 1 - depth)): a = (k + da) / teeth * 2 * PI + turn; pts.append((math.cos(a) * q, math.sin(a) * q))
    pts = np.array(pts); n = len(pts); ring = lambda s, z: c + (rt * pts[:, :1] + up * pts[:, 1:]) * r * s + out * z; b = min(.0016, r * .07); co = np.vstack([ring(1, -back), ring(1, thick - b), ring(1 - b / r, thick), [c + out * thick]]); f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(2) for j in range(n)] + [(2 * n + j, 2 * n + (j + 1) % n, 3 * n) for j in range(n)]
    q = np.vstack([pts * 1.10, pts * 1.03, pts * (1 - b / r), [[0, 0]]]); o = outward(mesh(name, co, f), c - out * .02); own_uv(o, q / 2.24 + .5); return o, q * r
def paint_wheel(r, teeth, spokes=5):
    def fn(px):
        x, y = px.extra[..., 0], px.extra[..., 1]; d = np.hypot(x, y); a = np.arctan2(y, x); w, fine = scratches(px.p); c = shiny(px.p, px.n, ss(.5, .8, fbm(px.p + 5, .01))) * 1.05; turned = .5 + .5 * np.sin(d * 2 * PI / .0011); c = c * (.94 + .10 * turned)[..., None]; c = c * (1 + .28 * np.cos(2 * a - 1.1))[..., None]
        gap = ss(r * .70, r * .67, d) * ss(r * .29, r * .32, d) * ss(r * .075, r * .10, np.abs(np.sin(a * spokes / 2)) * d * 2 / spokes * 1.6); c = mix(c, srgb('#0d0f10'), gap); rim = np.exp(-((d - r * .715) / (r * .018)) ** 2) + np.exp(-((d - r * .275) / (r * .018)) ** 2); c = mix(c, PALE, .7 * np.clip(rim, 0, 1)); hub = ss(r * .17, r * .15, d); c = mix(c, srgb('#7e2417'), hub); c = mix(c, [1, .8, .72], .8 * hub * ss(r * .06, r * .02, np.hypot(x + r * .05, y - r * .05)))
        return np.clip(c, 0, 1), -.0018 * gap + .0009 * hub + .00004 * turned, .27 + .15 * w + .4 * gap, .95 * (1 - gap) * (1 - hub)
    return fn

# ---------- clothes ----------
suit = take(human, tights & (P[:, 2] < NECK + .03), 'suit'); apply(suit, 'SUBSURF', levels=1); skin_suit = tree(suit); sh, el, wr, hip, kn, an = (J['l-' + k] for k in ('shoulder', 'elbow', 'hand', 'upper-leg', 'knee', 'ankle')); arm = unit(el - sh); low = unit(wr - el); WAIST = hip[2] + .085
torso = Tube(skin_suit, (0, -.015, hip[2] - .03), (0, -.015, sh[2] + .03), hull=True, reach=.24, soft=(2, 1)); TV = lambda z: (z - hip[2] + .03) / (sh[2] + .06 - hip[2]); upper = Tube(skin_suit, sh, el, ref=(1, 0, 1), reach=.10); fore = Tube(skin_suit, el, wr, ref=(1, 0, 1), reach=.10); shin = Tube(skin_suit, kn, an, reach=.12); sp = points(suit)

# the coat's upper half: the body's own shape, smoothed like heavy wool
reach_arm = lambda p: ((np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1) - el) @ low) / np.linalg.norm(wr - el)
coat = take(suit, (sp[:, 2] > WAIST - .010) & (reach_arm(sp) < .80) & (sp[:, 2] < NECK - .035), 'coat'); relax(coat, 30); q = points(coat); n = normals(coat); limb = ss(.17, .23, np.abs(q[:, 0])); fold = .0032 * np.sin(((np.abs(q[:, 0]) - .23) * 95) + 5 * q[:, 1] * 9 + 1.3 * np.sin(q[:, 2] * 60)) * limb * np.exp(-((np.linalg.norm(np.abs(q) * [1, 0, 0] + q * [0, 1, 1] - el, axis=1)) / .085) ** 2)
move(coat, q + n * (.0115 + .0030 * limb + fold)[:, None]); push_out(coat, suit, .005)

# the coat's long tails: one for each leg, open in front and split behind
def tail():
    T0, T1 = 17.0, 177.0; NU, NV = 45, 26; HEM = kn[2] - .185; U, W = np.meshgrid(np.linspace(0, 1, NU), np.linspace(0, 1, NV)); z = (WAIST - .012) * (1 - W) + (HEM + .035 * (1 - ss(0, .35, U))) * W
    ang = np.radians((T0 + 13 * W ** 1.3) * (1 - U) + (T1 + 7 * W) * U); top = np.linalg.norm((torso.at(np.degrees(ang), TV(WAIST - .012)) - at(0, -.015, 0))[..., :2], axis=-1); hips = np.linalg.norm((torso.at(np.degrees(ang), 0.02) - at(0, -.015, 0))[..., :2], axis=-1); drop = (WAIST - z)
    r = top + .012 + (np.maximum(hips - top, 0) + .020) * ss(0, .12, drop) + .014 * np.cos(ang / 2) * ss(.25, .45, drop) + .105 * np.clip(drop - .06, 0, 1) + .020 * np.sin(ang) * W; pleat = np.sin(ang * 5.2 + .8 + 1.1 * np.sin(W * 2.2)) * .55 + np.sin(ang * 10.3 + 2.0 + .7 * W * 3) * .25; r = r + .030 * ss(.10, 1.0, W) * pleat * ss(0, .10, U) * ss(1, .92, U)
    G = np.stack([np.sin(ang) * r, -.015 - np.cos(ang) * r * (.94 + .06 * W), z], -1); S = np.linalg.norm(np.diff(G, axis=1), axis=-1).mean(0).sum(); H = WAIST - HEM; return G, np.stack([U * S, W * H], -1), (S, H)
TG, TE, TS = tail(); N = unit(np.cross(np.gradient(TG, axis=1), np.gradient(TG, axis=0))); N *= np.sign((N * (TG - [0, -.015, 1])).sum(-1).mean()); thick = .0045
outer_t = outward(grid('tails', TG), at(0, 0, .7)); rim = [TG[:, 0], TG[-1], TG[:, -1]]
def tail_weights(p):
    drop = np.clip((WAIST - p[:, 2]) / (WAIST - kn[2]), 0, 1.6); k = .90 * ss(.02, .42, drop); calf = .80 * ss(.90, 1.22, drop); return {'Hips': 1 - k, 'LeftUpLeg': k * (1 - calf), 'LeftLeg': k * calf}
own_uv(outer_t, np.stack([TE[..., 0] / TS[0], 1 - TE[..., 1] / TS[1]], -1).reshape(-1, 2)); tails, tail_ex = pair(outer_t, tail_weights(TG.reshape(-1, 3)), TE.reshape(-1, 2))
edge_loop = np.concatenate([TG[:, 0], TG[-1, 1:], TG[::-1, -1][1:]]); edge_n = np.concatenate([N[:, 0], N[-1, 1:], N[::-1, -1][1:]]); iu, iw = np.meshgrid(np.linspace(0, 1, TG.shape[1]), np.linspace(0, 1, TG.shape[0])); IG = TG - N * (thick + .0085 * ss(0, .10, np.minimum(np.minimum(iu, 1 - iu), 1 - iw)))[..., None]; IG = IG[np.r_[0:25:2, 25]][:, ::2]; inside_t = grid('lining', IG); outward(inside_t, at(0, 0, .7)); inside_t.data.flip_normals(); ui, wi = np.meshgrid(np.linspace(0, 1, IG.shape[1]), np.linspace(0, 1, IG.shape[0])); own_uv(inside_t, np.stack([ui, 1 - wi], -1).reshape(-1, 2)); lining, _ = pair(inside_t, tail_weights(IG.reshape(-1, 3)))
piping = grid('piping', np.stack([edge_loop + edge_n * .0022, edge_loop + unit(edge_loop - np.roll(edge_loop, 1, 0)) * 0 + edge_n * .0002, edge_loop - edge_n * (thick + .0012)], 1)); own_uv(piping, np.stack([np.tile([.1, .5, .9], len(edge_loop)), np.repeat(np.linspace(0, 1, len(edge_loop)), 3)], 1)); piping, _ = pair(piping, tail_weights(points(piping)))

# trousers and boots
leg = take(suit, (sp[:, 2] < WAIST + .03) & (sp[:, 2] > kn[2] - .16) & (np.abs(sp[:, 0]) < .33), 'trousers'); relax(leg, 8); q = points(leg); d = np.abs(q[:, 2] - kn[2]); move(leg, q + normals(leg) * (.0045 + .0025 * np.sin(q[:, 2] * 150 + 14 * q[:, 1] * 3) * np.exp(-(d / .09) ** 2))[:, None])
def boot():
    foot = take(suit, sp[:, 2] < kn[2] - .075, 'boot'); relax(foot, 18); q = points(foot); n = normals(foot); f = ss(an[2] + .06, an[2] - .02, q[:, 2]); q = q + n * (.0105 + .0035 * f)[:, None]; q[:, 2] = np.maximum(q[:, 2], .020); move(foot, q); keep = points(foot); return foot
boots = boot(); bp = points(boots); LOW = bp[bp[:, 2] < .07]; right_side = lambda p: p[:, 0] > 0
def sole():
    p = LOW[LOW[:, 0] > 0]; c = p.mean(0); d = p - c; w, v = np.linalg.eigh(np.cov(d[:, :2].T)); long = v[:, 1] * np.sign(-v[1, 1]); side = np.array([-long[1], long[0]]); s, t = d[:, :2] @ long, d[:, :2] @ side; A = np.linspace(s.min(), s.max(), 15); outline = []
    lim = lambda a, sign: (lambda m: (t[m] * sign).max() if m.any() else 0)(np.abs(s - a) < .014)
    right = np.array([lim(a, 1) for a in A]); left = np.array([lim(a, -1) for a in A]); right[1:-1] = (right[:-2] + 2 * right[1:-1] + right[2:]) / 4; left[1:-1] = (left[:-2] + 2 * left[1:-1] + left[2:]) / 4; right[[0, -1]] *= .62; left[[0, -1]] *= .62
    ring = np.array([[a, b] for a, b in zip(A, right)] + [[a, -b] for a, b in zip(A[::-1], left[::-1])]); n = len(ring); grow = lambda k: ring + unit(ring) * k; lift = lambda r, z: np.stack([c[0] + r[:, 0] * long[0] + r[:, 1] * side[0], c[1] + r[:, 0] * long[1] + r[:, 1] * side[1], z], 1); heel = ss(A[0] + .085, A[0] + .075, ring[:, 0])
    rows = [lift(grow(-.002), np.full(n, .034)), lift(grow(.0045), np.full(n, .032)), lift(grow(.0055), np.full(n, .024)), lift(grow(.0045), .014 - .013 * heel), lift(grow(-.004), .013 - .013 * heel)]; o = grid('sole', np.array(rows), close=True); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bm.faces.new([bm.verts[4 * n + i] for i in range(n)]); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free(); return outward(o, c), c, long
soles, FC, FD = sole(); ball = J['l-ball'] if 'l-ball' in J else at(FC[0] + FD[0] * .06, FC[1] + FD[1] * .06, .03); front = lambda p: ss(-.02, .02, (p[:, :2] - ball[:2]) @ FD); w = front(points(soles)); soles, _ = pair(soles, {'LeftFoot': 1 - w, 'LeftToeBase': w})

# hands
hand = take(human, skin & (reach_arm(P) > .86) & (np.abs(P[:, 0]) > .35), 'hands', nat=True)

# ---------- the scarf: two soft rolls around the neck, one end in front and one over the shoulder ----------
collar_tree = tree(head, coat)
def loop(r, z0, tilt, rad, seed, n=64, m=14):
    a = np.linspace(0, 2 * PI, n, endpoint=False); rng = np.random.default_rng(seed); wob = sum(rng.uniform(-1, 1) * np.sin(k * a + rng.uniform(0, 6)) for k in (2, 3, 5)); cy = J['neck'][1] - .006; c = np.stack([np.sin(a) * (r[0] + .003 * wob), cy - np.cos(a) * r[1], z0 + tilt * -np.cos(a) + .004 * wob], 1); T = unit(np.roll(c, -1, 0) - np.roll(c, 1, 0)); O = unit(np.stack([np.sin(a) * r[1], -np.cos(a) * r[0], 0 * a], 1)); Z = np.cross(T, O); Z *= np.sign(Z[:, 2:]); b = np.linspace(0, 2 * PI, m, endpoint=False); R = rad * (1 + .10 * np.sin(3 * a + seed))[:, None] * (1 + .15 * np.sin(3 * b[None] + 2.0 * a[:, None] + seed) + .05 * np.sin(5 * b[None] - 3 * a[:, None]))
    G = c[:, None] + O[:, None] * (np.cos(b) * R * .80)[..., None] + Z[:, None] * (np.sin(b) * R * 1.12)[..., None]; G = np.concatenate([G, G[:1]]); G = np.concatenate([G, G[:, :1]], 1); o = outward(grid('scarf', G), c.mean(0)); fix = normals(o); u, v = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(0, 1, n + 1)); own_uv(o, np.stack([v, u], -1).reshape(-1, 2)); L = 2 * PI * r[0]
    if ((points(o) - np.repeat(np.concatenate([c, c[:1]]), m + 1, 0)) * fix).sum() < 0: o.data.flip_normals()
    return o, np.stack([v * L, u * 2 * PI * rad], -1).reshape(-1, 2)
def fall(path, width, seed, n=30, m=13):
    """A hanging end: a soft strip with folds, laid over whatever is under it."""
    path = np.array(path, float); s = np.linspace(0, len(path) - 1, n); c = np.stack([np.interp(s, range(len(path)), path[:, i]) for i in range(3)], 1)
    for _ in range(6): c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    k = np.linspace(-1, 1, m); G = []; t = np.linspace(0, 1, n); w = np.interp(t, [0, .15, 1], [width * .55, width * .8, width])
    for i, q in enumerate(c):
        front = -1 if q[1] < 0 else 1; row = []
        for j, a in enumerate(k): x = q[0] + a * w[i] / 2; f = .006 * math.sin(a * 5.5 + seed + t[i] * 1.5) * (1 - .3 * t[i]) + .003 * math.sin(a * 11 + seed); hit = under.ray_cast(Vector((x, front * .6, q[2])), Vector((0, -front, 0)), .7)[0]; y = q[1] if hit is None else hit.y; row.append((x, y + front * (.012 + f + .010 * (1 - a * a)), q[2] + .003 * math.sin(a * 4 + i * .3)))
        G.append(row)
    G = np.array(G); G[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4; back = G + np.where(G[..., 1:2] < 0, 1, -1) * at(0, .005, 0); full = np.concatenate([G, back[:, ::-1]], 1); full = np.concatenate([full, full[:, :1]], 1); o = grid('fall', full); mm = full.shape[1]; L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum(); u, v = np.meshgrid(np.concatenate([(k + 1) / 2, (k[::-1] + 1) / 2, [0]]), t); own_uv(o, np.stack([u, 1 - v], -1).reshape(-1, 2)); no = normals(o).reshape(n, mm, 3)
    if (no[n // 2, m // 2] * [0, np.sign(c[n // 2][1]), 0]).sum() < 0: o.data.flip_normals()
    return o, np.stack([u * width, v * L], -1).reshape(-1, 2), (width, L)
def spine_weights(o, up):
    z = points(o)[:, 2]; k = .55 * ss(NECK - .015, NECK + .045, z) * up; s = 1 - k; lo = ss(sh[2] - .10, sh[2] - .26, z); bind(o, {'neck': k, 'Spine': s * (1 - lo), 'Spine01': s * lo})

# ---------- armour ----------
SHAPE = {}
plate('breast', torso, [-34, -47, -44, -24], [34, 47, 44, 24], [TV(1.475), TV(1.490), TV(1.475)], [TV(1.300), TV(1.262), TV(1.232), TV(1.262), TV(1.300)], thick=.010, lift=.015, crown=.005, n=(28, 18), both=False, trim=.0062, tone='dark', fine=1.9, gears=[(.16, .34, .0150, 14), (.84, .34, .0150, 14)], lines=([(.07, .16), (.24, .15), (.36, .22), (.5, .17), (.64, .22), (.76, .15), (.93, .16)], [(.10, .50), (.17, .58), (.17, .80)], [(.90, .50), (.83, .58), (.83, .80)]))
plate('back', torso, [146, 132, 142], [214, 228, 218], [TV(1.480), TV(1.492), TV(1.480)], [TV(1.330), TV(1.290), TV(1.330)], thick=.008, lift=.013, crown=.005, n=(18, 14), both=False, trim=.0055, tone='dark', fine=1.3, gears=[(.5, .42, .030, 20), (.24, .70, .013, 12), (.76, .70, .013, 12)])
hips = Tube(tree(coat), (0, -.012, WAIST - .05), (0, -.012, WAIST + .06), hull=True, reach=.30, soft=(2, 1), grow=.001)
plate('belt', hips, [-179.5] * 2, [179.5] * 2, [.80] * 2, [.34] * 2, fine=.55, thick=.006, lift=.006, crown=.001, n=(56, 5), both=False, trim=.0045, tone='dark', rivets=False, ticks=True)
plate('pouch', hips, [62, 62], [92, 92], [.55] * 2, [.0] * 2, thick=.014, lift=.012, crown=.004, n=(8, 8), bevel=.005, bone={'Hips': 1}, trim=.0025, tone='dark')
pole = unit(at(1, -.05, .85)); dome = Dome(sh + arm * .010 + [-.002, 0, .006], pole, arm, (.084, .098, .080)); lame = Dome(sh + arm * .022 + [0, 0, .002], pole, arm, (.076, .092, .076))
plate('lame3', lame, [-64, -58], [64, 58], [.74, .77, .74], [.98, 1.03, .98], thick=.005, lift=-.002, crown=.001, n=(18, 7), bone={'LeftShoulder': .25, 'LeftArm': .75}, trim=.0035, tone='teal', rivets=False)
plate('lame2', lame, [-70, -66], [70, 66], [.60, .61, .60], [.84, .89, .84], thick=.006, lift=.004, crown=.002, n=(18, 7), bone={'LeftShoulder': .5, 'LeftArm': .5}, flare=.003, trim=.004, tone='brass', rivets=False)
plate('pauldron', dome, [-66, -80], [66, 80], [.15, .08, .15], [.66, .71, .66], thick=.009, lift=.009, crown=.005, n=(24, 16), bone={'LeftShoulder': .78, 'LeftArm': .22}, flare=.005, trim=.0072, fine=1.25, tone='teal', lines=([(.10, .14), (.20, .55), (.34, .80)], [(.90, .14), (.80, .55), (.66, .80)], [(.34, .80), (.5, .87), (.66, .80)], [(.30, .16), (.34, .62), (.5, .74), (.66, .62), (.70, .16)]))
plate('elbow', fore, [-150, -140], [-30, -40], [-.05, -.13, -.05], [.13, .22, .13], thick=.007, lift=.012, crown=.009, n=(12, 9), bone={'LeftForeArm': .72, 'LeftArm': .28}, trim=.004, tone='brass', rivets=False)
plate('bracer', fore, [-179.5] * 2, [179.5] * 2, [.30, .26, .30, .26, .30], [.90] * 2, fine=.6, thick=.006, lift=.013, crown=.001, n=(34, 9), bone={'LeftForeArm': 1}, trim=.0045, tone='teal', rivets=False)
plate('guard', fore, [-56, -44], [56, 44], [.22, .14, .22], [.86, .91, .86], thick=.007, lift=.020, crown=.006, n=(16, 16), fine=1.5, bone={'LeftForeArm': 1}, trim=.0045, tone='brass', gears=[(.5, .27, .0165, 15), (.36, .60, .0105, 11), (.64, .60, .0105, 11)], glow=([(.5, .74), (.5, .90)],))
plate('shin', shin, [-64, -58, -46], [64, 58, 46], [.24, .17, .24], [.86, .92, .86], thick=.007, lift=.014, crown=.004, n=(18, 16), bone={'LeftLeg': 1}, ridge=.004, trim=.0045, tone='brass', lines=([(.5, .16), (.24, .36), (.5, .56), (.76, .36), (.5, .16)],), gears=[(.5, .36, .0100, 11)])
plate('knee', shin, [-46, -52, -36], [46, 52, 36], [-.10, -.14, -.10], [.12, .19, .12], thick=.006, lift=.007, crown=.006, n=(14, 11), bone={'LeftUpLeg': .4, 'LeftLeg': .6}, trim=.004, tone='teal', rivets=False, ridge=.003)

# the dial: a lit clock face in a turning gear
DC = torso.at(np.array(0.0), np.array(TV(1.380)), .030); a = torso.at(np.array([-14.0, 14.0]), np.array(TV(1.380))); b = torso.at(np.array(0.0), np.array([TV(1.340), TV(1.420)])); DO = unit(np.cross(a[1] - a[0], b[1] - b[0])); DO *= -np.sign(DO[1]); DR = .047; WHEELS = []
o, ex = wheel('ring', DC, DO, (0, 0, 1), DR * 1.20, .0045, 30, .10, back=.016); bind(o, {'Spine': 1}); ringgear = (o, ex)
def lathe(name, c, out, up, prof, n=40):
    out = unit(np.array(out, float)); up = np.array(up, float); up = unit(up - out * (up @ out)); rt = np.cross(up, out); a = np.linspace(0, 2 * PI, n + 1); G = np.array([c + (rt * np.cos(a)[:, None] + up * np.sin(a)[:, None]) * r + out * z for r, z in prof]); return outward(grid(name, G), c - out * .04)
bez = lathe('bezel', DC, DO, (0, 0, 1), [(DR * 1.03, .004), (DR * 1.02, .0085), (DR * .975, .0105), (DR * .92, .0090), (DR * .90, .0052)]); own_uv(bez, np.stack([np.tile(np.linspace(0, 1, 41), 5), np.repeat(np.linspace(0, 1, 5), 41)], 1)); bind(bez, {'Spine': 1})
face = lathe('dial', DC, DO, (0, 0, 1), [(DR * .91, .0055), (DR * .5, .0062), (.0002, .0064)], 40); a = np.tile(np.linspace(0, 2 * PI, 41), 3); r = np.repeat([.91, .5, .004], 41); dial_ex = np.stack([np.cos(a) * r, np.sin(a) * r], 1); own_uv(face, dial_ex / 1.9 + .5); bind(face, {'Spine': 1})
def paint_dial(px):
    x, y = px.extra[..., 0], px.extra[..., 1]; d = np.hypot(x, y); a = np.arctan2(x, y); lit = .78 + .55 * np.exp(-(d / .42) ** 2) + .12 * np.exp(-((d - .72) / .10) ** 2); c = np.clip(GLOW * lit[..., None], 0, 1); dark = srgb('#130d12'); hr = np.abs((a / (2 * PI) * 12 + .5) % 1 - .5) * 2 * PI / 12 * d; mn = np.abs((a / (2 * PI) * 60 + .5) % 1 - .5) * 2 * PI / 60 * d
    quarter = np.abs((a / (2 * PI) * 4 + .5) % 1 - .5) * 2 * PI / 4 * d; m = np.maximum.reduce([ss(.030, .020, hr) * ss(.585, .60, d) * ss(.79, .775, d), ss(.048, .038, quarter) * ss(.53, .55, d) * ss(.79, .775, d), ss(.010, .004, mn) * ss(.815, .825, d) * ss(.875, .865, d), .9 * np.exp(-((d - .805) / .008) ** 2), .8 * np.exp(-((d - .50) / .008) ** 2), ss(.0, .012, cog(x, y, .30, 16, .05)) * ss(.19, .20, d)])
    for t, l, w in ((math.radians(-52), .47, .036), (math.radians(63), .74, .026)): u, v = x * math.sin(t) + y * math.cos(t), x * math.cos(t) - y * math.sin(t); m = np.maximum(m, ss(w, w * .7, np.abs(v) / np.clip(1.15 - u / l * .75, .2, 2)) * ss(-.12, -.10, u) * ss(l, l - .02, u))  # ten minutes past ten, as every watchmaker sets it
    m = np.maximum(m, ss(.075, .060, d)); return mix(c, dark, m), .0005 * m, .35, 0
for (gx, gz, r, t, h) in ((-.062, 1.432, .0200, 16, .021), (.064, 1.330, .0230, 18, .021), (.0585, 1.4345, .0145, 12, .022), (-.0605, 1.3275, .0160, 13, .022)):
    a = math.degrees(math.atan2(gx, .13)); c = torso.at(np.array(a), np.array(TV(gz)), h); c2 = torso.at(np.array([a - 8, a + 8]), np.array(TV(gz))); c3 = torso.at(np.array(a), np.array([TV(gz - .02), TV(gz + .02)])); no = unit(np.cross(c2[1] - c2[0], c3[1] - c3[0])); no *= -np.sign(no[1]); o, ex = wheel('gear', c, no, (0, 0, 1), r, .004, t, .16, turn=.2 * t); bind(o, {'Spine': 1}); WHEELS.append((o, ex, r, t))
pc = dome.at(np.array(0.0), np.array(.40), .0245); o, ex = wheel('crown', pc, pc - dome.c, arm, .034, .006, 18, .15, back=.010); crown, crown_ex = pair(o, {'LeftShoulder': .78, 'LeftArm': .22}, ex); pc2 = dome.at(np.array(-33.0), np.array(.50), .0225); o, ex = wheel('crown2', pc2, pc2 - dome.c, arm, .0165, .006, 12, .17, back=.010); crown2, crown2_ex = pair(o, {'LeftShoulder': .78, 'LeftArm': .22}, ex)
bc = hips.at(np.array(0.0), np.array(.57), .013); o, ex = wheel('buckle', bc, (0, -1, 0), (0, 0, 1), .031, .006, 16, .13, back=.010); bind(o, {'Hips': 1}); buckle = (o, ex)
def studs():
    """Buttons down both sides of the closed coat front."""
    out = []; ct = tree(coat)
    for z in np.linspace(1.262, WAIST + .070, 4):
        for x in (.048, -.048):
            q, n, _, _ = ct.ray_cast(Vector((x, -.6, z)), Vector((0, 1, 0)))
            if q is None or n.y > 0: n = -n if n is not None else Vector((0, -1, 0))
            b = lathe('stud', np.array(q), n, (0, 0, 1), [(.0088, -.001), (.0088, .0030), (.0072, .0046), (.0055, .0038), (.0002, .0052)], 12); own_uv(b, np.stack([np.tile(np.linspace(0, 1, 13), 5), np.repeat(np.linspace(0, 1, 5), 13)], 1)); out.append(b)
    o = join('studs', out); weights_from(o, suit); return o
stud = studs()
def strap(path, width=.026, thick=.0045):
    """A leather strap laid over the coat, bevelled, with a thin brass line along each edge."""
    ct = tree(coat); path = np.array(path, float); s = np.linspace(0, len(path) - 1, 26); C = np.stack([np.interp(s, range(len(path)), path[:, i]) for i in range(3)], 1); N = np.zeros_like(C)
    for _ in range(4): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    for i, q in enumerate(C): h, n, _, _ = ct.find_nearest(Vector(q)); C[i] = h; N[i] = n if n.dot(h - Vector((0, 0, 1.35))) > 0 else -n
    for _ in range(4): N[1:-1] = unit(N[:-2] + 2 * N[1:-1] + N[2:]); C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    T = unit(np.gradient(C, axis=0)); B = np.cross(T, N); prof = ((-1, -.6), (-1, .7), (-.9, 1), (-.45, 1.05), (.45, 1.05), (.9, 1), (1, .7), (1, -.6)); G = np.stack([C + B * width / 2 * x + N * (.0025 + thick * y) for x, y in prof], 1); o = grid('strap', G)
    if ((points(o) - np.repeat(C, 8, 0)) * normals(o)).sum() < 0: o.data.flip_normals()
    L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum(); own_uv(o, np.stack([np.tile([.02, .08, .14, .3, .7, .86, .92, .98], 26), np.repeat(np.linspace(0, 1, 26), 8)], 1)); m = mirrored(o); [weights_from(x, coat) for x in (o, m)]; return join('strap', [o, m]), (width, L)
STRAPS = [strap([(.066, -.16, 1.462), (.088, -.13, 1.500), (.108, -.06, 1.535), (.110, .02, 1.535), (.092, .09, 1.505), (.070, .13, 1.462)]), strap([(.108, -.14, 1.335), (.155, -.07, 1.330), (.165, .0, 1.330), (.150, .07, 1.335), (.105, .13, 1.345)], .020)]
def paint_strap(size):
    def fn(px): u, y = np.abs(px.u - .5) * 2, px.v * size[1]; n = noise(np.stack([px.u * .03, y, 0 * y], -1), .003); c = srgb('#4a2c1a') * (.75 + .5 * n)[..., None]; e = ss(.07, .04, np.abs(u - .80)); c = mix(c, BRASS * 1.15, e); hole = ss(.0020, .0015, np.hypot((px.u - .5) * size[0], (y / .02 % 1 - .5) * .02)) * (px.v < .22); c = c * (1 - .8 * hole)[..., None]; return c, .0003 * n + .0004 * e, .5 - .2 * e, .9 * e
    return fn

under = tree(coat, head, PLATES[1][0]); LOOPS = [loop((.083, .086), NECK - .030, -.018, .0200, 1), loop((.072, .076), NECK - .002, -.014, .0165, 4)]
for o, _ in LOOPS: spine_weights(o, 1)
FALLS = [fall([(.030, -.10, NECK - .035), (.036, -.12, NECK - .07), (.040, -.13, NECK - .10), (.042, -.14, NECK - .150)], .072, 2), fall([(-.045, .10, NECK - .045), (-.060, .13, NECK - .12), (-.066, .14, NECK - .25), (-.060, .14, NECK - .42)], .090, 5)]
for o, _, _ in FALLS: spine_weights(o, 0)

# ---------- hide what nobody sees, then paint ----------
sp = points(suit); weights_from(coat, suit) if not coat.vertex_groups else None
def paint_wool(px):
    p = px.p; ax = np.abs(p[..., 0]); w = fbm(p, .035); tw = np.sin((p[..., 2] * 1.0 + ax * .9 + p[..., 1] * .6) * 2 * PI / .0032); fuzz = noise(p, .0014); c = np.broadcast_to(TEAL, p.shape) * (.74 + .30 * w + .025 * tw + .14 * fuzz)[..., None] * (1 + .16 * ss(-.2, .9, px.n[..., 2]))[..., None]; fo = fbm(p * [1, 1, 2.2], .045); c = c * (.94 + .12 * ss(.3, .7, fo))[..., None]; h = .00003 * tw + .00012 * fuzz + .0036 * fo * ss(.02, .06, np.abs(ax - .10) + np.maximum(0, .1 - np.abs(p[..., 2] - 1.38))); front = (p[..., 1] < -.02) & (ax < .16); m = 0 * ax; seam = 0 * ax
    if front.any():
        l1, _ = polyline(np.stack([ax, p[..., 2]], -1), [(.074, WAIST - .04), (.080, 1.28), (.125, 1.42)]); m = ss(.0030, .0022, l1) * front
        seam = ss(.0012, .0004, np.abs(l1 - .0055)) * front + ss(.0011, .0003, np.abs(p[..., 0] + .012)) * front * (p[..., 2] < 1.30)
    side, _ = polyline(np.stack([p[..., 1], p[..., 2]], -1), [(.010, WAIST - .04), (.004, 1.36)]); seam = np.maximum(seam, ss(.0012, .0003, side) * (ax > .09) * (ax < .2)); c = c * (1 - .5 * np.clip(seam, 0, 1))[..., None]; h = h - .0006 * seam; c = mix(c, BRASS * (.75 + .5 * noise(p, .0011))[..., None], m); return np.clip(c, 0, 1), h + .0008 * m, .82 - .3 * m, .45 * m
def paint_tail(px):
    x, y, p = px.extra[..., 0], px.extra[..., 1], px.p; W, H = TS; d = np.minimum(np.minimum(x, W - x), H - y); w = fbm(p, .04); tw = np.sin((x * 1.0 + y) * 2 * PI / .0036); fuzz = noise(p, .0015); c = np.broadcast_to(TEAL, p.shape) * (.74 + .30 * w + .07 * tw + .12 * fuzz)[..., None] * (1.06 - .22 * ss(.3, 1, y / H))[..., None]; h = .00012 * tw + .0001 * fuzz; run = np.where(d == H - y, x, y); thread = .75 + .5 * noise(p, .0011)
    band = ss(.0075, .0068, np.abs(d - .0145)); c = mix(c, srgb('#0f2c31'), .75 * ss(.0265, .0255, d)); lines = np.maximum(ss(.0016, .0009, np.abs(d - .0045)), ss(.0013, .0007, np.abs(d - .0255))); tick = ss(.0009, .0004, np.abs((run / .0075) % 1 - .5) * .0075) * ss(.0105, .0098, np.abs(d - .0135) * 1.6); long = ss(.0013, .0007, np.abs((run / .0375) % 1 - .5) * .0375) * band; cx = (run / .0375 % 1) * .0375 - 0; r = np.hypot(np.where(cx > .01875, cx - .0375, cx), d - .0150); cogw = ss(0, .0006, cog(np.where(cx > .01875, cx - .0375, cx), d - .0150, .0066, 9, .0014)) * ss(.0026, .0032, r); m = np.maximum.reduce([lines, tick * (r > .0085), long, cogw])
    c = mix(c, srgb('#c08a3e') * thread[..., None], m); return np.clip(c, 0, 1), h + .0007 * m, .82 - .34 * m, .5 * m
def paint_lining(px): u, v = px.p[..., 0], px.p[..., 2]; w = fbm(px.p, .03); d = np.abs(np.sin((u + px.p[..., 1]) * 160)) * np.abs(np.sin(v * 160)); return srgb('#6e2a1c') * (.62 + .45 * w + .22 * ss(.75, .95, d))[..., None], 0, .42, 0
def paint_scarf(px):
    x, y, p = px.extra[..., 0], px.extra[..., 1], px.p; w = fbm(p, .02); k = np.sin(x * 2 * PI / .0042) * np.sin(y * 2 * PI / .0042); long = noise(np.stack([x * .15, y, 0 * x], -1), .004); c = RUST * (.70 + .34 * w + .14 * k + .24 * long)[..., None]; s = ss(.0016, .0008, np.abs((y / .030) % 1 - .5) * .030); c = mix(c, srgb('#c98f45') * (.8 + .3 * noise(p, .0012))[..., None], .75 * s); return np.clip(c, 0, 1), .00022 * k + .0009 * long, .88, 0
def paint_fall(size):
    W, L = size
    def fn(px):
        x, y, p = px.extra[..., 0], px.extra[..., 1], px.p; w = fbm(p, .02); k = np.sin(x * 2 * PI / .0042) * np.sin(y * 2 * PI / .0042); long = noise(np.stack([x, y * .15, 0 * x], -1), .004); c = RUST * (.72 + .34 * w + .14 * k + .22 * long)[..., None]; e = L - y; s = np.maximum.reduce([ss(.0018, .0010, np.abs(e - q)) for q in (.030, .036, .066)] + [ss(.0012, .0006, np.abs((x / .010) % 1 - .5) * .010 - .0004) * ss(.0105, .0100, np.abs(e - .051))]); c = mix(c, srgb('#c98f45') * (.8 + .3 * noise(p, .0012))[..., None], .85 * s); fr = ss(.020, .017, e); c = c * (1 - .55 * fr * ss(.0006, .0002, np.abs((x / .0030) % 1 - .5) * .0030 - .0004))[..., None]; return np.clip(c, 0, 1), .00022 * k + .0008 * long, .88, 0
    return fn
def paint_trouser(px): p = px.p; w = fbm(p * [1, 1, .4], .03); hb = np.sin((np.abs(p[..., 0]) + p[..., 1]) * 2 * PI / .006 + np.sign(np.sin(p[..., 2] * 2 * PI / .02)) * p[..., 2] * 900); return np.broadcast_to(srgb('#2b2c33'), p.shape) * (.75 + .35 * w + .08 * hb)[..., None], .00012 * hb + .0012 * w, .85, 0
def paint_boot(px):
    p = px.p; n = fbm(p, .0032); w = fbm(p, .03); c = srgb('#3b2417') * (.62 + .34 * n + .42 * w)[..., None]; c = mix(c, srgb('#7a5233'), .40 * ss(.55, .8, w) * ss(.2, .9, -px.n[..., 1] + px.n[..., 2])); s = ss(.0010, .0004, np.abs(p[..., 2] - .118)) + ss(.0010, .0004, np.abs(p[..., 2] - .110)); c = c * (1 - .5 * np.clip(s, 0, 1))[..., None]; h = .0004 * n - .0005 * s; m = 0 * w; q = np.stack([np.abs(p[..., 0]), p[..., 1]], -1); along = (q - FC[:2]) @ FD; low = p[..., 2]
    for z in (.150, .205, .260): e = np.abs(low - z - .10 * (q[..., 1] + .01)); b = ss(.0085, .0078, e); c = mix(c, srgb('#26160e') * (.8 + .4 * n)[..., None], b); h = h + .0012 * b; k = ss(.0011, .0005, np.abs(e - .0068)); c = mix(c, BRASS * 1.1, k); m = np.maximum(m, k); u = np.stack([along - .012 + .02 * (z - .15), e], -1); f = np.max(np.abs(u) / [.011, .0115], -1); b = ss(1, .92, f) * ss(.55, .63, f); c = mix(c, shiny(p, px.n, 0 * w) * 1.1, b); m = np.maximum(m, b); h = h + .0014 * b
    cap = ss(.078, .080, along) * ss(.10, .09, low); c = mix(c, shiny(p, px.n * [1, 1, .3], ss(.55, .85, w)) * .62, cap); line = np.exp(-((along - .083) / .0010) ** 2) * (low < .1); c = c * (1 - .6 * line)[..., None]; m = np.maximum(m, cap); return np.clip(c, 0, 1), h - .0006 * line, .42 + .22 * w - .15 * m, .95 * m
def paint_hand(px): a, b = sample(OLDER, px.nat), sample(YOUNGER, px.nat); r = max(2, int(14 * K)); d = a / (blur(a, r) + .02) * .5 + b / (blur(b, r) + .02) * .5; return np.clip(TONE * np.clip(d, .6, 1.3) ** 1.1 * [1, .97, .95], 0, 1), .00008 * noise(px.p, .0012), .58, 0
def drop_hidden(o, keep):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not any(keep[v.index] for v in f.verts)], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
bpy.data.objects.remove(suit)
q = points(coat); covered = tree(*[p[0] for p in PLATES if p[0].name in ('breast', 'back', 'bracer', 'pauldron')]); cn = normals(coat); drop_hidden(coat, np.array([covered.ray_cast(Vector(a + b * .002), Vector(b), .03)[0] is None or not (abs(a[0]) > .37 or (abs(a[0]) < .07 and 1.30 < a[2] < 1.44)) for a, b in zip(q, cn)]))
q = points(leg); ln = normals(leg); shell = tree(tails); drop_hidden(leg, np.array([a[2] < WAIST - .02 and not (a[1] > -.02 and a[2] > .80 and abs(a[0]) > .045 and (shell.find_nearest(Vector(a))[3] < .022 or shell.ray_cast(Vector(a - b * .01), Vector(b), .04)[0] is not None)) for a, b in zip(q, ln)]))

for o, r in ((hand, .55), (boots, .55), (leg, .45), (coat, .8)): apply(o, 'DECIMATE', ratio=r)
for i, (o, z) in enumerate(STRAPS): atlas.add(o, px(1484 + 60 * i, 1740, 56, 300), paint_strap(z), uv='own', strip=z, dark=0)
atlas.add(coat, px(0, 440, 760, 640), paint_wool); atlas.add(tails, px(960, 0, 720, 560), paint_tail, uv='own', extra=tail_ex, dark=.6); atlas.add(lining, px(1696, 1888, 160, 152), paint_lining, uv='own'); atlas.add(piping, px(1864, 1888, 16, 152), paint_brass, uv='own')
atlas.add(leg, px(0, 0, 260, 300), paint_trouser); atlas.add(boots, px(264, 0, 330, 430), paint_boot); atlas.add(soles, px(770, 0, 170, 110), lambda px: (srgb('#17110d') * (.7 + .5 * fbm(px.p, .006))[..., None], 0, .8, 0)); atlas.add(hand, px(1130, 1736, 350, 276), paint_hand)
for i, (o, ex) in enumerate(LOOPS): atlas.add(o, px(1690, 1100 + 100 * i, 350, 96), paint_scarf, uv='own', extra=ex, dark=.85)
for i, (o, ex, z) in enumerate(FALLS): atlas.add(o, px(1690 + 160 * i, 1310, 150, 360), paint_fall(z), uv='own', extra=ex, dark=.7)
atlas.add(face, px(1690, 0, 240, 240), paint_dial, uv='own', extra=dial_ex, dark=.1); atlas.add(ringgear[0], px(1690, 244, 240, 240), paint_wheel(DR * 1.2, 30), uv='own', extra=ringgear[1], dark=.6); atlas.add(bez, px(1690, 488, 350, 24), paint_brass, uv='own', dark=.4)
atlas.add(crown, px(1934, 0, 112, 112), paint_wheel(.034, 18), uv='own', extra=crown_ex, dark=.5); atlas.add(crown2, px(1934, 116, 112, 112), paint_wheel(.0165, 12, 4), uv='own', extra=crown2_ex, dark=.5); atlas.add(buckle[0], px(1934, 232, 112, 112), paint_wheel(.031, 16, 6), uv='own', extra=buckle[1], dark=.4); atlas.add(stud, px(1934, 350, 112, 60), paint_brass, uv='own', dark=.4)
for i, (o, ex, r, t) in enumerate(WHEELS): atlas.add(o, px(1690 + 88 * i, 516, 84, 84), paint_wheel(r, t, 4 + i % 2), uv='own', extra=ex, dark=.5)
# the plates share what is left: a shelf packing finds the largest scale that fits
AREAS = [(960, 566, 724, 930), (1690, 604, 356, 490), (770, 116, 186, 964), (598, 0, 168, 436)]
def shelves(scale):
    spots, area, y, x, row = {}, 0, 0, 0, 0
    for i in sorted(range(len(PLATES)), key=lambda i: -PLATES[i][2][1] * PLATES[i][4]):
        w, h = (int(v * scale * PLATES[i][4]) + 6 for v in PLATES[i][2])
        while True:
            if area == len(AREAS): return None
            X, Y, WW, HH = AREAS[area]
            if x + w <= WW and y + h <= HH: spots[i] = (X + x, Y + y, w, h); x += w; row = max(row, h); break
            if x and w <= WW: y += row; x = row = 0
            else: area += 1; x = y = row = 0
    return spots
scale = next(k for k in range(2400, 100, -10) if shelves(k)); spots = shelves(scale); print('plates', len(PLATES), 'pixels per metre', scale)
for i, (o, ex, _, fn, _) in enumerate(PLATES): atlas.add(o, px(*spots[i]), fn, uv='own', extra=ex, dark=.6)

atlas.layout(); atlas.shade(); atlas.paint()
if os.environ.get('SHEET'): i = bpy.data.images.new('s', SIZE, SIZE); i.pixels.foreach_set(np.dstack([atlas.color, np.ones((SIZE, SIZE), np.float32)]).astype(np.float32).ravel()); i.filepath_raw = os.environ['SHEET']; i.file_format = 'PNG'; i.save()
opening = edge[edge[:, 0] > 0]; person = finish(atlas, rig, OUT); print('entry', json.dumps(entry(person, opening, line, curve=curve)))
