"""Modelli originali di Consortium Zero (Blender headless): veicoli e arredo urbano cyberpunk.
Uso: Blender -b --factory-startup -P build_props.py -- <cartella-out-glb>
Unità in metri, fronte = -Y in Blender (= +Z in glTF). I nomi dei materiali sono gli slot dello shader di gioco."""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
OUT = sys.argv[sys.argv.index("--") + 1]; os.makedirs(OUT, exist_ok=True)
MATS = dict(paint=(.6, .6, .65), dark=(.035, .04, .05), glass=(.03, .05, .08), head=(1, .95, .8), tail=(1, .08, .1), accent=(.1, .9, 1), metal=(.38, .41, .46), blue=(.15, .35, 1), warm=(1, .7, .35), concrete=(.3, .31, .33), wood=(.23, .14, .08), leaf=(.09, .22, .1), tire=(.02, .02, .022), white=(.72, .74, .78), rust=(.3, .15, .08), yellow=(.75, .5, .05), screen=(.2, .9, 1))
def mat(n):
    m = bpy.data.materials.get(n)
    if not m:
        m = bpy.data.materials.new(n); m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"); b.inputs["Base Color"].default_value = (*MATS[n], 1)
    return m
parts = []
def add(bm, m, bevel=0, seg=1, smooth=False):
    me = bpy.data.meshes.new("p"); bm.normal_update(); bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
    o = bpy.data.objects.new("p", me); bpy.context.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = math.radians(35)
    for p in me.polygons: p.use_smooth = smooth
    parts.append(o); return o
