"""The target frames of the film, lit and rendered in Cycles. See docs/film.md.

    blender --background --factory-startup --python tools/blender/film.py -- <chapter> <file.png> [width] [height] [samples]

One unit is 10 micrometres in the vessels. In the room of chapter 7 one unit is 10 centimetres.
"""
import math
import random
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector, noise

ARGS = sys.argv[sys.argv.index("--") + 1:]
CHAPTER, OUT = ARGS[0], ARGS[1]
W, H, SAMPLES = (int(ARGS[i]) if len(ARGS) > i else d for i, d in ((2, 1920), (3, 1080), (4, 256)))
R = 0.391  # radius of a red cell
rnd = random.Random(7)


# ── the scene and the renderer ──
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    c = s.cycles
    c.device, c.samples, c.use_denoising, c.denoiser = "GPU", SAMPLES, True, "OPTIX"
    c.max_bounces, c.transmission_bounces, c.transparent_max_bounces, c.volume_bounces = 14, 14, 24, 0
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 6, False, False
    s.render.resolution_x, s.render.resolution_y = W, H
    # The filmic curves turn strong reds brown or pink. This one keeps them red and still rolls off the highlights.
    s.view_settings.view_transform = "Khronos PBR Neutral"
    s.world = bpy.data.worlds.new("world")
    s.world.use_nodes = True
    return s


def world(color, strength):
    n = bpy.context.scene.world.node_tree.nodes["Background"]
    n.inputs[0].default_value, n.inputs[1].default_value = (*color, 1), strength


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    build(t, t.nodes.new("ShaderNodeOutputMaterial"))
    return m


def node(t, kind, **inputs):
    n = t.nodes.new(kind)
    for k, v in inputs.items():
        k = k.replace("_", " ")
        n.inputs[k].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and n.inputs[k].type == "RGBA" else v
    return n


def add(name, points, faces, mat, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(points, [], faces)
    d.validate()
    if mat:
        d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [smooth] * len(d.polygons))
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    return o


def area(at, to, size, power, color, shape="DISK", spread=180):
    l = bpy.data.lights.new("area", "AREA")
    l.spread = math.radians(spread)
    l.shape, l.size, l.energy, l.color = shape, size, power, color
    o = bpy.data.objects.new("area", l)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = o.visible_transmission = False  # its light is seen, never the lamp
    bpy.context.collection.objects.link(o)
    return o


def only(lamps, names, title):
    """These lamps reach only the objects whose names start with one of `names`."""
    c = bpy.data.collections.new(title)
    for o in bpy.data.objects:
        if o.name.startswith(names):
            c.objects.link(o)
    for l in lamps:
        l.light_linking.receiver_collection = c


def camera(at, to, lens, focus, blur, roll=0.0):
    """`blur` is the radius of the lens opening in units, because an f-number means nothing at this scale."""
    c = bpy.data.cameras.new("camera")
    c.lens, c.clip_start, c.clip_end = lens, 0.01, 500
    c.dof.use_dof, c.dof.focus_distance = True, focus
    c.dof.aperture_fstop = lens / 1000 / (2 * blur)
    o = bpy.data.objects.new("camera", c)
    o.location = at
    o.rotation_euler = ((Vector(to) - Vector(at)).to_track_quat("-Z", "Y") @ Matrix.Rotation(roll, 4, "Z").to_quaternion()).to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


# ── blood ──
def half(r):
    """Half the thickness at a distance from the middle, after Evans and Fung (1972)."""
    q = min(1, r / 3.91) ** 2
    return 0.05 * math.sqrt(max(0, 1 - q)) * (0.81 + 7.83 * q - 4.39 * q * q)


def cell_mesh(mat, bend=0.0, fold=0.0, stretch=0.0, seed=0, around=56, steps=16):
    radii = [3.91 * math.sin(math.pi / 2 * (i / steps)) for i in range(1, steps + 1)]
    outline = [(r, half(r)) for r in radii] + [(r, -half(r)) for r in reversed(radii[:-1])]
    pts = [(0, 0, half(0)), (0, 0, -half(0))] + [(r / 10 * math.cos(2 * math.pi * a / around), r / 10 * math.sin(2 * math.pi * a / around), z) for r, z in outline for a in range(around)]
    out = []
    for x, y, z in pts:
        # Soft: it bows along one axis, folds a little along the other, and is never quite round
        n = noise.noise(Vector((x * 2.2 + seed * 9, y * 2.2, z * 2 + seed)))
        z += bend * (x / R) ** 2 * R + fold * (y / R) * (x / R) * R + n * 0.028
        s = 1 + 0.05 * noise.noise(Vector((math.atan2(y, x) * 1.3 + seed, seed * 3.1, 0)))
        out.append((x * s * (1 + stretch), y * s * (1 - stretch * 0.6), z))
    at = lambda k, a: 2 + k * around + a % around
    f = [(0, at(0, a), at(0, a + 1)) for a in range(around)]
    f += [(at(k, a), at(k + 1, a), at(k + 1, a + 1), at(k, a + 1)) for k in range(len(outline) - 1) for a in range(around)]
    f += [(1, at(len(outline) - 1, a + 1), at(len(outline) - 1, a)) for a in range(around)]
    d = bpy.data.meshes.new(f"cell{seed}")
    d.from_pydata(out, [], f)
    d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    return d


def red_cell(density=4.2):
    """Light goes through and is swallowed on the way, so the thin middle is orange and the thick rim deep red."""
    def build(t, out):
        body = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.93, 0.085, 0.04), Roughness=0.30, IOR=1.12, Transmission_Weight=0.72, Subsurface_Weight=1.0, Subsurface_Scale=0.30, Coat_Weight=0.35, Coat_Roughness=0.16, Coat_IOR=1.4)
        body.inputs["Subsurface Radius"].default_value = (1.0, 0.22, 0.09)
        bump, tex = node(t, "ShaderNodeBump", Strength=0.10, Distance=0.02), node(t, "ShaderNodeTexNoise", Scale=9.0, Detail=3.0)
        t.links.new(tex.outputs[0], bump.inputs["Height"])
        t.links.new(bump.outputs[0], body.inputs["Normal"])
        t.links.new(body.outputs[0], out.inputs["Surface"])
        soak = node(t, "ShaderNodeVolumeAbsorption", Color=(0.99, 0.34, 0.09), Density=density)
        t.links.new(soak.outputs[0], out.inputs["Volume"])
    return material("red cell", build)


def pale(name, color, rough, scale=0.05):
    def build(t, out):
        b = node(t, "ShaderNodeBsdfPrincipled", Base_Color=color, Roughness=rough, Subsurface_Weight=1.0, Subsurface_Scale=scale, Coat_Weight=0.2)
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.7, 0.5)
        t.links.new(b.outputs[0], out.inputs["Surface"])
    return material(name, build)


