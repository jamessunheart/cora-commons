"""Build the Koh Phangan low-poly kit and export Draco-compressed GLBs."""

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "koh")

PALETTE = {
    "sand": (0.86, 0.72, 0.48, 1),
    "palm": (0.22, 0.48, 0.28, 1),
    "palm_dark": (0.14, 0.34, 0.20, 1),
    "trunk": (0.45, 0.30, 0.16, 1),
    "bamboo": (0.72, 0.58, 0.28, 1),
    "thatch": (0.62, 0.42, 0.20, 1),
    "lantern": (0.35, 0.82, 0.76, 1),
    "wood": (0.42, 0.26, 0.14, 1),
    "boat": (0.18, 0.42, 0.48, 1),
    "fire": (1.0, 0.55, 0.18, 1),
    "stone": (0.55, 0.50, 0.44, 1),
    "flower": (0.90, 0.48, 0.62, 1),
    "leaf": (0.28, 0.55, 0.30, 1),
    "crystal": (0.38, 0.62, 0.95, 1),
    "cloth": (0.93, 0.86, 0.70, 1),
    "skin": (0.72, 0.52, 0.38, 1),
    "scarf": (0.20, 0.62, 0.58, 1),
}


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials):
        for item in list(block):
            block.remove(item)


def material(name, color, emit=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.72
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.2
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.2
    if emit:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = color
            bsdf.inputs["Emission Strength"].default_value = emit
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = color
    return mat


def link(obj, mat):
    obj.data.materials.append(mat)
    return obj


def cube(name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return link(obj, mat)


def cylinder(name, loc, radius, depth, mat, verts=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    return link(obj, mat)


def cone(name, loc, radius, depth, mat, verts=7):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    return link(obj, mat)


def leaf(name, loc, length, width, rot, mat):
    mesh = bpy.data.meshes.new(name)
    half = width * 0.5
    mesh.from_pydata(
        [(0.0, 0.0, 0.0), (length * 0.42, half, 0.0), (length, 0.0, 0.0), (length * 0.42, -half, 0.0)],
        [],
        [(0, 1, 2, 3)],
    )
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, mat)


def ico(name, loc, radius, mat, subdiv=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    return link(obj, mat)


def apply_mesh_transforms():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH":
            continue
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        obj.select_set(False)


def join_selected(name):
    apply_mesh_transforms()
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    obj.rotation_euler = (0, 0, 0)
    return obj


def export(name):
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_yup=True,
        export_vertex_color="ACTIVE",
    )
    tris = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            tris += len(obj.data.loop_triangles)
    print(f"exported {name} tris={tris} bytes={os.path.getsize(path)}")
    return tris


class Shape:
    """One mesh with a colour on every corner, so a whole piece needs one material and one draw call."""

    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def add(self, points, faces, color):
        """color is one hex number for the lot, or one per point."""
        base = len(self.verts)
        self.verts += [tuple(point) for point in points]
        tints = color if isinstance(color, list) else [color] * len(points)
        for face in faces:
            self.faces.append([base + i for i in face])
            self.colors += [linear(tints[i]) for i in face]

    def tube(self, points, radii, sides, color, caps=True):
        """A bent, tapering pole through points. color may be a list, one per ring."""
        rings, faces, tints = [], [], []
        for i, (point, radius) in enumerate(zip(points, radii)):
            along = Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])
            along.normalize()
            side = along.cross(Vector((0, 1, 0)) if abs(along.y) < 0.9 else Vector((1, 0, 0))).normalized()
            up = side.cross(along)
            for k in range(sides):
                a = k * math.tau / sides
                rings.append(Vector(point) + (side * math.cos(a) + up * math.sin(a)) * radius)
                tints.append(color[i] if isinstance(color, list) else color)
        for i in range(len(points) - 1):
            for k in range(sides):
                n = (k + 1) % sides
                faces.append((i * sides + k, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + k))
        if caps:
            faces.append(tuple(reversed(range(sides))))
            faces.append(tuple(range((len(points) - 1) * sides, len(points) * sides)))
        self.add(rings, faces, tints)

    def box(self, low, high, color):
        x0, y0, z0 = low
        x1, y1, z1 = high
        self.add(
            [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            color,
        )

    def prism(self, outline, y0, y1, color):
        """A flat outline in x and z, given thickness along y."""
        n = len(outline)
        self.add(
            [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline],
            [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)],
            color,
        )

    def build(self, name, mat, smooth=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        for i, color in enumerate(self.colors):
            layer.data[i].color = color
        mesh.color_attributes.active_color = layer
        for polygon in mesh.polygons:
            polygon.use_smooth = smooth
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return link(obj, mat)


def linear(color):
    parts = [((color >> shift) & 255) / 255 for shift in (16, 8, 0)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts) + (1.0,)


def mix(a, b, t):
    return sum(round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s for s in (16, 8, 0))


def palm():
    """A leaning coconut palm. The trunk leans towards +x."""
    white = (1, 1, 1, 1)
    trunk, crown = Shape(), Shape()
    height, lean = 3.9, 1.15
    points, radii, tints = [], [], []
    for i in range(11):
        t = i / 10
        points.append((lean * t ** 1.7, 0.10 * math.sin(t * 3.0), height * t - 0.05))
        radii.append(0.10 + 0.11 * (1 - t) ** 2.2 + (0.014 if i % 2 else 0))
        tints.append(0xD2A672 if i % 2 else 0x94683F)
    trunk.tube(points, radii, 7, tints, caps=False)
    top = Vector(points[-1])
    for i in range(3):
        a = i * math.tau / 3 + 0.5
        c = top + Vector((math.cos(a) * 0.15, math.sin(a) * 0.15, -0.13))
        r = 0.12
        tips = [c + Vector(v) * r for v in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
        trunk.add(tips, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], 0x8A7A36)
    # Two rows of fronds: the lower ones hang, the upper ones reach up.
    fronds = [(i * math.tau / 8, 1.95, 0.42, 2.05) for i in range(8)]
    fronds += [(i * math.tau / 5 + 0.35, 1.6, 0.98, 1.75) for i in range(5)]
    steps = 8
    for n, (angle, length, rise, curl) in enumerate(fronds):
        angle += 0.16 * math.sin(n * 2.4)
        out = Vector((math.cos(angle), math.sin(angle), 0))
        side = Vector((-math.sin(angle), math.cos(angle), 0))
        rib, at = [], top + Vector((0, 0, 0.02))
        for k in range(steps + 1):
            rib.append(at.copy())
            pitch = rise - curl * (k / steps) ** 0.9
            at = at + (out * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))) * (length / steps)
        young = 0xA6CC55 if n >= 8 else 0x62AE55
        for sign in (-1, 1):
            for k in range(steps):
                t = (k + 0.5) / steps
                width = 0.40 * math.sin(math.pi * min(1, 0.16 + t * 0.80)) ** 0.8
                ahead = (rib[k + 1] - rib[k]).normalized()
                tip = rib[k + 1] + side * sign * width + ahead * 0.13 - Vector((0, 0, width * 0.52))
                heel = rib[k] + side * sign * width * 0.74 + ahead * 0.10 - Vector((0, 0, width * 0.34))
                shade = mix(young, 0xE0C654, max(0, t - 0.45) * 0.9)
                deep = mix(shade, 0x2C6B3C, 0.5)
                face = [(0, 1, 2, 3)] if sign > 0 else [(3, 2, 1, 0)]
                crown.add([rib[k], heel, tip, rib[k + 1]], face, [deep, shade, mix(shade, 0xE0C860, 0.25), deep])
    trunk.build("trunk", material("trunk", white), smooth=True)
    leaves = material("palm", white)
    # A little light through the leaves, because people arrive facing the low sun.
    bsdf = leaves.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Emission Color"].default_value = (0.040, 0.075, 0.018, 1)
    bsdf.inputs["Emission Strength"].default_value = 1.0
    crown.build("crown", leaves)


