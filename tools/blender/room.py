"""The room of chapter 7: a real blood bag, simulated as cloth under pressure, in daylight from a window.

    blender --background --factory-startup --python tools/blender/room.py -- <room|full|empty> <file.png> [width] [height] [samples]

`room` is the wall and the table with the shadow of the bag. `full` and `empty` are the bag alone, on nothing, so the page can
move it by itself and let the blood rise. One unit is 10 centimetres.
"""
import math
import sys

import bpy
import bmesh
from mathutils import Vector, noise

ARGS = sys.argv[sys.argv.index("--") + 1:]
WHAT, OUT = ARGS[0], ARGS[1]
W, H, SAMPLES = (int(ARGS[i]) if len(ARGS) > i else d for i, d in ((2, 2400), (3, 1500), (4, 256)))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
P = bpy.context.preferences.addons["cycles"].preferences
P.compute_device_type = "OPTIX"
P.get_devices()
for d in P.devices:
    d.use = d.type == "OPTIX"
C = S.cycles
C.device, C.samples, C.use_denoising, C.denoiser = "GPU", SAMPLES, True, "OPENIMAGEDENOISE"
C.max_bounces, C.transmission_bounces, C.transparent_max_bounces, C.sample_clamp_indirect = 16, 14, 24, 8
S.render.resolution_x, S.render.resolution_y = W, H
S.view_settings.view_transform, S.view_settings.look = "AgX", "AgX - Punchy"
S.world = bpy.data.worlds.new("sky")
S.world.use_nodes = True
S.view_settings.exposure = 1.25 if WHAT == "room" else 0.42
S.world.node_tree.nodes["Background"].inputs[0].default_value = (1.0, 0.89, 0.76, 1)
S.world.node_tree.nodes["Background"].inputs[1].default_value = 0.55


def shader(name, **k):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    for a, v in k.items():
        b.inputs[a.replace("_", " ")].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and a != "Subsurface_Radius" else v
    return m


def bumps(m, scale, strength, distance=0.05, detail=4.0):
    t, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]
    x, u = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeBump")
    x.inputs["Scale"].default_value, x.inputs["Detail"].default_value = scale, detail
    u.inputs["Strength"].default_value, u.inputs["Distance"].default_value = strength, distance
    t.links.new(x.outputs[0], u.inputs["Height"])
    t.links.new(u.outputs[0], b.inputs["Normal"])
    return m