def lining(color=(0.26, 0.010, 0.010), light=0.0):
    """The moist inner wall: long flat cells lying along the flow, each with a faint swelling where its nucleus is."""
    def build(t, out):
        uv = node(t, "ShaderNodeTexCoord")
        size = node(t, "ShaderNodeMapping")
        size.inputs["Scale"].default_value = (10, 32, 1)  # each about 45 by 9 micrometres
        cells, seams = node(t, "ShaderNodeTexVoronoi", Scale=1.0, Randomness=0.8), node(t, "ShaderNodeTexVoronoi", Scale=1.0, Randomness=0.8)
        seams.feature, cells.feature = "DISTANCE_TO_EDGE", "SMOOTH_F1"
        wobble = node(t, "ShaderNodeTexNoise", Scale=2.6, Detail=4.0)
        t.links.new(uv.outputs["UV"], size.inputs[0])
        for v in (cells, seams):
            t.links.new(size.outputs[0], v.inputs["Vector"])
        ramp = node(t, "ShaderNodeMapRange")
        ramp.inputs["From Max"].default_value = 0.16
        t.links.new(seams.outputs[0], ramp.inputs[0])
        b1, b2, b3 = node(t, "ShaderNodeBump", Strength=0.35, Distance=0.05), node(t, "ShaderNodeBump", Strength=0.55, Distance=0.34), node(t, "ShaderNodeBump", Strength=0.22, Distance=0.5)
        t.links.new(ramp.outputs[0], b1.inputs["Height"])
        b2.invert = True
        t.links.new(cells.outputs[0], b2.inputs["Height"])
        t.links.new(wobble.outputs[0], b3.inputs["Height"])
        t.links.new(b1.outputs[0], b2.inputs["Normal"])
        t.links.new(b2.outputs[0], b3.inputs["Normal"])
        wall = node(t, "ShaderNodeBsdfPrincipled", Base_Color=color, Roughness=0.42, Subsurface_Weight=1.0, Subsurface_Scale=0.5, Coat_Weight=0.7, Coat_Roughness=0.2)
        wall.inputs["Subsurface Radius"].default_value = (1.0, 0.25, 0.14)
        t.links.new(b3.outputs[0], wall.inputs["Normal"])
        t.links.new(wall.outputs[0], out.inputs["Surface"])
    return material("lining", build)


class Path:
    """A smooth curve through points, with a frame that does not twist."""
    def __init__(self, points, n=400):
        p = [Vector(x) for x in points]
        p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
        raw = []
        for i in range(1, len(p) - 2):
            for k in range(40):
                t = k / 40
                raw.append(0.5 * ((2 * p[i]) + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
        raw.append(p[-2])
        lens = [0]
        for a, b in zip(raw, raw[1:]):
            lens.append(lens[-1] + (b - a).length)
        self.length, self.at, j = lens[-1], [], 0
        for i in range(n + 1):
            d = self.length * i / n
            while j < len(raw) - 2 and lens[j + 1] < d:
                j += 1
            self.at.append(raw[j].lerp(raw[j + 1], (d - lens[j]) / max(1e-9, lens[j + 1] - lens[j])))
        self.dir = [(self.at[min(n, i + 1)] - self.at[max(0, i - 1)]).normalized() for i in range(n + 1)]
        side = self.dir[0].orthogonal().normalized()
        self.side = []
        for d in self.dir:
            side = (side - d * side.dot(d)).normalized()
            self.side.append(side)
        self.n = n

    def frame(self, t):
        i = max(0, min(self.n, round(t * self.n)))
        return self.at[i], self.dir[i], self.side[i], self.dir[i].cross(self.side[i])


def tube(path, radius, mat, around=96, inward=False, name="tube", start=0.0, end=1.0, rough=0.0):
    pts, faces, uvs, n = [], [], [], path.n
    a0, a1 = int(start * n), int(end * n)
    for i in range(a0, a1 + 1):
        c, _, s, u = path.frame(i / n)
        for a in range(around):
            w = 2 * math.pi * a / around
            d = s * math.cos(w) + u * math.sin(w)
            r = radius(i / n) if callable(radius) else radius
            if rough:
                r *= 1 + rough * noise.noise((c + d * r) * 0.35)
            pts.append(c + d * r)
    rows = a1 - a0
    for i in range(rows):
        for a in range(around):
            q = [i * around + a, i * around + (a + 1) % around, (i + 1) * around + (a + 1) % around, (i + 1) * around + a]
            faces.append(q[::-1] if inward else q)
            u = [(i / rows * path.length / 45, a / around), (i / rows * path.length / 45, (a + 1) / around), ((i + 1) / rows * path.length / 45, (a + 1) / around), ((i + 1) / rows * path.length / 45, a / around)]
            uvs += u[::-1] if inward else u
    o = add(name, pts, faces, mat)
    layer = o.data.uv_layers.new()
    layer.data.foreach_set("uv", [x for uv in uvs for x in uv])
    return o


def fill(path, radius, count, meshes, start=0.0, end=1.0, core=0.93, gap=0.62, keep=None, calm=0.5, scale=1.0):
    """Places cells so that none touch: most in the middle, none at the wall. `keep` can refuse a place."""
    placed, grid, tries = [], {}, 0
    while len(placed) < count and tries < count * 60:
        tries += 1
        t = start + (end - start) * rnd.random()
        c, d, s, u = path.frame(t)
        r = (radius(t) if callable(radius) else radius) * core - R * 0.7 * scale
        q, w = max(0, r) * rnd.random() ** 0.62, 2 * math.pi * rnd.random()
        p = c + (s * math.cos(w) + u * math.sin(w)) * q
        if keep and not keep(p, t):
            continue
        k = tuple(int(math.floor(x)) for x in p)
        if any((p - o).length < gap * scale for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for o in grid.get((k[0] + dx, k[1] + dy, k[2] + dz), ())):
            continue
        grid.setdefault(k, []).append(p)
        placed.append(p)
        o = bpy.data.objects.new("cell", rnd.choice(meshes))
        # Slow flow lets them tumble, and near the wall the shear lines them up with it
        edge = q / max(0.01, r)
        axis = ((s * math.cos(w) + u * math.sin(w)) * edge + Vector([rnd.gauss(0, 1) for _ in range(3)]).normalized() * (1 - edge * 0.55) * (0.5 + calm)).normalized()
        o.matrix_world = Matrix.Translation(p) @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(rnd.random() * 6.28, 4, "Z") @ Matrix.Scale(scale * rnd.uniform(0.94, 1.05), 4)
        bpy.context.collection.objects.link(o)
    return placed


def cells(mat):
    kinds = [(0, 0, 0), (0.10, 0, 0.02), (-0.16, 0.05, 0.05), (0.24, 0.02, 0.10), (0.05, 0.16, 0.03), (0.34, -0.06, 0.16), (0.02, 0.03, 0)]
    return [cell_mesh(mat, *k, seed=i) for i, k in enumerate(kinds)]


def platelets(path, radius, count, mat, start=0, end=1, scale=1.0):
    d = bpy.data.meshes.new("platelet")
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=3, radius=0.125)
    for v in b.verts:
        v.co *= 1 + 0.16 * noise.noise(v.co * 14)
        v.co.z *= 0.42
    b.to_mesh(d)
    b.free()
    d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    for _ in range(count):
        t = rnd.uniform(start, end)
        c, _, s, u = path.frame(t)
        r, w = (radius(t) if callable(radius) else radius) * rnd.uniform(0.72, 0.95), 6.28 * rnd.random()
        o = bpy.data.objects.new("platelet", d)
        o.location, o.rotation_euler, o.scale = c + (s * math.cos(w) + u * math.sin(w)) * r, [rnd.random() * 6.28 for _ in range(3)], [scale] * 3
        bpy.context.collection.objects.link(o)


def white_cell(at, size=0.68):
    """Pale and rough, with a lobed nucleus that can just be seen through it."""
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=6, radius=size)
    for v in b.verts:
        n = v.co.normalized()
        v.co += n * (0.05 * noise.noise(n * 3) + 0.035 * abs(noise.noise(n * 11)) + 0.02 * abs(noise.noise(n * 24)))
    d = bpy.data.meshes.new("white")
    b.to_mesh(d)
    b.free()
    def build(t, out):
        p = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.90, 0.80, 0.70), Roughness=0.5, Subsurface_Weight=1.0, Subsurface_Scale=0.3, Transmission_Weight=0.35, IOR=1.1)
        t.links.new(p.outputs[0], out.inputs["Surface"])
    d.materials.append(material("white cell", build))
    d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    o = bpy.data.objects.new("white", d)
    o.location = at
    bpy.context.collection.objects.link(o)
    inner = pale("nucleus", (0.34, 0.12, 0.30), 0.6, 0.1)
    for dx, dy, dz in ((-0.22, 0.05, 0.1), (0.12, 0.18, -0.05), (0.16, -0.18, 0.12)):
        n = add("lobe", *blob(size * 0.4), inner)
        n.location = Vector(at) + Vector((dx, dy, dz))
    return o