def bamboo_hut():
    wall = material("bamboo", PALETTE["bamboo"])
    roof = material("thatch", PALETTE["thatch"])
    dark = material("thatch_dark", (0.48, 0.30, 0.14, 1))
    cube("hut", (0, 0, 0.7), (1.6, 1.3, 1.4), wall)
    cone("roof", (0, 0, 1.92), 1.85, 1.55, roof, 8)
    cone("thatch_layer", (0, 0, 2.18), 1.45, 1.05, dark, 8)
    cone("thatch_cap", (0, 0, 2.62), 0.7, 0.55, roof, 7)
    for i in range(12):
        angle = i * math.tau / 12
        fringe = cone("fringe", (math.cos(angle) * 1.28, math.sin(angle) * 1.28, 1.38), 0.11, 0.52, dark if i % 2 == 0 else roof, 4)
        fringe.rotation_euler = (math.radians(124), 0, angle)
    join_selected("bamboo-hut")


def lantern():
    wood = material("wood", PALETTE["wood"])
    glow = material("lantern", PALETTE["lantern"], emit=2.4)
    cylinder("post", (0, 0, 0.7), 0.04, 1.4, wood, 6)
    cube("lamp", (0, 0, 1.5), (0.22, 0.22, 0.28), glow)
    join_selected("lantern")