def film():
    """Thin clear plastic: mostly lets light straight through, with soft reflections. No bending, because it is only a skin."""
    m = bpy.data.materials.new("film")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, mix, clear, gloss, fresnel = (t.nodes.new(f"ShaderNode{n}") for n in ("OutputMaterial", "MixShader", "BsdfTransparent", "BsdfGlossy", "Fresnel"))
    haze, veil = t.nodes.new("ShaderNodeBsdfTranslucent"), t.nodes.new("ShaderNodeMixShader")
    clear.inputs[0].default_value, gloss.inputs["Roughness"].default_value, fresnel.inputs["IOR"].default_value = (0.97, 0.965, 0.955, 1), 0.10, 1.52
    haze.inputs[0].default_value, veil.inputs[0].default_value = (0.95, 0.93, 0.90, 1), 0.10
    x, u = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeBump")
    x.inputs["Scale"].default_value, x.inputs["Detail"].default_value, u.inputs["Strength"].default_value, u.inputs["Distance"].default_value = 7.0, 3.0, 0.18, 0.04
    t.links.new(x.outputs[0], u.inputs["Height"])
    for n in (gloss, fresnel):
        t.links.new(u.outputs[0], n.inputs["Normal"])
    t.links.new(clear.outputs[0], veil.inputs[1])
    t.links.new(haze.outputs[0], veil.inputs[2])
    t.links.new(fresnel.outputs[0], mix.inputs[0])
    t.links.new(veil.outputs[0], mix.inputs[1])
    t.links.new(gloss.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    return m


def mesh(name, pts, faces, mat, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(pts, [], faces)
    d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [smooth] * len(d.polygons))
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    return o


def tube(name, points, r, mat, around=24):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u, c.use_fill_caps = "3D", r, 8, 24, True
    s = c.splines.new("NURBS")
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_endpoint_u, s.order_u = True, 4
    c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    return o


# ── the bag: two sheets welded along their edge, filled, and let go ──
WIDE, TALL, NX, NZ = 1.28, 1.72, 84, 112


def corner(x, z, r=0.30):
    """Pulls the corner points of a grid onto round corners."""
    dx, dz = abs(x) - (WIDE - r), abs(z) - (TALL - r)
    if dx > 0 and dz > 0:
        dx, dz = dx * math.sqrt(1 - dz * dz / (2 * r * r)), dz * math.sqrt(1 - dx * dx / (2 * r * r))
        return math.copysign(WIDE - r + dx, x), math.copysign(TALL - r + dz, z)
    return x, z


def bag():
    pts, faces, key = [], [], {}
    for side in (0, 1):
        for j in range(NZ + 1):
            for i in range(NX + 1):
                rim = i in (0, NX) or j in (0, NZ)
                if side and rim:
                    key[side, i, j] = key[0, i, j]
                    continue
                x, z = corner(-WIDE + 2 * WIDE * i / NX, -TALL + 2 * TALL * j / NZ)
                key[side, i, j] = len(pts)
                pts.append((x, (0 if rim else (0.02 if side else -0.02)), z))
        for j in range(NZ):
            for i in range(NX):
                q = [key[side, i, j], key[side, i + 1, j], key[side, i + 1, j + 1], key[side, i, j + 1]]
                faces.append(q if side == 0 else q[::-1])
    o = mesh("bag", pts, faces, film())
    top = o.vertex_groups.new(name="pin")
    top.add([key[0, i, NZ] for i in range(NX + 1) if abs(-WIDE + 2 * WIDE * i / NX) < WIDE * 0.62], 1.0, "REPLACE")
    m = o.modifiers.new("cloth", "CLOTH")
    s = m.settings
    s.quality, s.mass, s.tension_stiffness, s.compression_stiffness, s.shear_stiffness, s.bending_stiffness = 9, 0.25, 32, 32, 12, 1.4
    s.tension_damping, s.bending_damping, s.air_damping = 12, 1.2, 3
    s.vertex_group_mass, s.use_pressure, s.uniform_pressure_force, s.fluid_density, s.pressure_factor = "pin", True, 1.6, 2.2, 1.0
    m.collision_settings.use_collision = False
    S.frame_end = 70
    m.point_cache.frame_end = 70
    for f in range(1, 71):
        S.frame_set(f)
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = done
    b = bmesh.new()
    b.from_mesh(done)
    for _ in range(14):  # the weld holds the corners flat, which this cloth does not know
        bmesh.ops.smooth_vert(b, verts=[v for v in b.verts if abs(v.co.x) > 0.78 and (v.co.z > 1.15 or v.co.z < -1.15)], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    b.to_mesh(done)
    b.free()
    done.polygons.foreach_set("use_smooth", [True] * len(done.polygons))
    zs = [v.co.z for v in done.vertices]
    print("BAG", round(min(zs), 2), round(max(zs), 2), "deep", round(max(v.co.y for v in done.vertices) - min(v.co.y for v in done.vertices), 2), "wide", round(max(v.co.x for v in done.vertices), 2))
    return o


def blood(skin, level):
    d = skin.data.copy()
    b = bmesh.new()
    b.from_mesh(d)
    b.normal_update()
    for v in b.verts:
        v.co -= v.normal * 0.022
    cut = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, level), plane_no=(0, 0, 1), clear_outer=True)
    edge = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    bmesh.ops.holes_fill(b, edges=edge, sides=0)
    b.to_mesh(d)
    m = shader("blood", Base_Color=(0.15, 0.0012, 0.0030), Roughness=0.16, Subsurface_Weight=1.0, Subsurface_Radius=(1.0, 0.08, 0.05), Subsurface_Scale=0.30, Coat_Weight=0.35, Coat_Roughness=0.08)
    d.materials.clear()
    d.materials.append(m)
    o = bpy.data.objects.new("blood", d)
    bpy.context.collection.objects.link(o)
    return o