def blob(r):
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=3, radius=r)
    pts, faces = [v.co.copy() for v in b.verts], [[v.index for v in f.verts] for f in b.faces]
    b.free()
    return pts, faces


# ── the picture afterwards ──
def finish(haze, near, far, amount=0.9, glow=0.35, vignette=0.32):
    """Haze that grows with distance, light that spills a little, and slightly darker corners."""
    s = bpy.context.scene
    layer = s.view_layers[0]
    layer.use_pass_mist = True
    s.world.mist_settings.start, s.world.mist_settings.depth, s.world.mist_settings.falloff = near, far - near, "QUADRATIC"
    t = bpy.data.node_groups.new("finish", "CompositorNodeTree")
    s.compositing_node_group = t
    t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    src, out = t.nodes.new("CompositorNodeRLayers"), t.nodes.new("NodeGroupOutput")
    fog = t.nodes.new("ShaderNodeMix")
    fog.data_type = "RGBA"
    scale = t.nodes.new("ShaderNodeMath")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = amount
    t.links.new(src.outputs["Mist"], scale.inputs[0])
    t.links.new(scale.outputs[0], fog.inputs[0])
    t.links.new(src.outputs["Image"], fog.inputs[6])
    fog.inputs[7].default_value = (*haze, 1)
    bloom = t.nodes.new("CompositorNodeGlare")
    for k, v in {"Type": "Bloom", "Threshold": 1.0, "Strength": glow, "Size": 0.6}.items():
        if k in bloom.inputs:
            bloom.inputs[k].default_value = v
    t.links.new(fog.outputs[2], bloom.inputs["Image"])
    t.links.new(bloom.outputs[0], out.inputs[0])


def render():
    s = bpy.context.scene
    s.render.filepath = OUT
    s.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    print("MADE", OUT)


# ── chapter 1: inside ──
def inside():
    start()
    world((0.30, 0.03, 0.015), 0.32)
    # The vessel comes towards us and bends away to the right, so its far end is out of sight and light comes round the bend
    path = Path([(0, -14, 0), (0, 0, 0), (0.6, 14, 0.4), (4.5, 28, 1.0), (13, 40, 1.4), (26, 48, 1.4)], 520)
    wide = lambda t: 5.2 + 0.35 * math.sin(t * 9)
    tube(path, wide, lining(), inward=True, around=160, rough=0.018)
    eye = Vector((-1.6, 0.0, 0.2))
    # The left of the frame belongs to the words, so few cells pass there, and only a chosen few come close to the lens
    def clear(p, t):
        d = p - eye
        across = d.x / max(0.3, d.y)
        return d.y > 2.6 and not (across < -0.10 and d.y < 18 and rnd.random() < 0.90) and not (d.y < 5 and rnd.random() < 0.6)
    kinds = cells(red_cell())
    fill(path, wide, 900, kinds, 0.12, 0.92, keep=clear, gap=0.95)
    for at, turn, k in (((0.52, 1.75, -0.86), (0.9, 0.3, 0.2), 1), ((0.95, 2.1, 0.86), (0.35, 1.2, 0.4), 3)):
        o = bpy.data.objects.new("near", kinds[k])
        o.location, o.rotation_euler = eye + Vector(at), turn
        bpy.context.collection.objects.link(o)
    platelets(path, wide, 70, pale("platelet", (0.95, 0.84, 0.68), 0.45), 0.2, 0.7)
    c, d, s, u = path.frame(0.46)
    white_cell(c + s * 3.0 - u * 1.9)
    # Light from round the bend, more from behind each layer of cells, and a soft fill so the wall can be read
    c = path.frame(0.72)[0]
    # The wall gets a fifth of it, so the side where the words stand stays deep and quiet
    only([area(c, path.frame(0.5)[0], 6, 8600, (1.0, 0.40, 0.19), spread=112)], ("cell", "near", "platelet", "white", "lobe"), "blood")
    only([area(c, path.frame(0.5)[0], 6, 1000, (1.0, 0.26, 0.13), spread=112)], ("tube",), "wall")
    c = path.frame(0.47)[0]
    area(c + Vector((3.4, 0, 3.0)), (3.5, 9, 0), 2.2, 1000, (1.0, 0.50, 0.34), spread=100)
    area((3.6, 9, -3.2), (0, 5, 0), 2.2, 260, (1.0, 0.40, 0.24))
    only([area((-3.2, -3, 3.4), (3.4, 6, -0.5), 2.0, 170, (1.0, 0.76, 0.66))], ("cell", "near", "platelet", "white"), "front")
    only([area((-3.2, -3, 3.4), (3.4, 6, -0.5), 2.0, 45, (1.0, 0.55, 0.42))], ("tube",), "front wall")
    camera(eye, eye + Vector((-0.35, 5, 0.02)), 26, 5.4, 0.06, math.radians(1.6))
    finish((0.36, 0.020, 0.012), 8, 44, 0.78, glow=0.25)