def longtail():
    hull = material("boat", PALETTE["boat"])
    wood = material("wood", PALETTE["wood"])
    cube("hull", (0, 0, 0.18), (2.4, 0.42, 0.28), hull)
    cube("seat", (0.1, 0, 0.4), (0.7, 0.36, 0.08), wood)
    pole = cylinder("pole", (-1.3, 0, 0.55), 0.035, 1.1, wood, 6)
    pole.rotation_euler = (0, math.radians(55), 0)
    join_selected("longtail-boat")


def fire_circle():
    stone = material("stone", PALETTE["stone"])
    flame = material("fire", PALETTE["fire"], emit=3.0)
    for i in range(8):
        angle = i * math.tau / 8
        ico("stone", (math.cos(angle) * 0.7, math.sin(angle) * 0.7, 0.16), 0.18, stone, 1)
    cone("flame", (0, 0, 0.45), 0.28, 0.7, flame, 6)
    join_selected("fire-circle")


def bench():
    wood = material("wood", PALETTE["wood"])
    cube("seat", (0, 0, 0.42), (1.3, 0.38, 0.08), wood)
    cube("leg_a", (-0.5, 0, 0.2), (0.08, 0.32, 0.4), wood)
    cube("leg_b", (0.5, 0, 0.2), (0.08, 0.32, 0.4), wood)
    join_selected("bench")


def flower():
    leaf = material("leaf", PALETTE["leaf"])
    bloom = material("flower", PALETTE["flower"])
    cylinder("stem", (0, 0, 0.22), 0.025, 0.44, leaf, 5)
    ico("bloom", (0, 0, 0.48), 0.12, bloom, 1)
    join_selected("flower")


def rock():
    stone = material("stone", PALETTE["stone"])
    obj = ico("rock", (0, 0, 0.28), 0.42, stone, 1)
    obj.scale = (1.2, 0.9, 0.7)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    join_selected("rock")


def dock():
    wood = material("wood", PALETTE["wood"])
    for i in range(5):
        cube("plank", (0, i * 0.38 - 0.76, 0.12), (1.4, 0.32, 0.08), wood)
    cube("post_a", (-0.55, -0.9, 0.35), (0.1, 0.1, 0.7), wood)
    cube("post_b", (0.55, 0.9, 0.35), (0.1, 0.1, 0.7), wood)
    join_selected("dock")


def crystal():
    gem = material("crystal", PALETTE["crystal"], emit=1.2)
    obj = ico("crystal", (0, 0, 0.55), 0.38, gem, 0)
    obj.scale = (0.7, 0.7, 1.3)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    join_selected("crystal")


