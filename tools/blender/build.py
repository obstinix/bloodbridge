"""Builds the models of the landing page. Nothing here is drawn by hand, so they can always be made again:

    blender --background --python tools/blender/build.py

  cell.glb   a red blood cell, a disc that is thinner in the middle (Evans and Fung, 1972)
  arch.glb   the bridge, with the proportions of the arch in the logo
  mark.glb   the logo in depth: "body", the drop with an arch for a base, and "drop", the small one beneath it
"""
import math
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh(name, points, faces, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.validate()
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    for p in data.polygons:
        p.use_smooth = smooth
    return thing


def save(name):
    path = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_materials="NONE", export_texcoords=False, export_animations=False, export_apply=True)
    count = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    print(f"MADE {path.name}: {count} triangles, {path.stat().st_size / 1024:.1f} KB")


def cell(around=20, steps=6):
    """Radius 1. The height follows the measured outline of a human red cell."""
    half = lambda r: 0.5 * math.sqrt(max(0, 1 - r * r)) * (0.207 + 2.003 * r**2 - 1.123 * r**4) * 1.15
    radii = [math.sin(math.pi / 2 * (i + 1) / steps) for i in range(steps)]
    outline = [(r, half(r)) for r in radii] + [(r, -half(r)) for r in reversed(radii[:-1])]
    points = [(0, 0, half(0)), (0, 0, -half(0))]
    points += [(r * math.cos(2 * math.pi * a / around), r * math.sin(2 * math.pi * a / around), z) for r, z in outline for a in range(around)]
    at = lambda ring, a: 2 + ring * around + a % around
    faces = [(0, at(0, a), at(0, a + 1)) for a in range(around)]
    faces += [(at(k, a), at(k + 1, a), at(k + 1, a + 1), at(k, a + 1)) for k in range(len(outline) - 1) for a in range(around)]
    faces += [(1, at(len(outline) - 1, a + 1), at(len(outline) - 1, a)) for a in range(around)]
    mesh("cell", points, faces)


def arch(steps=56, around=16):
    """Half a ring from -1 to 1. In the logo the arch is 14 inside and 22 outside, so the band is 8 wide on a radius of 18."""
    wide, deep = 4 / 18, 0.2
    points, faces = [], []
    for i in range(steps + 1):
        turn = math.pi * i / steps
        out = Vector((-math.cos(turn), 0, math.sin(turn)))
        for j in range(around):
            a = 2 * math.pi * j / around
            # A rounded square: full, but with no hard edge to catch the light badly
            c, s = math.cos(a), math.sin(a)
            round_ = lambda v: math.copysign(abs(v) ** 0.55, v)
            points.append(tuple(out * (1 + wide * round_(c)) + Vector((0, deep * round_(s), 0))))
    for i in range(steps):
        for j in range(around):
            a, b = i * around + j, i * around + (j + 1) % around
            faces.append((a, b, b + around, a + around))
    faces += [tuple(reversed(range(around))), tuple(range(steps * around, steps * around + around))]
    mesh("arch", points, faces)


def swing(cx, cy, r, start, end, n):
    """Points along a circle, in the logo's own coordinates."""
    return [(cx + r * math.cos(math.radians(start + (end - start) * i / n)), cy + r * math.sin(math.radians(start + (end - start) * i / n))) for i in range(n + 1)]


def degrees(cx, cy, x, y):
    return math.degrees(math.atan2(y - cy, x - cx))


def solid(name, outline, thick, bevel):
    """The outline, given depth and a soft edge. One unit is the whole height of the logo."""
    line = bpy.data.curves.new(name, "CURVE")
    line.dimensions, line.fill_mode, line.extrude, line.bevel_depth, line.bevel_resolution, line.offset = "2D", "BOTH", thick, bevel, 3, -bevel
    spline = line.splines.new("POLY")
    spline.points.add(len(outline) - 1)
    for p, (x, y) in zip(spline.points, outline):
        p.co = ((x - 32) / 64, (32 - y) / 64, 0, 1)
    spline.use_cyclic_u = True
    thing = bpy.data.objects.new(name, line)
    bpy.context.collection.objects.link(thing)
    bpy.context.view_layer.objects.active = thing
    thing.select_set(True)
    bpy.ops.object.convert(target="MESH")
    thing.rotation_euler = (math.pi / 2, 0, 0)  # stands up, facing the viewer
    bpy.ops.object.transform_apply(rotation=True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    thing.select_set(False)
    return thing


def mark():
    # M32 2 L49.4 24.6 A22 22 0 0 1 46 55 V54 A14 14 0 0 0 18 54 V55 A22 22 0 0 1 14.6 24.6 Z
    # The outer circle passes through both of its ends, so its middle can be worked out once and mirrored.
    x1, y1, x2, y2, r = 49.4, 24.6, 46.0, 55.0, 22.0
    mx, my, d = (x1 + x2) / 2, (y1 + y2) / 2, math.dist((x1, y1), (x2, y2))
    h = math.sqrt(r * r - (d / 2) ** 2)
    cx, cy = mx - h * (y2 - y1) / d, my + h * (x2 - x1) / d
    right = swing(cx, cy, r, degrees(cx, cy, x1, y1), degrees(cx, cy, x2, y2), 26)
    under = swing(32, 54, 14, 0, -180, 30)
    left = [(64 - x, y) for x, y in reversed(right)]
    solid("body", [(32, 2), *right, *under, *left], 0.075, 0.022)
    # M32 43.5 L37.4 51.3 A6.5 6.5 0 1 1 26.6 51.3 Z
    cy = 51.3 + math.sqrt(6.5**2 - 5.4**2)
    a = degrees(32, cy, 37.4, 51.3)
    solid("drop", [(32, 43.5), *swing(32, cy, 6.5, a, 180 - a, 30)], 0.05, 0.028)


for name, build in {"cell": cell, "arch": arch, "mark": mark}.items():
    clear()
    build()
    save(name)