# ── chapter 3: eight streams ──
# From left to right: O-, O+, A-, A+, B-, B+, AB-, AB+. Their names are set as type by the page, not rendered.
SHARE = (5 / 40, 36 / 50, 8 / 25, 35 / 50, 7 / 25, 36 / 50, 4 / 15, 12 / 20)  # units held over the target, from the demonstration data


def glassy(name, color, rough, edge, body):
    """A living tube: clear where you look straight through it, milky and bright where you look along the wall."""
    def build(t, out):
        facing = node(t, "ShaderNodeLayerWeight", Blend=edge)
        clear, milk = node(t, "ShaderNodeBsdfTransparent", Color=(1.0, 0.95, 0.93)), node(t, "ShaderNodeBsdfPrincipled", Base_Color=color, Roughness=rough, Subsurface_Weight=1.0, Subsurface_Scale=0.35, Transmission_Weight=0.25, IOR=1.2, Coat_Weight=0.45, Coat_Roughness=0.24)
        milk.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.22)
        wave, bump = node(t, "ShaderNodeTexNoise", Scale=1.6, Detail=5.0), node(t, "ShaderNodeBump", Strength=0.25, Distance=0.2)
        t.links.new(wave.outputs[0], bump.inputs["Height"])
        t.links.new(bump.outputs[0], milk.inputs["Normal"])
        amount = node(t, "ShaderNodeMapRange")
        amount.inputs["To Min"].default_value, amount.inputs["To Max"].default_value = body, 0.96
        t.links.new(facing.outputs["Facing"], amount.inputs[0])
        mix, shine, wet = node(t, "ShaderNodeMixShader"), node(t, "ShaderNodeMixShader", Fac=0.03), node(t, "ShaderNodeBsdfGlossy", Roughness=0.20)
        t.links.new(bump.outputs[0], wet.inputs["Normal"])
        t.links.new(amount.outputs[0], mix.inputs[0])
        t.links.new(clear.outputs[0], mix.inputs[1])
        t.links.new(milk.outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], shine.inputs[1])
        t.links.new(wet.outputs[0], shine.inputs[2])
        t.links.new(shine.outputs[0], out.inputs["Surface"])
    return material(name, build)


def backdrop(at, size, low, high):
    """Soft tissue far behind, out of focus, brighter where the light is."""
    def build(t, out):
        uv, spot, ramp, glow = node(t, "ShaderNodeTexCoord"), node(t, "ShaderNodeTexGradient"), node(t, "ShaderNodeValToRGB"), node(t, "ShaderNodeEmission")
        spot.gradient_type = "SPHERICAL"
        place = node(t, "ShaderNodeMapping")
        place.inputs["Location"].default_value, place.inputs["Scale"].default_value = (-0.30, -0.18, 0), (1.0, 1.25, 1)
        cloud, both = node(t, "ShaderNodeTexNoise", Scale=2.2, Detail=3.0), node(t, "ShaderNodeMath")
        both.operation = "MULTIPLY_ADD"
        t.links.new(uv.outputs["Object"], place.inputs[0])
        t.links.new(place.outputs[0], spot.inputs[0])
        t.links.new(uv.outputs["Object"], cloud.inputs["Vector"])
        t.links.new(cloud.outputs[0], both.inputs[0])
        both.inputs[1].default_value = 0.35
        t.links.new(spot.outputs[1], both.inputs[2])
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*low, 1), (*high, 1)
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.12, 1.0
        t.links.new(both.outputs[0], ramp.inputs[0])
        t.links.new(ramp.outputs[0], glow.inputs[0])
        t.links.new(glow.outputs[0], out.inputs["Surface"])
    o = add("backdrop", [(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)], [(0, 1, 2, 3)], material("backdrop", build))
    # The picture is painted on x and z
    for v in o.data.vertices:
        v.co = (v.co.x, v.co.z, 0)
    o.rotation_euler, o.location, o.scale = (math.pi / 2, 0, 0), at, size
    return o


def eight():
    start()
    world((0.30, 0.030, 0.018), 0.22)
    kinds, pearl = cells(red_cell(11.0)), pale("platelet", (0.95, 0.80, 0.66), 0.45)
    wall, skin = glassy("vessel", (0.70, 0.17, 0.13), 0.34, 0.16, 0.02), glassy("lining", (0.72, 0.10, 0.08), 0.40, 0.10, 0.015)
    lens, eye = 45, Vector((0, -46, 0))
    # All eight stand at nearly the same distance, so a wider vessel on the screen always means more blood. The gaps are even.
    sizes = [0.24 + 1.55 * share for share in SHARE]
    gap, x = 0.84, -5.55
    for i, (share, wide) in enumerate(zip(SHARE, sizes)):
        x += wide + 0.10
        depth, turn = 0.5 * math.sin(i * 2.1), rnd.uniform(0, 6)
        x += 0.22 if i == 7 else 0  # the last one sways the most, so it gets a little more room
        points = []
        for k in range(13):
            z = -30 + k * 5
            lean = 1.5 * math.sin(z * 0.075 + 0.4) + 0.09 * math.sin(z * 0.23 + turn) + 0.05 * math.sin(z * 0.51 + turn * 2)  # they sway together, and each a little by itself
            points.append((x + lean, depth + 0.7 * math.cos(z * 0.09 + turn), z))
        path = Path(points, 420)
        width = lambda t, w=wide, k=turn: w * (1 + 0.07 * math.sin(t * 19 + k) + 0.04 * math.sin(t * 47 + k * 3))
        tube(path, lambda t, f=width, w=wide: f(t) + 0.055 + 0.035 * w, wall, around=80, rough=0.05, name="wall")
        tube(path, width, skin, around=80, inward=True, rough=0.05, name="lining")
        # A full vessel is packed from side to side. A shortage is narrow, and lonely
        room = math.pi * wide * wide * path.length
        fill(path, width, int(room * (0.10 + 2.6 * share * share + 0.5 * share)), kinds, core=0.97, gap=0.50, calm=0.9)
        platelets(path, width, int(4 + 34 * share), pearl, scale=0.9)
        x += wide + 0.10 + gap
    # We are still in the body: more vessels stand far behind on the left, only just there, and none crosses the row
    deep = glassy("far vessel", (0.40, 0.03, 0.022), 0.6, 0.4, 0.35)
    for x, y, wide in ((-26.5, 34, 1.9), (-19.5, 44, 2.6), (-11.5, 30, 1.1)):
        path = Path([(x + 2.6 * math.sin(z * 0.06 + x), y, z) for z in range(-48, 49, 8)], 200)
        tube(path, wide, deep, around=48, rough=0.08, name="far")
        fill(path, wide, int(120 * wide), kinds, 0.1, 0.9, core=1.0, gap=0.7)
    backdrop((9, 60, 5), (95, 60, 1), (0.020, 0.0016, 0.0020), (0.42, 0.026, 0.016))
    area((26, 40, 24), (4, 6, 0), 22, 62000, (1.0, 0.44, 0.28), spread=120)
    area((-26, 14, 6), (2, 8, 0), 14, 15000, (1.0, 0.52, 0.36), spread=130)
    area((10, -30, 22), (4, 6, 0), 12, 3600, (1.0, 0.78, 0.70), spread=120)
    camera(eye, (0, 0, 0), lens, 46, 1.35, math.radians(-1.0))
    finish((0.16, 0.007, 0.006), 50, 82, 0.62, glow=0.25)