def label():
    """A paper label, bent over the front of the bag where the simulation left it."""
    paper = shader("paper", Base_Color=(0.90, 0.88, 0.85), Roughness=0.6)
    n, pts = 30, []
    dep = bpy.context.evaluated_depsgraph_get()
    skin = bpy.data.objects["bag"]
    for j in range(n + 1):
        for i in range(n + 1):
            x, z = -0.74 + 1.48 * i / n, -0.50 + 1.0 * j / n
            hit, at, normal, _ = skin.ray_cast((x, -4, z), (0, 1, 0))
            pts.append((x, (at.y if hit else -0.6) - 0.012, z))
    # Paper is stiffer than the bag, so it spans the small creases
    for _ in range(26):
        q = [p[1] for p in pts]
        for j in range(n + 1):
            for i in range(n + 1):
                a = [q[jj * (n + 1) + ii] for ii, jj in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)) if 0 <= ii <= n and 0 <= jj <= n]
                k = j * (n + 1) + i
                pts[k] = (pts[k][0], min(sum(a) / len(a), q[k] + 0.004), pts[k][2])
    mesh("label", pts, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], paper)
    front = min(p[1] for p in pts)
    ink = shader("ink", Base_Color=(0.05, 0.04, 0.04), Roughness=0.5)
    font = bpy.data.fonts.load(__file__.replace("\\", "/").rsplit("/", 1)[0] + "/fonts/bricolage.ttf")
    for text, x, z, size in (("One unit of red cells", -0.62, 0.30, 0.105), ("An example", -0.62, 0.15, 0.105)):
        c = bpy.data.curves.new("words", "FONT")
        c.body, c.size, c.font = text, size, font
        c.materials.append(ink)
        o = bpy.data.objects.new("words", c)
        bpy.context.collection.objects.link(o)
        d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        for v in d.vertices:  # printed on the paper, wherever it bends
            hit, at, *_ = bpy.data.objects["label"].ray_cast((x + v.co.x, -4, z + v.co.y), (0, 1, 0))
            v.co = (x + v.co.x, (at.y if hit else front) - 0.003, z + v.co.y)
        o = bpy.data.objects.new("words", d)
        bpy.context.collection.objects.link(o)
    # Bars, as on every real bag. They say nothing here
    import random
    rnd, x, faces, v = random.Random(4), -0.62, [], []
    while x < 0.60:
        w = rnd.choice((0.010, 0.010, 0.02, 0.03))
        v += [(x, z) for z in (-0.36, -0.10)] + [(x + w, z) for z in (-0.10, -0.36)]
        x += w + rnd.choice((0.012, 0.02, 0.03))
    lab = bpy.data.objects["label"]
    q = []
    for x, z in v:
        hit, at, *_ = lab.ray_cast((x, -4, z), (0, 1, 0))
        q.append((x, (at.y if hit else front) - 0.003, z))
    mesh("bars", q, [(k, k + 1, k + 2, k + 3) for k in range(0, len(q), 4)], ink, False)


skin = bag()
zs = [v.co.z for v in skin.data.vertices]
low, high = min(zs), max(zs)
level = low + (high - low) * (0.80 if WHAT != "empty" else 0.10)
blood(skin, level)
label()
clear = film()
# The flat welded border, with a slot at the top for the hook
b = bmesh.new()
ring, grow = [], 0.13
pts = [v.co.copy() for v in skin.data.vertices]
border = [i for i, v in enumerate(skin.data.vertices) if abs(v.co.y) < 1.0]
bm = bmesh.new()
bm.from_mesh(skin.data)
edge = {}
n1 = NX + 1
loop = [(i, 0) for i in range(NX + 1)] + [(NX, j) for j in range(1, NZ + 1)] + [(i, NZ) for i in range(NX - 1, -1, -1)] + [(0, j) for j in range(NZ - 1, 0, -1)]
idx = [j * n1 + i for i, j in loop]
inner = [pts[k] for k in idx]
even = [p.copy() for p in inner]
for _ in range(10):
    even = [(even[k - 1] + even[k] * 2 + even[(k + 1) % len(even)]) / 4 for k in range(len(even))]
outer = []
for k in range(len(inner)):
    t = (even[(k + 1) % len(inner)] - even[k - 1]).normalized()
    out = Vector((t.z, 0, -t.x))
    outer.append(even[k] + out * (grow + (0.30 if inner[k].z > high - 0.10 and abs(inner[k].x) < 0.75 else 0)))
n = len(inner)
mesh("weld", inner + outer, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], clear)
rose = bpy.data.objects["blood"].data.materials[0]
top = high + 0.02
tube("line", [(0.32, 0, top - 0.25), (0.32, 0, top + 0.3), (0.35, 0.05, top + 1.2), (0.9, 0.3, top + 2.4), (2.4, 0.6, top + 4.2)], 0.075, clear)
tube("line blood", [(0.32, 0, top - 0.25), (0.32, 0, top + 0.3), (0.35, 0.05, top + 1.2), (0.9, 0.3, top + 2.4), (2.4, 0.6, top + 4.2)], 0.052, rose)
for x in (-0.36, 0.0, 0.36):
    tube("port", [(x, 0, low + 0.10), (x, 0, low - 0.12), (x, 0, low - 0.30), (x, 0, low - 0.44)], 0.085, clear)
    tube("cap", [(x, 0, low - 0.36), (x, 0, low - 0.42), (x, 0, low - 0.48), (x, 0, low - 0.52)], 0.098, shader("cap", Base_Color=(0.88, 0.86, 0.83), Roughness=0.4))