def shared_table():
    wood = material("wood", PALETTE["wood"])
    cloth = material("cloth", PALETTE["cloth"])
    cylinder("top", (0, 0, 0.72), 0.85, 0.08, cloth, 10)
    cylinder("leg", (0, 0, 0.34), 0.08, 0.68, wood, 6)
    join_selected("shared-table")


def path_stone():
    stone = material("cloth", PALETTE["cloth"])
    obj = cylinder("path", (0, 0, 0.04), 0.55, 0.08, stone, 8)
    join_selected("path-stone")


def welcome_arch():
    """The welcome gate: a tall thatched roof between two small ones. You walk through it along y."""
    white = (1, 1, 1, 1)
    gate, glow = Shape(), Shape()
    wood, dark, pale = 0xC98A50, 0x946038, 0xDDA466
    straw, straw_dark, ridge = 0xE6BF7C, 0xB98C52, 0xF4EAD2

    def roof(cx, eave, peak, half, depth, layers, finial):
        # Steep near the ridge and flatter at the eave, like a Thai roof.
        def line(t):
            return half * t, peak - (peak - eave) * (1 - max(0, 1 - t) ** 1.55)

        for sign in (-1, 1):
            for n in range(layers):
                x0, z0 = line(n / layers)
                x1, z1 = line((n + 1) / layers + 0.05)
                lift = 0.05 * (layers - n)
                reach = depth + 0.03 * n
                a, b = cx + sign * x0, cx + sign * x1
                top = [(a, -reach, z0 + lift), (a, reach, z0 + lift), (b, reach, z1 + lift - 0.03), (b, -reach, z1 + lift - 0.03)]
                under = [(x, y, z - 0.09) for x, y, z in top]
                faces = [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7)]  # the carved boards hide both ends
                if sign > 0:
                    faces = [tuple(reversed(face)) for face in faces]
                gate.add(top + under, faces, [straw_dark, straw_dark, straw, straw] * 2)
                # A ragged straw edge.
                teeth = 5 if n == layers - 1 else 0
                for k in range(teeth):
                    y0 = -reach + 2 * reach * k / teeth
                    y1 = -reach + 2 * reach * (k + 1) / teeth
                    z = z1 + lift - 0.10
                    gate.add([(b, y0, z), (b, y1, z), (b + sign * 0.03, (y0 + y1) / 2, z - 0.13)], [(0, 1, 2), (2, 1, 0)], straw_dark)
        gate.box((cx - 0.05, -depth - 0.02, peak + 0.10), (cx + 0.05, depth + 0.02, peak + 0.21), ridge)
        # Carved boards on both gable ends, rising to a point and curling up at the eave.
        for y in (-depth - 0.07, depth + 0.03):
            for sign in (-1, 1):
                mx, mz = line(0.5)
                ex, ez = line(1.0)
                shape = [(0, peak + finial), (0.05, peak + 0.16), (mx + 0.05, mz + 0.18), (ex + 0.16, ez + 0.24), (ex + 0.04, ez - 0.02), (mx - 0.04, mz + 0.02), (0, peak - 0.10)]
                outline = [(cx + sign * x, z) for x, z in shape]
                gate.prism(outline if sign > 0 else outline[::-1], y, y + 0.04, wood)

    for x in (-0.86, 0.86):
        for y in (-0.34, 0.34):
            gate.tube([(x, y, -0.05), (x, y, 2.34)], [0.085, 0.07], 6, [dark, wood], caps=False)
        gate.box((x - 0.05, -0.44, 2.28), (x + 0.05, 0.44, 2.40), dark)
    for y in (-0.34, 0.34):
        gate.box((-1.12, y - 0.05, 2.20), (1.12, y + 0.05, 2.32), pale)
    for sign in (-1, 1):
        for y in (-0.26, 0.26):
            gate.tube([(sign * 1.56, y, -0.05), (sign * 1.56, y, 1.66)], [0.06, 0.05], 5, [dark, wood], caps=False)
        low, high = sorted((sign * 0.92, sign * 1.54))
        gate.box((low, -0.02, 0.36), (high, 0.02, 0.92), wood)
        gate.box((low, -0.05, 0.92), (high, 0.05, 0.99), pale)
    roof(0, 2.36, 3.45, 1.16, 0.56, 3, 0.62)
    for sign in (-1, 1):
        roof(sign * 1.40, 1.68, 2.22, 0.46, 0.44, 2, 0.34)

    # Cloth flags and two paper lanterns, hung on both sides of the walkway.
    cloths = [0x5E8FB0, 0x4F8A5B, 0xB0524E, 0xD2B04C, 0x5E8FB0, 0xB0524E]
    for i, cloth in enumerate(cloths):
        x = -0.65 + i * 0.26
        sag = 0.11 * (1 - (x / 0.8) ** 2)
        z = 2.18 - sag
        points = [(x - 0.09, -0.40, z), (x + 0.09, -0.40, z), (x + 0.075, -0.41, z - 0.24), (x - 0.08, -0.41, z - 0.20)]
        gate.add(points, [(0, 3, 2, 1), (0, 1, 2, 3)], cloth)
    for x in (-1.06, 1.06):
        y = -0.52
        gate.box((x - 0.012, y - 0.012, 1.98), (x + 0.012, y + 0.012, 2.26), dark)
        gate.box((x - 0.02, y, 2.22), (x + 0.02, -0.34, 2.26), dark)
        glow.tube([(x, y, 1.62), (x, y, 1.72), (x, y, 1.90), (x, y, 2.00)], [0.07, 0.13, 0.13, 0.07], 7, 0xFFC36B)
    gate.build("gate", material("gate", white))
    glow.build("lamps", material("lantern", (1.0, 0.36, 0.08, 1), emit=1.0))