# ── chapters 2, 4, 5 and 6, for the page without the film ──
def marker(kind):
    """The three markers, as in the film: A a three-sided cone, B a ball, RhD a ring."""
    b = bmesh.new()
    if kind == "A":
        bmesh.ops.create_cone(b, segments=3, radius1=0.62, radius2=0.0, depth=1.25, cap_ends=True, matrix=Matrix.Translation((0, 0, 0.95)))
    elif kind == "B":
        bmesh.ops.create_uvsphere(b, u_segments=18, v_segments=12, radius=0.52, matrix=Matrix.Translation((0, 0, 0.95)))
    d = bpy.data.meshes.new(kind)
    if kind == "D":
        n, m = 24, 10
        d.from_pydata([((0.46 + 0.2 * math.cos(2 * math.pi * j / m)) * math.cos(2 * math.pi * i / n), (0.46 + 0.2 * math.cos(2 * math.pi * j / m)) * math.sin(2 * math.pi * i / n), 0.55 + 0.2 * math.sin(2 * math.pi * j / m)) for i in range(n) for j in range(m)], [], [(i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n) for j in range(m)])
    else:
        b.to_mesh(d)
    b.free()
    d.polygons.foreach_set("use_smooth", [kind != "A"] * len(d.polygons))
    return d


def one():
    start()
    world((0.42, 0.05, 0.03), 0.6)
    red = red_cell(5.0)
    hero = bpy.data.objects.new("hero", cell_mesh(red, 0.10, 0.03, 0.02, seed=3, around=160, steps=44))
    hero.matrix_world = Matrix.Rotation(math.radians(62), 4, "X") @ Matrix.Rotation(math.radians(14), 4, "Y")
    bpy.context.collection.objects.link(hero)
    # An example group, A positive: A and RhD stand on the membrane
    for kind, colour in (("A", (0.87, 0.38, 0.03)), ("D", (0.78, 0.92, 0.76))):
        d = marker(kind)
        d.materials.append(plain(kind, colour, 0.35, 0.3))
        for i in range(120):
            z = 1 - 2 * (i + 0.5) / 120
            r, a = 0.375 * math.sqrt(1 - z * z), i * 2.39996 + (1.3 if kind == "D" else 0)
            down = Vector((0, 0, 1 if z > 0 else -1))
            hit, at, normal, _ = hero.ray_cast(Vector((r * math.cos(a), r * math.sin(a), 0)) + down * 2, -down)
            if not hit:
                continue
            o = bpy.data.objects.new(kind, d)
            o.matrix_world = hero.matrix_world @ Matrix.Translation(at) @ normal.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Scale(0.0205, 4)
            bpy.context.collection.objects.link(o)
    kinds = cells(red)
    for _ in range(420):
        p = Vector((rnd.uniform(-9, 9), rnd.uniform(1.2, 16), rnd.uniform(-5, 5)))
        if abs(p.x + 0.0) < 0.9 and p.y < 2 or (p.x > 0.3 and p.x < 1.9 and p.y < 5 and rnd.random() < 0.7):
            continue
        o = bpy.data.objects.new("cell", rnd.choice(kinds))
        o.location, o.rotation_euler = p, [rnd.random() * 6.28 for _ in range(3)]
        bpy.context.collection.objects.link(o)
    backdrop((0, 24, 0), (40, 24, 1), (0.09, 0.004, 0.004), (0.72, 0.055, 0.034))
    area((4, 10, 5), (0, 0, 0), 5, 2600, (1.0, 0.52, 0.34))
    area((-3.4, 2.2, 2.6), (0, 0, 0), 2, 190, (1.0, 0.60, 0.46))
    area((-1.6, -4, 2.4), (0, 0, 0), 2.2, 90, (1.0, 0.86, 0.80))
    camera((0.50, -4.9, 0.25), (0.50, 0, 0), 85, 4.75, 0.07)
    finish((0.42, 0.022, 0.014), 8, 30, 0.62, glow=0.2)


def big_vessel(path, wide, count, skins, start_at=0.0, end=1.0, gap=0.62, keep=None, mat=None):
    wall, skin = skins
    tube(path, (lambda t: (wide(t) if callable(wide) else wide) + 0.17), wall, around=110, rough=0.03, name="wall")
    tube(path, wide, skin, around=110, inward=True, rough=0.03, name="lining")
    fill(path, wide, count, mat, start_at, end, core=0.99, gap=gap, calm=0.9, keep=keep)


def skins():
    return glassy("vessel", (0.78, 0.22, 0.17), 0.32, 0.17, 0.02), glassy("lining", (0.78, 0.12, 0.10), 0.40, 0.10, 0.015)