steel = shader("steel", Base_Color=(0.75, 0.75, 0.76), Roughness=0.22, Metallic=1.0)
tube("hook", [(-0.30, 0.0, top + 6), (-0.30, 0.0, top + 2.2), (-0.30, 0.02, top + 0.9), (-0.30, 0.02, top + 0.35), (-0.24, -0.10, top + 0.13), (-0.10, -0.12, top + 0.15), (-0.06, -0.06, top + 0.32)], 0.038, steel)
bpy.ops.mesh.primitive_torus_add(location=(-0.10, -0.02, top + 0.20), rotation=(math.pi / 2, 0, 0), major_radius=0.085, minor_radius=0.018, major_segments=48)
bpy.context.object.data.materials.append(shader("eyelet", Base_Color=(0.86, 0.84, 0.80), Roughness=0.4))
things = [o for o in bpy.data.objects]
hang = bpy.data.objects.new("hang", None)
bpy.context.collection.objects.link(hang)
for o in things:
    o.parent = hang
hang.location, hang.rotation_euler = (0, 0, 1.25), (0, 0, math.radians(-14))

# ── the room ──
plaster = bumps(shader("plaster", Base_Color=(0.87, 0.75, 0.62), Roughness=0.92), 3.2, 0.10, 0.10, 8.0)
wood = bumps(shader("table", Base_Color=(0.70, 0.60, 0.50), Roughness=0.42, Coat_Weight=0.12, Coat_Roughness=0.3), 1.4, 0.05, 0.05, 6.0)
wall = mesh("wall", [(-40, 4.6, -6), (40, 4.6, -6), (40, 4.6, 34), (-40, 4.6, 34)], [(0, 1, 2, 3)], plaster, False)
table = mesh("table", [(-40, -30, -2.35), (40, -30, -2.35), (40, 4.6, -2.35), (-40, 4.6, -2.35)], [(0, 1, 2, 3)], wood, False)
# A window out of the picture on the left: the sun comes through its panes and lies on the wall and on the table
sun = bpy.data.lights.new("sun", "SUN")
sun.energy, sun.angle, sun.color = 9.0, math.radians(1.3), (1.0, 0.83, 0.62)
o = bpy.data.objects.new("sun", sun)
TO = Vector((0.86, 0.62, -0.46)).normalized()
o.rotation_euler = TO.to_track_quat("-Z", "Y").to_euler()
bpy.context.collection.objects.link(o)
X, A, B = -11.0, Vector((0, 1, 0)), Vector((0, 0, 1))
dark = shader("window wall", Base_Color=(0.75, 0.68, 0.60), Roughness=0.9)


def pane(y0, y1, z0, z1):
    q = mesh("frame", [(X, y0, z0), (X, y1, z0), (X, y1, z1), (X, y0, z1)], [(0, 1, 2, 3)], dark, False)
    q.visible_camera = False


Y0, Y1, Z0, Z1 = -9.6, -4.6, 2.2, 9.4
pane(-40, Y0, -6, 34), pane(Y1, 6, -6, 34), pane(Y0, Y1, -6, Z0), pane(Y0, Y1, Z1, 34)
for k in (1, 2):
    y = Y0 + (Y1 - Y0) * k / 3
    pane(y - 0.12, y + 0.12, Z0, Z1)
for k in (1, 2):
    z = Z0 + (Z1 - Z0) * k / 3
    pane(Y0, Y1, z - 0.12, z + 0.12)


def soft(at, to, size, power, color):
    l = bpy.data.lights.new("soft", "AREA")
    l.shape, l.size, l.energy, l.color = "DISK", size, power, color
    o = bpy.data.objects.new("soft", l)
    o.location, o.rotation_euler = at, (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    bpy.context.collection.objects.link(o)
    return o


soft((-9, -6, 6), (0, 0, 0.5), 5, 520, (1.0, 0.93, 0.84))
soft((8, -9, 5), (0, 0, 0.5), 7, 260, (0.90, 0.94, 1.0))
back = soft((1.4, 4.2, 1.6), (0, 0, 1.0), 2.4, 130, (1.0, 0.86, 0.74))  # light off the wall behind the bag, so the blood glows a little
cam = bpy.data.cameras.new("camera")
c = bpy.data.objects.new("camera", cam)
bpy.context.collection.objects.link(c)
S.camera = c
if WHAT == "room":
    # The bag stands where the page will put it: its shadow is in the picture, and the bag itself is not
    for x in things:
        x.visible_camera = False
    hang.location.x = 3.0
    back.location.x += 3.0
    cam.lens, cam.shift_x = 42, 0.0
    c.location, c.rotation_euler = (-0.4, -17.5, 1.3), (math.radians(90.0), 0, 0)
    cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, 16.0, 0.09
    S.render.image_settings.color_mode = "RGB"
else:
    for x in (wall, table):
        x.visible_camera = False
    S.render.film_transparent = True
    C.film_transparent_glass = False
    cam.type = "PERSP"
    cam.lens = 42 * 3.1
    c.location, c.rotation_euler = (-3.4 * 0 , -17.5, 1.3), (math.radians(90.0), 0, 0)
    S.render.image_settings.color_mode = "RGBA"
S.render.image_settings.file_format = "PNG"
S.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("MADE", OUT)