def fern():
    leaf = material("leaf", PALETTE["leaf"])
    for i in range(5):
        angle = i * math.tau / 5
        blade = cone("blade", (math.cos(angle) * 0.18, math.sin(angle) * 0.18, 0.28), 0.08, 0.55, leaf, 4)
        blade.rotation_euler = (math.radians(28), 0, angle)
    join_selected("fern")


def wayfinder():
    skin = material("skin", PALETTE["skin"])
    cloth = material("cloth", PALETTE["cloth"])
    scarf = material("scarf", PALETTE["scarf"])
    parts = [
        cube("Body", (0, 0, 0.98), (0.34, 0.22, 0.5), cloth),
        ico("Head", (0, 0, 1.46), 0.17, skin, 1),
        cube("Scarf", (0, 0, 1.24), (0.4, 0.26, 0.1), scarf),
        cube("ArmL", (-0.26, 0, 0.96), (0.09, 0.09, 0.48), cloth),
        cube("ArmR", (0.26, 0, 0.96), (0.09, 0.09, 0.48), cloth),
        cube("LegL", (-0.09, 0, 0.38), (0.1, 0.1, 0.68), cloth),
        cube("LegR", (0.09, 0, 0.38), (0.1, 0.1, 0.68), cloth),
    ]
    for part in parts:
        part.select_set(True)
    # Keep parts separate so the app can swing arms and legs.
    bpy.ops.object.select_all(action="DESELECT")


BUILDERS = [
    ("palm", palm),
    ("bamboo-hut", bamboo_hut),
    ("lantern", lantern),
    ("longtail-boat", longtail),
    ("fire-circle", fire_circle),
    ("bench", bench),
    ("flower", flower),
    ("rock", rock),
    ("dock", dock),
    ("crystal", crystal),
    ("shared-table", shared_table),
    ("path-stone", path_stone),
    ("welcome-arch", welcome_arch),
    ("fern", fern),
    ("wayfinder", wayfinder),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    bpy.context.scene.cursor.location = Vector((0, 0, 0))
    report = []
    # Name pieces after "--" to rebuild only those, for example: -- palm welcome-arch
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name, builder in BUILDERS:
        if only and name not in only:
            continue
        clear()
        builder()
        report.append((name, export(name)))
    over = [item for item in report if item[1] > 800]
    if over:
        raise SystemExit(f"asset over triangle budget: {over}")


if __name__ == "__main__":
    main()