def touch():
    start()
    world((0.30, 0.03, 0.022), 0.25)
    good, dull = cells(red_cell(8.0)), None
    def brown(t, out):
        b = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.19, 0.075, 0.058), Roughness=0.5, Subsurface_Weight=0.6, Subsurface_Scale=0.1)
        t.links.new(b.outputs[0], out.inputs["Surface"])
    dull = cells(material("spoiled", brown))
    path = Path([(4.2 + 0.5 * math.sin(z * 0.16), 0, -z) for z in range(-14, 15, 2)], 420)
    big_vessel(path, 2.5, 1300, skins(), mat=good)
    spot = Vector((3.7, -1.2, 0.7))
    for o in [o for o in bpy.data.objects if o.name.startswith("cell")]:
        p = o.matrix_world.translation
        if math.hypot((p.x - spot.x) * 1.2, max(0, p.z - spot.z) * 1.6 + max(0, spot.z - p.z) * 0.42) < 1.35 + 0.4 * noise.noise(p):
            o.data = rnd.choice(dull)
    pale_ = pale("bacteria", (0.86, 0.83, 0.62), 0.5, 0.03)
    for _ in range(210):
        fall = abs(rnd.gauss(0, 1.5))
        p = spot + Vector((rnd.gauss(0, 0.32 + fall * 0.16), rnd.uniform(-1.1, 0.5), 0.35 * rnd.random() - fall))
        rod = rnd.random() < 0.55
        o = add("germ", *blob(0.06), pale_)
        o.location, o.rotation_euler, o.scale = p, [rnd.random() * 6.28 for _ in range(3)], (1, 1, 2.6 if rod else 1.2)
    backdrop((4, 40, 3), (60, 40, 1), (0.022, 0.0016, 0.0022), (0.34, 0.022, 0.016))
    area((22, 26, 16), (4, 0, 0), 16, 26000, (1.0, 0.50, 0.36), spread=120)
    area((-16, -6, 7), (4, 0, 0), 9, 4200, (1.0, 0.66, 0.54), spread=130)
    area((6, -22, 12), (4, 0, 0), 9, 2400, (1.0, 0.88, 0.84), spread=120)
    camera((0, -26, 0.4), (0, 0, 0), 60, 24.5, 0.32, math.radians(0.4))
    finish((0.12, 0.006, 0.006), 30, 60, 0.5, glow=0.22)


def test():
    start()
    world((0.10, 0.06, 0.075), 0.30)
    a, b = 0.36, 0.72
    pinch = lambda t: 2.35 * (1 - 0.93 * max(math.exp(-(((t - a) * 52) / 1.3) ** 2), math.exp(-(((t - b) * 52) / 1.3) ** 2)))
    path = Path([(x, 0.4 * math.sin(x * 0.12), -3.7 + 0.25 * math.sin(x * 0.2)) for x in range(-26, 27, 4)], 520)
    good = cells(red_cell(8.0))
    def brown(t, out):
        s = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.15, 0.066, 0.056), Roughness=0.5, Subsurface_Weight=0.6, Subsurface_Scale=0.1)
        t.links.new(s.outputs[0], out.inputs["Surface"])
    dull = cells(material("spoiled", brown))
    big_vessel(path, pinch, 2000, skins(), mat=good, keep=lambda p, t: abs(t - a) > 0.03 and abs(t - b) > 0.03)
    x0, x1 = -26 + 52 * a, -26 + 52 * b
    for o in [o for o in bpy.data.objects if o.name.startswith("cell")]:
        if x0 < o.matrix_world.translation.x < x1:
            o.data = rnd.choice(dull)
    # The plane of light, on its way through the sealed stretch
    x = x1 - 5.2
    n = 64
    def glow(t, out):
        e, c, m, w = node(t, "ShaderNodeEmission", Color=(0.62, 0.84, 1.0), Strength=1.5), node(t, "ShaderNodeBsdfTransparent"), node(t, "ShaderNodeMixShader", Fac=0.35), None
        t.links.new(c.outputs[0], m.inputs[1])
        t.links.new(e.outputs[0], m.inputs[2])
        t.links.new(m.outputs[0], out.inputs["Surface"])
    add("light", [(x, 0, -3.7)] + [(x, 3.1 * math.cos(2 * math.pi * k / n), -3.7 + 3.1 * math.sin(2 * math.pi * k / n)) for k in range(n)], [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)], material("light", glow))
    area((x, -7, -1), (x, 0, -3.7), 0.8, 900, (0.62, 0.84, 1.0), spread=40)
    backdrop((4, 40, 4), (60, 40, 1), (0.012, 0.0060, 0.0085), (0.10, 0.050, 0.060))
    area((22, 24, 16), (0, 0, -3), 16, 20000, (1.0, 0.58, 0.48), spread=120)
    area((-20, -8, 9), (0, 0, -3), 10, 5200, (0.92, 0.80, 0.86), spread=130)
    area((4, -24, 14), (0, 0, -3), 10, 5200, (0.90, 0.94, 1.0), spread=120)
    camera((0, -31, 0.6), (0, 0, 0), 38, 31, 0.32)
    finish((0.05, 0.022, 0.028), 34, 70, 0.5, glow=0.25)


def bridge():
    start()
    world((0.16, 0.014, 0.012), 0.22)
    good, s = cells(red_cell(8.0)), skins()
    left, right = Path([(x, 0, 2.2) for x in range(-30, -7, 2)], 240), Path([(x, 0, 2.2) for x in range(8, 31, 2)], 240)
    big_vessel(left, 2.4, 1250, s, mat=good)
    big_vessel(right, 2.4, 1100, s, mat=good)
    arch = Path([(-9 + 18 * k / 24, 0, 2.2 + 5.2 * math.sin(math.pi * k / 24)) for k in range(25)], 300)
    fill(arch, 1.75, 1000, good, core=1.1, gap=0.60, calm=1.0)
    backdrop((6, 44, 8), (64, 44, 1), (0.012, 0.0014, 0.0022), (0.13, 0.008, 0.008))
    area((20, 24, 20), (0, 0, 3), 16, 21000, (1.0, 0.50, 0.36), spread=120)
    area((-20, -8, 12), (0, 0, 3), 10, 4600, (1.0, 0.66, 0.54), spread=130)
    area((2, -24, 14), (0, 0, 3), 10, 2000, (1.0, 0.86, 0.82), spread=120)
    camera((0, -34, 0.6), (0, 0, 0.2), 36, 34, 0.34)
    finish((0.06, 0.004, 0.005), 38, 76, 0.5, glow=0.22)


# ── chapter 7: give ──
def plain(name, color, rough, coat=0.0):
    def build(t, out):
        b = node(t, "ShaderNodeBsdfPrincipled", Base_Color=color, Roughness=rough, Coat_Weight=coat)
        t.links.new(b.outputs[0], out.inputs["Surface"])
    return material(name, build)