def box(m, sx, sy, sz, x=0, y=0, z=0, bevel=.02, rot=None, taper=None, seg=1):
    """z = base del parallelepipedo; taper=(kx,ky) scala la faccia superiore."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        up = v.co.z > 0; k = taper if (taper and up) else (1, 1)
        v.co = Vector((v.co.x * sx * k[0], v.co.y * sy * k[1], v.co.z * sz))
    M = Matrix.Translation((x, y, z + sz / 2)) @ (Matrix.Rotation(rot[0], 4, rot[1]) if rot else Matrix.Identity(4))
    bm.transform(M); return add(bm, m, min(bevel, min(sx, sy, sz) * .3))
def cyl(m, r, h, x=0, y=0, z=0, r2=None, n=12, axis="Z", smooth=True, bevel=0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    R = {"Z": Matrix.Identity(4), "X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X")}[axis]
    bm.transform(Matrix.Translation((x, y, z + (h / 2 if axis == "Z" else 0))) @ R); return add(bm, m, bevel, smooth=smooth)
def ball(m, r, x=0, y=0, z=0, s=(1, 1, 1), n=10):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(4, n // 2), radius=r)
    bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*s, 1))); return add(bm, m, smooth=True)
def hull(m, st, n=16, e=4, xo=0, cap=True):
    """Scafo per sezioni superellittiche: st = [(y, semi-largh, z0, z1[, esponente])]."""
    bm = bmesh.new(); rings = []
    for s in st:
        y, w, z0, z1 = s[:4]; ex = s[4] if len(s) > 4 else e; ring = []
        for i in range(n):
            a = (i + .5) / n * math.tau; c, q = math.cos(a), math.sin(a)
            ring.append(bm.verts.new((xo + math.copysign(abs(c) ** (2 / ex), c) * w, y, (z0 + z1) / 2 + math.copysign(abs(q) ** (2 / ex), q) * (z1 - z0) / 2)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = add(bm, m, smooth=True)
    return o
def finish(name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH"); bpy.ops.object.join(); o = bpy.context.object
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    try: bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    except Exception: pass
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_texcoords=False)
    bpy.ops.object.delete(); parts.clear(); print("PROP", name)
def wheel(x, y, r=.34, w=.24):
    cyl("tire", r, w, x, y, r, n=18, axis="X", bevel=.03); s = 1 if x > 0 else -1
    cyl("metal", r * .62, .02, x + s * w / 2, y, r, n=12, axis="X"); cyl("accent", r * .66, .012, x + s * (w / 2 - .002), y, r, n=18, axis="X")

# ------------------------------------------------ automobili
def car(kind):
    L, W = {"sport": (2.12, .96), "car": (2.05, .92), "taxi": (2.05, .92), "police": (2.1, .95)}[kind]
    hz = .72 if kind == "sport" else .82; top = 1.14 if kind == "sport" else 1.38
    P = "paint"
    hull(P, [(-L, W * .72, .34, .56, 6), (-L * .96, W * .9, .24, .62, 6), (-L * .7, W, .2, hz - .06, 6), (-L * .2, W, .2, hz, 7), (L * .45, W, .2, hz + .04, 7), (L * .85, W * .96, .24, hz + .05, 6), (L * .99, W * .85, .34, hz - .02, 6)], n=24)
    f, b = (-.95, 1.55) if kind != "sport" else (-.75, 1.7)
    hull("glass", [(f - .25, W * .74, hz - .16, hz - .04, 5), (f + .62, W * .72, hz - .1, top - .05, 4.5), (.55, W * .72, hz - .1, top, 4.5), (b - .1, W * .7, hz - .1, hz + .16, 5)], n=20)
    hull(P, [(f + .55, W * .62, top - .12, top - .02, 4), (f + .75, W * .66, top - .09, top + .025, 4), (.55, W * .66, top - .08, top + .03, 4), (b - .75, W * .6, top - .16, top - .04, 4)], n=16)
    for s in (-1, 1):
        for y in (-1.28, 1.25): wheel(s * (W - .12), y); cyl("dark", .4, .12, s * (W - .05), y, .36, n=16, axis="X")
        box("dark", .05, 1.7, .1, s * (W - .01), 0, .2); box("accent", .02, 1.55, .025, s * (W + .015), 0, .3, bevel=0)
        box("dark", .16, .1, .07, s * (W + .02), -.62, hz + .02)
    box("head", W * 1.62, .05, .045, 0, -L * .985, .53, bevel=.01); box("dark", W * 1.3, .06, .14, 0, -L * .985, .33)
    for s in (-1, 1): box("head", .3, .07, .07, s * W * .62, -L * .965, .5, bevel=.015)
    box("tail", W * 1.66, .05, .05, 0, L * .985, .66, bevel=.01); box("dark", W * 1.3, .06, .18, 0, L * .98, .34)
    if kind == "sport": box("dark", W * 1.7, .3, .04, 0, L * .93, .98); [box("dark", .04, .15, .22, s * .6, L * .9, .78) for s in (-1, 1)]
    if kind == "taxi": box("yellow", .55, .22, .16, 0, .15, top + .02); box("warm", .5, .235, .1, 0, .15, top + .05, bevel=0)
    if kind == "police":
        box("dark", 1.2, .26, .07, 0, .1, top); box("blue", .5, .24, .11, -.32, .1, top + .06, bevel=.02); box("tail", .5, .24, .11, .32, .1, top + .06, bevel=.02)
        for s in (-1, 1): box("dark", .02, 1.0, .3, s * (W + .008), .15, .42, bevel=0)
        box("dark", 1.5, .08, .28, 0, -L - .03, .24)
    finish(kind)
for k in ("car", "sport", "taxi", "police"): car(k)

def van():
    hull("paint", [(-2.5, .82, .3, .7, 7), (-2.42, .98, .26, 1.0, 7), (-1.75, 1.05, .26, 1.9, 8), (-1.3, 1.06, .26, 2.16, 10), (2.35, 1.06, .26, 2.2, 10), (2.45, 1.0, .32, 2.1, 9)], n=28)
    hull("glass", [(-2.4, .84, .98, 1.12, 6), (-1.72, .9, 1.0, 1.92, 7), (-1.62, .88, 1.1, 1.86, 7)], n=16)
    for s in (-1, 1):
        for y in (-1.6, 1.5): wheel(s * .96, y, .38); cyl("dark", .45, .14, s * 1.0, y, .4, n=16, axis="X")
        box("glass", .03, .6, .5, s * 1.055, -1.1, 1.2); box("accent", .02, 3.2, .04, s * 1.07, .5, .62, bevel=0); box("dark", .03, 2.3, .8, s * 1.06, .9, .95); box("metal", .05, 2.4, .05, s * 1.07, .9, 1.8)
        box("head", .34, .06, .09, s * .62, -2.44, .72); box("tail", .1, .05, .5, s * .92, 2.45, 1.1)
    box("dark", 1.5, .06, .2, 0, -2.49, .36); box("metal", .8, .9, .22, 0, .8, 2.18); cyl("dark", .3, .06, 0, .8, 2.4, n=14); box("accent", 1.5, .03, .04, 0, 2.47, 1.95, bevel=0)
    finish("van")
van()

def armored():
    hull("paint", [(-3.0, 1.0, .55, 1.0, 9), (-2.7, 1.25, .45, 1.35, 9), (-1.7, 1.32, .42, 1.75, 9), (-1.2, 1.32, .42, 2.0, 10), (2.7, 1.32, .42, 2.05, 10), (2.95, 1.2, .6, 1.9, 9)], n=24)
    box("glass", 1.7, .1, .28, 0, -2.02, 1.62, rot=(-.7, "X")); box("dark", 2.5, .3, .45, 0, -2.95, .38, bevel=.05)
    for s in (-1, 1):
        for y in (-1.95, -.65, .65, 1.95): wheel(s * 1.18, y, .5, .36)
        box("dark", .16, 5.0, .16, s * 1.3, 0, 1.0); box("metal", .08, 1.3, .6, s * 1.34, -.7, 1.2); box("metal", .08, 1.5, .6, s * 1.34, 1.1, 1.2)
        box("head", .32, .06, .12, s * .85, -2.93, .92); box("tail", .3, .05, .1, s * .95, 2.97, 1.2); box("tail", .04, 1.6, .05, s * 1.39, .2, 1.05, bevel=0)
    for y in (-.2, 1.9): box("dark", 1.1, .8, .1, 0, y, 2.03)
    cyl("dark", .85, .14, 0, .75, 2.05, n=20); finish("armored")
    cyl("paint", .72, .42, 0, 0, 0, r2=.52, n=10, smooth=False); box("dark", .5, .5, .3, 0, -.45, .08); box("tail", .3, .03, .06, 0, -.71, .2, bevel=0)
    for s in (-1, 1): cyl("metal", .055, 1.5, s * .13, -1.3, .22, n=8, axis="Y"); cyl("dark", .085, .3, s * .13, -1.95, .22, n=8, axis="Y")
    finish("turret")
armored()

def truck():
    hull("paint", [(-3.6, 1.05, .4, 1.0, 8), (-3.5, 1.2, .36, 1.5, 9), (-2.9, 1.25, .36, 2.5, 9), (-1.9, 1.25, .36, 2.65, 10)], n=24)
    box("glass", 2.1, .08, .85, 0, -3.23, 1.62, rot=(-.5, "X")); box("dark", 2.3, 5.4, .3, 0, 1.0, .62); box("white", 2.45, 5.0, 2.1, 0, 1.15, .95, bevel=.05)
    for s in (-1, 1):
        for y in (-2.7, 1.9, 2.95): wheel(s * 1.05, y, .48, .34)
        for y in range(-1, 4): box("metal", .05, .08, 2.0, s * 1.24, y, 1.0)
        box("accent", .03, 4.8, .06, s * 1.25, 1.15, 2.7, bevel=0); box("head", .36, .06, .12, s * .8, -3.57, .85); box("tail", .3, .05, .12, s * .9, 3.68, .8)
    finish("truck")
truck()

def bus():
    hull("paint", [(-4.9, 1.1, .4, 2.5, 9), (-4.75, 1.25, .32, 2.8, 10), (4.7, 1.25, .32, 2.8, 10), (4.85, 1.15, .4, 2.6, 9)], n=28)
    for s in (-1, 1):
        box("warm", .03, 8.2, .95, s * 1.245, .1, 1.35, bevel=0)
        for i in range(9): box("dark", .05, .1, 1.05, s * 1.255, -4 + i * 1.02, 1.3, bevel=0)
        for y in (-3.3, 2.9): wheel(s * 1.08, y, .46, .3)
        box("accent", .03, 9, .05, s * 1.26, 0, 2.55, bevel=0); box("head", .34, .05, .12, s * .8, -4.91, .7); box("tail", .16, .05, .5, s * .98, 4.86, .9)
    box("glass", 2.1, .06, 1.3, 0, -4.87, 1.15); box("screen", 1.7, .05, .24, 0, -4.9, 2.52, bevel=0); box("metal", 1.6, 2.2, .22, 0, 1.6, 2.78)
    finish("bus")
bus()

# ------------------------------------------------ velivoli
def spinner():
    hull("paint", [(-2.4, .25, .5, .72, 3), (-2.1, .7, .36, .86, 4), (-1.1, 1.0, .25, 1.02, 5), (.6, 1.05, .25, 1.12, 5), (1.8, .9, .34, 1.05, 5), (2.3, .7, .48, .9, 5)], n=22)
    hull("glass", [(-1.6, .4, .8, .95, 3), (-.8, .72, .85, 1.48, 3), (.3, .72, .9, 1.55, 3), (1.3, .5, .9, 1.1, 3)], n=16)
    for s in (-1, 1):
        for y in (-1.35, 1.35):
            cyl("dark", .55, .3, s * 1.32, y, .38, n=18, bevel=.03); cyl("accent", .44, .04, s * 1.32, y, .35, n=18); cyl("metal", .2, .34, s * 1.32, y, .37, n=10); box("paint", .5, .5, .14, s * .98, y, .47)
        box("tail", .5, .04, .08, s * .4, 2.31, .66, bevel=0); box("head", .3, .06, .07, s * .42, -2.2, .58); box("paint", .06, .7, .5, s * .72, 1.9, .95, rot=(.25 * s, "Y"))
    finish("spinner")
spinner()
def gunship():
    hull("paint", [(-3.2, .3, .8, 1.2, 3), (-2.5, .8, .55, 1.7, 4), (-1, 1.05, .5, 2.1, 5), (1, 1.0, .55, 2.1, 5), (2.6, .5, 1.1, 1.8, 4), (4.6, .22, 1.45, 1.75, 4)], n=20)
    hull("glass", [(-2.9, .3, 1.05, 1.3, 3), (-2.1, .66, 1.1, 2.0, 3), (-1.1, .6, 1.5, 2.16, 3)], n=14)
    for s in (-1, 1):
        box("paint", 1.7, .9, .14, s * 1.6, 0, 1.5); cyl("dark", .95, .36, s * 2.7, 0, 1.4, n=22, bevel=.04); cyl("accent", .8, .04, s * 2.7, 0, 1.37, n=22); cyl("metal", .3, .42, s * 2.7, 0, 1.38, n=10)
        box("dark", .3, 1.1, .25, s * 1.3, -.4, 1.05); cyl("metal", .05, 1.2, s * 1.3, -1.4, 1.15, n=8, axis="Y"); box("paint", .08, .8, .9, s * .5, 4.3, 1.6, rot=(.4 * s, "Y"))
    ball("head", .22, 0, -2.6, .55); box("tail", .1, .1, .1, 0, 4.65, 1.6)
    finish("gunship")
gunship()
def drone():
    hull("paint", [(-.45, .1, .1, .22, 3), (-.25, .24, .05, .28, 4), (.25, .24, .05, .28, 4), (.42, .12, .1, .24, 3)], n=12); ball("tail", .075, 0, -.44, .14)
    for sx in (-1, 1):
        for sy in (-1, 1): box("dark", .5, .06, .04, sx * .32, sy * .3, .16, rot=(sx * sy * -.7, "Z")); cyl("dark", .23, .06, sx * .5, sy * .45, .15, n=14); cyl("accent", .19, .012, sx * .5, sy * .45, .145, n=14)
    finish("drone")
drone()
def tram():
    hull("paint", [(-6, .8, .4, 1.8, 5), (-5.4, 1.15, .2, 2.4, 6), (5.4, 1.15, .2, 2.4, 6), (6, .8, .4, 1.8, 5)], n=24)
    for s in (-1, 1): box("warm", .03, 9.6, .8, s * 1.14, 0, 1.15, bevel=0); [box("dark", .05, .12, .9, s * 1.15, -4.8 + i * 1.2, 1.1, bevel=0) for i in range(9)]; box("accent", .03, 10.4, .06, s * 1.15, 0, .55, bevel=0)
    for y in (-5.7, 5.7): box("glass", 1.5, .5, .8, 0, y, 1.1, bevel=.1); box("head", 1.0, .1, .1, 0, y * 1.045, .75)
    finish("tram")
tram()

# ------------------------------------------------ arredo urbano
def F(name, fn): fn(); finish(name)
def lamp():
    cyl("dark", .2, .35, n=8, r2=.14); cyl("metal", .07, 4.9, z=.3, r2=.05, n=8); box("metal", .09, 1.5, .09, 0, -.7, 5.12); box("dark", .26, .95, .1, 0, -1.05, 5.0); box("warm", .2, .85, .03, 0, -1.05, 4.98, bevel=0); box("accent", .03, .03, 1.5, .075, 0, 1.2, bevel=0)
F("lamp", lamp)
def lamp2():
    cyl("dark", .22, .3, n=6); cyl("metal", .08, 3.6, z=.2, n=6); cyl("warm", .16, .7, z=3.7, n=8); cyl("dark", .28, .08, z=4.4, n=8)
F("lamp2", lamp2)
def tlight():
    cyl("dark", .14, .3, n=8); cyl("metal", .07, 3.4, n=8); box("dark", .34, .3, .95, 0, -.12, 2.7); 
    for i, m in enumerate(("accent", "warm", "tail")): cyl(m, .1, .06, 0, -.29, 2.86 + i * .29, n=10, axis="Y")
    box("dark", .3, .2, .4, 0, .15, 1.9); box("screen", .22, .02, .28, 0, .26, 1.95, bevel=0)
F("tlight", tlight)
def bench():
    for s in (-1, 1): box("dark", .08, .5, .42, s * .75, 0, 0)
    for i in range(4): box("wood", 1.9, .1, .05, 0, -.2 + i * .13, .42)
    for i in range(2): box("wood", 1.9, .05, .12, 0, .27, .6 + i * .17)
    box("accent", 1.7, .02, .02, 0, -.27, .4, bevel=0)
F("bench", bench)
def vending():
    box("paint", 1.0, .8, 1.95, bevel=.04); box("screen", .62, .03, 1.2, -.12, -.41, .55, bevel=0); box("dark", .2, .04, .9, .35, -.41, .8); box("dark", .6, .05, .22, -.1, -.41, .2); box("accent", .96, .03, .12, 0, -.41, 1.78, bevel=0)
    for r in range(4):
        for c in range(4): box(("tail", "warm", "white", "blue")[(r + c) % 4], .08, .03, .17, -.34 + c * .15, -.43, .62 + r * .28, bevel=0)
F("vending", vending)
def trash(): box("dark", .55, .55, .95, bevel=.05); box("metal", .6, .6, .08, z=.95); box("accent", .4, .02, .04, 0, -.285, .75, bevel=0)
F("trash", trash)
def dumpster():
    box("paint", 1.9, 1.1, 1.05, z=.12, taper=(1.08, 1.1)); box("dark", 2.1, 1.25, .08, z=1.18, rot=(.06, "X")); [cyl("tire", .1, .08, sx * .8, sy * .45, .1, axis="X") for sx in (-1, 1) for sy in (-1, 1)]
    ball("dark", .32, 1.35, .1, .25, (1, 1, .8), 8); ball("dark", .26, 1.5, -.4, .2, (1, 1.1, .8), 8)
F("dumpster", dumpster)
def hydrant(): cyl("tail", .01, .01); cyl("rust", .16, .6, n=10); ball("rust", .17, 0, 0, .62); cyl("metal", .08, .5, 0, 0, .42, axis="X"); cyl("rust", .22, .07, n=10)
F("hydrant", hydrant)
def bollard(): cyl("dark", .11, .85, n=10); cyl("accent", .115, .06, z=.7, n=10); ball("dark", .11, 0, 0, .85)
F("bollard", bollard)
def planter():
    box("concrete", 1.7, 1.0, .5, bevel=.05); box("dark", 1.5, .8, .05, z=.47)
    for i in range(7): a = i * 2.4; ball("leaf", .3 + .06 * (i % 3), math.cos(a) * .5, math.sin(a) * .2, .72 + .12 * (i % 2), (1, .9, .85), 7)
    box("accent", 1.5, .02, .03, 0, -.51, .1, bevel=0)
F("planter", planter)
def stall():
    box("dark", 2.9, 1.7, .12); box("paint", 2.8, .55, .95, 0, -.6, .1); box("metal", 2.9, .7, .06, 0, -.6, 1.05); box("wood", 2.8, .1, 1.9, 0, .75, .1)
    for sx in (-1, 1):
        for y in (-.85, .75): cyl("metal", .04, 2.3, sx * 1.35, y, .1, n=6)
    box("paint", 3.2, 2.3, .07, 0, -.25, 2.4, rot=(.12, "X")); box("warm", 2.7, .06, .06, 0, -.8, 2.2, bevel=0); box("accent", 2.6, .05, .36, 0, -1.42, 2.36, bevel=0)
    for i in range(5): cyl(("tail", "warm")[i % 2], .11, .2, -1.1 + i * .55, -1.15, 1.95, n=8)
    cyl("metal", .2, .3, -.7, -.55, 1.1); cyl("metal", .16, .22, .1, -.6, 1.1); [cyl("tail", .17, .45, -1 + i * .7, -1.35, .15, n=10) for i in range(4)]
F("stall", stall)
def shelter():
    box("concrete", 3.6, 1.5, .1); [box("dark", .1, .1, 2.4, s * 1.65, .55, .1) for s in (-1, 1)]; box("dark", 3.7, 1.7, .12, z=2.5); box("glass", 3.2, .04, 1.9, 0, .62, .4); box("warm", 3.3, .08, .03, 0, -.2, 2.48, bevel=0); box("wood", 2.2, .4, .07, -.3, .35, .5); box("screen", .75, .06, 1.5, 1.45, .0, .55, bevel=0, rot=(math.pi / 2, "Z")); box("accent", 3.5, .03, .06, 0, -.86, 2.53, bevel=0)
F("shelter", shelter)
def kiosk():
    cyl("dark", 1.0, .15, n=8, smooth=False); cyl("paint", .85, 1.0, z=.15, n=8, smooth=False); cyl("glass", .82, 1.0, z=1.15, n=8, smooth=False); cyl("dark", 1.15, .2, z=2.15, r2=.9, n=8, smooth=False); cyl("accent", 1.17, .07, z=2.17, n=8, smooth=False); cyl("screen", .5, .9, z=2.45, n=16); cyl("dark", .54, .06, z=3.35, n=16)
F("kiosk", kiosk)
def terminal():
    box("dark", 1.1, .9, .15, bevel=.04); box("metal", .8, .5, 1.1, 0, .1, .15, taper=(.85, .7)); box("dark", 1.2, .16, .85, 0, .1, 1.3, rot=(-.25, "X")); box("screen", 1.06, .03, .7, 0, .0, 1.37, bevel=0, rot=(-.25, "X")); box("accent", .7, .3, .03, 0, -.25, 1.12, bevel=0); box("tail", .1, .03, .1, .3, -.2, .6, bevel=0); [box("dark", .06, .06, .9, s * .5, .35, .15) for s in (-1, 1)]
F("terminal", terminal)
def reactor():
    cyl("dark", 1.5, .25, n=12, smooth=False); cyl("metal", 1.1, .4, z=.25, n=12, smooth=False); cyl("accent", .7, 2.0, z=.6, n=16); [cyl("metal", .95, .14, z=.7 + i * .55, n=16) for i in range(4)]; cyl("dark", 1.1, .5, z=2.6, r2=.6, n=12, smooth=False)
    for i in range(4): a = i * math.pi / 2; box("dark", .22, .22, 2.7, math.cos(a) * 1.15, math.sin(a) * 1.15, .2); box("tail", .1, .1, .1, math.cos(a) * 1.15, math.sin(a) * 1.15, 2.95)
F("reactor", reactor)
def crate(): box("paint", 1.1, 1.1, .95, bevel=.04); [box("dark", 1.14, .1, .97, 0, s * .42, 0) for s in (-1, 1)]; box("accent", .3, .02, .08, 0, -.56, .5, bevel=0)
F("crate", crate)
def container():
    box("paint", 2.4, 6, 2.5, bevel=.04); [box("paint", 2.48, .12, 2.3, 0, -2.75 + i * .5, .1) for i in range(12)]; box("dark", 2.46, .1, 2.54, 0, -3, 0); box("dark", 2.46, .1, 2.54, 0, 3, 0)
F("container", container)
def barrier(): box("concrete", 2.0, .6, .3, bevel=.03); box("concrete", 2.0, .34, .55, z=.3, taper=(1, .55)); box("yellow", 1.9, .36, .07, z=.62); box("tail", .1, .1, .1, .8, 0, .84)
F("barrier", barrier)
def hvac(): box("metal", 1.7, 1.2, 1.0, z=.12, bevel=.05); [cyl("dark", .4, .1, s * .42, 0, 1.1, n=14) for s in (-1, 1)]; [box("dark", .1, 1.2, .12, s * .7, 0, 0) for s in (-1, 1)]; [box("dark", 1.5, .02, .05, 0, -.61, .3 + i * .15, bevel=0) for i in range(5)]
F("hvac", hvac)
def tank(): [cyl("dark", .05, 1.3, math.cos(a) * .75, math.sin(a) * .75, 0, n=5) for a in (0.78, 2.35, 3.92, 5.5)]; cyl("wood", .95, 1.7, z=1.2, n=14); [cyl("metal", .975, .06, z=1.4 + i * .6, n=14) for i in range(3)]; cyl("rust", 1.05, .55, z=2.9, r2=.05, n=14)
F("tank", tank)
def dish(): cyl("dark", .12, 1.0, n=8); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=.15, radius2=.95, depth=.4); bm.transform(Matrix.Translation((0, -.15, 1.25)) @ Matrix.Rotation(.9, 4, "X")); add(bm, "white", smooth=True); cyl("metal", .03, .8, 0, -.45, 1.55, n=5); box("dark", .5, .5, .3)
F("dish", dish)
def antenna(): box("dark", .5, .5, .3); cyl("metal", .06, 5.5, z=.2, r2=.025, n=6); [box("metal", .9 - i * .2, .04, .04, 0, 0, 2.2 + i * .8) for i in range(4)]; ball("tail", .1, 0, 0, 5.75)
F("antenna", antenna)
def pipes(): [cyl("rust", .14, 3.0, 0, s * .2, .3, n=8, axis="X") for s in (-1, 1)]; [box("dark", .1, .8, .3, x, 0, 0) for x in (-1, 0, 1)]; cyl("metal", .2, .9, 1.4, 0, .2, n=8); cyl("dark", .28, .12, 1.4, 0, 1.1, n=8)
F("pipes", pipes)
def skylight(): box("dark", 1.8, 1.8, .3); box("warm", 1.6, 1.6, .5, z=.3, taper=(.3, .9), bevel=0); [box("dark", .06, 1.7, .55, x, 0, .3) for x in (-.4, 0, .4)]
F("skylight", skylight)
def tree():
    import random; random.seed(4); cyl("wood", .16, 2.0, r2=.1, n=7); [cyl("wood", .06, 1.0, math.cos(a) * .3, math.sin(a) * .3, 1.7, r2=.03, n=5) for a in (0, 2, 4)]
    for i in range(11):
        a = i * 2.4; r = .2 + .75 * (i / 11) ** .5; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.62 + .22 * random.random())
        for v in bm.verts: v.co *= 1 + (random.random() - .5) * .28
        bm.transform(Matrix.Translation((math.cos(a) * r, math.sin(a) * r, 2.5 + random.random() * 1.3)) @ Matrix.Diagonal((1, 1, .8, 1))); add(bm, "leaf", smooth=False)
F("tree", tree)
def palm():
    [cyl("wood", .17 - i * .01, .75, math.sin(i * .16) * .35, 0, i * .7, r2=.14 - i * .01, n=7) for i in range(7)]
    for i in range(9):
        a = i / 9 * math.tau; bm = bmesh.new(); prev = None
        for k in range(6):
            t = k / 5; r = .1 + t * 2.0; z = 5.0 + math.sin(t * 2.4) * .55 - t * t * 1.1; w = .26 * math.sin(math.pi * (.12 + t * .86)); c, s = math.cos(a), math.sin(a); q = [bm.verts.new((.33 + c * r - s * w * j, s * r + c * w * j, z - abs(j) * .1)) for j in (-1, 0, 1)]
            if prev: bm.faces.new((prev[0], prev[1], q[1], q[0])); bm.faces.new((prev[1], prev[2], q[2], q[1]))
            prev = q
        add(bm, "leaf")
F("palm", palm)
def fence(): [cyl("metal", .05, 2.3, s * 1.45, 0, 0, n=6) for s in (-1, 0, 1)]; [box("metal", 2.9, .03, .04, 0, 0, z, bevel=0) for z in (.25, 1.2, 2.15)]; [box("metal", .02, .02, 2.0, -1.4 + i * .2, 0, .2, bevel=0) for i in range(15)]; box("tail", 2.9, .02, .03, 0, 0, 2.3, bevel=0)
F("fence", fence)
def gate(): [box("dark", .35, .35, 2.9, s * 1.3, 0, 0) for s in (-1, 1)]; box("dark", 2.9, .4, .25, 0, 0, 2.9); [box("metal", 2.3, .08, .3, 0, 0, .1 + i * .55) for i in range(5)]; box("tail", 2.3, .1, .05, 0, 0, 1.45, bevel=0)
F("gate", gate)
def bombm(): box("dark", .45, .3, .16, bevel=.03); [cyl("tail", .05, .36, 0, -.08 + i * .08, .2, n=8, axis="X") for i in range(3)]; box("accent", .16, .1, .05, .1, 0, .24, bevel=0)
F("bomb", bombm)
def case(): box("metal", .55, .2, .4, bevel=.03); box("dark", .2, .05, .08, z=.4); box("accent", .57, .21, .03, z=.2, bevel=0)
F("case", case)
def cone(): box("dark", .4, .4, .04); cyl("rust", .15, .6, z=.04, r2=.03, n=10); cyl("white", .115, .12, z=.25, r2=.09, n=10)
F("cone", cone)
def robot(): box("white", .8, .9, .5, z=.15, bevel=.08); box("dark", .84, .94, .12, z=.1); box("screen", .5, .03, .16, 0, -.455, .38, bevel=0); [cyl("tire", .13, .08, sx * .42, sy * .3, .13, axis="X") for sx in (-1, 1) for sy in (-1, 1)]; cyl("metal", .015, .7, .3, .35, .6, n=4); ball("accent", .04, .3, .35, 1.3)
F("robot", robot)
def mech_body():
    hull("paint", [(-.62, .34, 1.62, 2.1), (-.5, .5, 1.5, 2.34), (.0, .62, 1.42, 2.46), (.5, .56, 1.5, 2.36), (.66, .36, 1.7, 2.2)], e=5)
    box("dark", .9, .7, .22, z=1.3); cyl("metal", .26, .2, z=1.18); box("tail", .5, .05, .07, y=-.63, z=1.92, bevel=0); box("accent", .1, .05, .1, x=.2, y=-.62, z=2.1, bevel=0)
    for q in (-1, 1):
        box("paint", .3, .62, .46, x=q * .82, z=1.78, bevel=.06); box("dark", .16, .3, .2, x=q * .66, z=1.86); cyl("metal", .1, 1.0, x=q * .84, y=-.62, z=1.86, axis="Y"); cyl("dark", .13, .3, x=q * .84, y=-.3, z=1.86, axis="Y")
        for k in range(5): a = k / 5 * math.tau; cyl("dark", .03, 1.08, x=q * .84 + math.cos(a) * .07, y=-.62, z=1.86 + math.sin(a) * .07, axis="Y", n=6)
    box("dark", .6, .3, .3, y=.62, z=1.8); box("warm", .34, .04, .08, y=.79, z=1.9, bevel=0); cyl("metal", .02, .7, x=.36, y=.4, z=2.3); box("accent", .7, .5, .02, z=2.45, bevel=0)
def mech_leg():
    # origine all'anca: scende lungo -Z
    cyl("metal", .17, .3, z=-.02, axis="X"); box("paint", .24, .34, .62, y=.1, z=-.58, rot=(.42, "X"), bevel=.05); cyl("dark", .13, .28, y=.24, z=-.56, axis="X")
    box("dark", .18, .24, .62, y=.08, z=-1.08, rot=(-.5, "X"), bevel=.04); cyl("metal", .045, .5, x=.1, y=.18, z=-1.0); box("paint", .36, .66, .14, y=-.08, z=-1.24, bevel=.05); box("dark", .3, .18, .1, y=-.4, z=-1.24)
F("mech_body", mech_body); F("mech_leg", mech_leg)