def clear_skin(name, tint, rough, thin):
    def build(t, out):
        g = node(t, "ShaderNodeBsdfPrincipled", Base_Color=tint, Roughness=rough, Transmission_Weight=1.0, IOR=1.46, Coat_Weight=0.3)
        if thin:
            g.inputs["IOR"].default_value = 1.08
            f, m, s = node(t, "ShaderNodeFresnel", IOR=1.5), node(t, "ShaderNodeMixShader"), node(t, "ShaderNodeBsdfGlossy", Roughness=rough)
            clear = node(t, "ShaderNodeBsdfTransparent", Color=tint)
            crease, bump = node(t, "ShaderNodeTexNoise", Scale=1.5, Detail=2.0, Distortion=0.6), node(t, "ShaderNodeBump", Strength=0.30, Distance=0.12)
            t.links.new(crease.outputs[0], bump.inputs["Height"])
            for n in (f, s):
                t.links.new(bump.outputs[0], n.inputs["Normal"])
            t.links.new(f.outputs[0], m.inputs[0])
            t.links.new(clear.outputs[0], m.inputs[1])
            t.links.new(s.outputs[0], m.inputs[2])
            t.links.new(m.outputs[0], out.inputs["Surface"])
            return
        t.links.new(g.outputs[0], out.inputs["Surface"])
    return material(name, build)


CREASE = 0.11


def pouch(wide, tall, deep, mat, name, top=1.0, inset=0.0, surface=None):
    """A soft bag: a rounded rectangle, thickest low down where the weight of the blood is, pinched flat at the seam."""
    nx, nz, pts, faces = 60, 80, [], []
    corner = 0.42
    for side in (1, -1):
        for j in range(nz + 1):
            v = -1 + 2 * j / nz
            z = v * (tall - inset)
            if surface is not None:
                z = -(tall - inset) + (surface + (tall - inset)) * j / nz
            edge = wide - inset
            over = max(0, abs(z) - (tall - inset - corner))
            edge -= corner - math.sqrt(max(0, corner * corner - over * over))
            edge *= 1 + 0.030 * math.sin(z * 2.1 + 0.6) - 0.05 * max(0, z / tall)  # it draws in where it is empty
            for i in range(nx + 1):
                x = (-1 + 2 * i / nx) * edge
                h = max(0, 1 - abs(x / edge) ** 2.6) ** 0.5 * max(0, 1 - (abs(z) / (tall - inset)) ** 3.2) ** 0.5
                sag = 1.0 - 0.62 * (z / tall)
                pts.append((x, side * (deep - inset) * h * sag * (1 + 0.16 * noise.noise(Vector((x * 1.5, z * 1.2, side))) + 0.05 * noise.noise(Vector((x * 5, z * 2.2, side)))) + side * CREASE * (max(0, abs(x / edge) - 0.55) * abs(math.sin(z * 9 + 2.2 * noise.noise(Vector((x, z * 2, side))))) + max(0, abs(z / tall) - 0.72) * abs(math.sin(x * 10 + side))), z))
        base = 0 if side == 1 else (nx + 1) * (nz + 1)
        for j in range(nz):
            for i in range(nx):
                q = [base + j * (nx + 1) + i, base + j * (nx + 1) + i + 1, base + (j + 1) * (nx + 1) + i + 1, base + (j + 1) * (nx + 1) + i]
                faces.append(q if side == -1 else q[::-1])
    if surface is not None:  # the level of the blood
        a, b = nz * (nx + 1), (nx + 1) * (nz + 1) + nz * (nx + 1)
        faces += [(a + i, a + i + 1, b + i + 1, b + i) for i in range(nx)]
    return add(name, pts, faces, mat)


def slab(wide, tall, thick, corner, mat, name="slab", bevel=0.05):
    b = bmesh.new()
    ring = []
    for cx, cy, a0 in ((wide - corner, tall - corner, 0), (corner - wide, tall - corner, 90), (corner - wide, corner - tall, 180), (wide - corner, corner - tall, 270)):
        ring += [b.verts.new((cx + corner * math.cos(math.radians(a0 + k * 7.5)), cy + corner * math.sin(math.radians(a0 + k * 7.5)), -thick / 2)) for k in range(13)]
    f = b.faces.new(ring)
    top = bmesh.ops.extrude_face_region(b, geom=[f])
    bmesh.ops.translate(b, verts=[v for v in top["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, thick))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if bevel:
        bmesh.ops.bevel(b, geom=[e for e in b.edges if abs(e.calc_face_angle(0)) > 1.2], offset=bevel, segments=5, profile=0.5, affect="EDGES")
    d = bpy.data.meshes.new(name)
    b.to_mesh(d)
    b.free()
    d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    return o


def words(text, at, size, mat, parent=None, turn=(0, 0, 0), font=None, align="LEFT"):
    c = bpy.data.curves.new("words", "FONT")
    c.body, c.size, c.align_x, c.extrude = text, size, align, 0.002
    if font:
        c.font = bpy.data.fonts.load(font)
    c.materials.append(mat)
    o = bpy.data.objects.new("words", c)
    o.location, o.rotation_euler, o.parent = at, turn, parent
    bpy.context.collection.objects.link(o)
    return o


def give():
    s = start()
    s.view_settings.exposure = 0.0
    world((0.86, 0.91, 1.0), 0.30)
    wall, table = plain("wall", (0.86, 0.80, 0.74), 0.9), plain("table", (0.80, 0.73, 0.66), 0.38, 0.25)
    add("wall", [(-40, 13, -4), (40, 13, -4), (40, 13, 30), (-40, 13, 30)], [(0, 1, 2, 3)], wall)
    add("table", [(-40, -20, -2.62), (40, -20, -2.62), (40, 13, -2.62), (-40, 13, -2.62)], [(0, 1, 2, 3)], table)

    # The bag, hanging, two thirds full
    hang = bpy.data.objects.new("bag", None)
    bpy.context.collection.objects.link(hang)
    def liquid(t, out):
        b = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.30, 0.004, 0.008), Roughness=0.12, Subsurface_Weight=1.0, Subsurface_Scale=0.22, Coat_Weight=0.6, Coat_Roughness=0.05)
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.10, 0.05)
        t.links.new(b.outputs[0], out.inputs["Surface"])
    skin, blood = clear_skin("bag", (0.985, 0.975, 0.965), 0.10, True), material("blood", liquid)
    parts = [pouch(1.32, 1.85, 0.62, skin, "skin"), pouch(1.32, 1.85, 0.62, blood, "blood", inset=0.055, surface=0.78)]
    film = clear_skin("film", (0.97, 0.965, 0.95), 0.18, True)
    parts.append(slab(1.47, 1.99, 0.03, 0.50, film, "seam", 0.0))
    parts[-1].rotation_euler = (math.pi / 2, 0, 0)
    for z, tall in ((2.10, 0.26), (-1.98, 0.13)):  # the welded strips above and below
        parts.append(slab(1.18, tall, 0.035, 0.10, film, "weld", 0.01))
        parts[-1].rotation_euler, parts[-1].location = (math.pi / 2, 0, 0), (0, 0, z)
    paper, ink, rose = plain("paper", (0.93, 0.91, 0.88), 0.6), plain("ink", (0.05, 0.04, 0.04), 0.5), plain("rose", (0.55, 0.012, 0.03), 0.4)
    label = slab(0.80, 0.62, 0.012, 0.09, paper, "label", 0.0)
    label.rotation_euler, label.location = (math.pi / 2 - 0.34, 0, 0), (0, -0.96, -0.12)
    parts.append(label)
    serif, sans = FONT + "instrument-serif.ttf", FONT + "bricolage.ttf"
    words("O+", (-0.68, -0.10, 0.012), 0.52, rose, label, font=sans)
    for k, line in enumerate(("One unit", "Example")):
        words(line, (0.10, 0.10 - k * 0.24, 0.012), 0.17, ink, label, font=sans)
    ports = clear_skin("port", (0.96, 0.95, 0.94), 0.12, True)
    for x in (-0.42, 0.0, 0.42):
        parts.append(tube(Path([(x, 0, -1.70), (x, 0, -1.95), (x, 0, -2.22), (x * 1.05, 0, -2.40)], 30), 0.075, ports if x else film, around=28, name="port"))
    # The line that brings the blood in, from the top of the frame down into the bag
    line = Path([(3.6, 1.8, 6.5), (2.3, 1.0, 4.6), (0.75, 0.2, 3.7), (0.30, 0.0, 2.75), (0.30, 0.0, 1.75)], 160)
    parts += [tube(line, 0.085, film, around=30, name="line"), tube(line, 0.058, blood, around=24, name="line blood")]
    hook = plain("steel", (0.72, 0.72, 0.72), 0.22)
    hook.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0
    parts.append(tube(Path([(-0.55, 0.0, 8), (-0.55, 0.0, 3.4), (-0.55, 0.05, 2.5), (-0.30, 0.12, 2.02), (0.0, 0.02, 1.98), (0.10, -0.06, 2.16)], 90), 0.045, hook, around=20, name="hook"))
    for p in parts:
        p.parent = hang
    hang.scale = [1.2] * 3
    hang.location, hang.rotation_euler = (3.55, 1.6, 1.30), (0.03, 0.012, math.radians(-16))

    # The donor card: a slab of red glass with a chamber of living cells, leaning on nothing but its own weight
    card = bpy.data.objects.new("card", None)
    bpy.context.collection.objects.link(card)
    def ruby(t, out):
        g, soak = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(1, 1, 1), Roughness=0.03, Transmission_Weight=1.0, IOR=1.47, Coat_Weight=0.2), node(t, "ShaderNodeVolumeAbsorption", Color=(0.77, 0.0, 0.05), Density=12.5)
        t.links.new(g.outputs[0], out.inputs["Surface"])
        t.links.new(soak.outputs[0], out.inputs["Volume"])
    body = slab(1.72, 1.085, 0.26, 0.24, material("ruby", ruby), "card", 0.075)
    body.parent = card
    def alive(t, out):
        p = node(t, "ShaderNodeBsdfPrincipled", Base_Color=(0.50, 0.006, 0.010), Roughness=0.26, Subsurface_Weight=1.0, Subsurface_Scale=0.10, Coat_Weight=0.4)
        p.inputs["Subsurface Radius"].default_value = (1.0, 0.10, 0.06)
        t.links.new(p.outputs[0], out.inputs["Surface"])
    live = material("living cells", alive)
    chamber = slab(0.50, 0.78, 0.06, 0.47, plain("chamber", (0.98, 0.90, 0.84), 0.35, 0.5), "chamber", 0.02)
    chamber.location, chamber.parent = (1.00, 0.0, 0.125), card
    for k, (x, y, turn) in enumerate(((1.02, 0.34, (0.45, 0.35, 0)), (0.80, -0.16, (0.9, 0.5, 0.6)), (1.20, -0.36, (0.3, 0.9, 0.2)))):
        o = bpy.data.objects.new("card cell", cell_mesh(live, 0.06 * k, 0.03 * k, 0.03, seed=20 + k))
        o.location, o.rotation_euler, o.scale, o.parent = (x, y, 0.27), turn, [(0.72, 0.56, 0.62)[k]] * 3, card
        bpy.context.collection.objects.link(o)
    white = plain("white", (0.96, 0.94, 0.92), 0.35)
    words("Your name", (-1.42, 0.02, 0.135), 0.40, white, card, font=serif)
    words("O+", (-1.42, -0.74, 0.135), 0.46, white, card, font=sans)
    words("Example card", (-1.42, 0.62, 0.135), 0.125, white, card, font=sans)
    # It stands in a low block of pale stone
    stone = slab(1.15, 0.34, 0.26, 0.10, plain("stone", (0.90, 0.86, 0.81), 0.55), "stone", 0.05)
    stone.location, stone.rotation_euler = (0.30, -3.6, -2.49), (0, 0, math.radians(12))
    card.scale = [0.84] * 3
    card.location, card.rotation_euler = (0.30, -3.6, -1.46), (math.radians(76), 0, math.radians(12))

    # Daylight through a tall window on the left, its frame, and a pale bounce from the right
    area((-12, -5, 10), (1.0, 1, -0.6), 1.3, 6400, (1.0, 0.88, 0.72), "SQUARE")
    area((10, -8, 5), (1, 0, -1), 8, 420, (0.88, 0.93, 1.0))
    area((4.6, 9.5, 2.2), (2.5, 1, 0.8), 4.0, 900, (1.0, 0.80, 0.66))
    frame = plain("window frame", (0.5, 0.5, 0.5), 0.8)
    for k in range(4):
        bar = add("bar", [(-7.0, -8.6 + k * 2.9, -1), (-7.0, -8.0 + k * 2.9, -1), (-7.0, -8.0 + k * 2.9, 16), (-7.0, -8.6 + k * 2.9, 16)], [(0, 1, 2, 3)], frame)
        bar.visible_camera = bar.visible_glossy = bar.visible_transmission = False
    camera((-1.35, -17.2, 1.35), (-0.50, 0, -0.10), 45, 14.4, 0.10)
    finish((1.0, 0.96, 0.91), 22, 70, 0.16, glow=0.10)


FONT = __file__.replace("\\", "/").rsplit("/", 1)[0] + "/fonts/"
{"1": inside, "2": one, "3": eight, "4": touch, "5": test, "6": bridge, "7": give}[CHAPTER]()
render()
