"""Build the Koh Phangan low-poly kit and export Draco-compressed GLBs."""

import math
import os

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
    bpy.ops.object.transform_apply(scale=True)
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


def ico(name, loc, radius, mat, subdiv=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    return link(obj, mat)


def join_selected(name):
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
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
    )
    tris = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            tris += len(obj.data.loop_triangles)
    print(f"exported {name} tris={tris} bytes={os.path.getsize(path)}")
    return tris


def palm():
    trunk = material("trunk", PALETTE["trunk"])
    leaf = material("palm", PALETTE["palm"])
    dark = material("palm_dark", PALETTE["palm_dark"])
    cylinder("trunk", (0, 0, 1.5), 0.12, 3.0, trunk, 6)
    for i in range(6):
        angle = i * math.tau / 6
        frond = cone("frond", (math.cos(angle) * 0.7, math.sin(angle) * 0.7, 3.15), 0.18, 1.5, leaf if i % 2 == 0 else dark, 5)
        frond.rotation_euler = (math.radians(68), 0, angle)
    join_selected("palm")


def bamboo_hut():
    wall = material("bamboo", PALETTE["bamboo"])
    roof = material("thatch", PALETTE["thatch"])
    cube("hut", (0, 0, 0.7), (1.6, 1.3, 1.4), wall)
    cone("roof", (0, 0, 1.85), 1.35, 1.1, roof, 4)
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
    bpy.ops.object.transform_apply(scale=True)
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
    bpy.ops.object.transform_apply(scale=True)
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
    wood = material("wood", PALETTE["wood"])
    leaf = material("palm", PALETTE["palm"])
    cube("left", (-0.9, 0, 1.1), (0.16, 0.16, 2.2), wood)
    cube("right", (0.9, 0, 1.1), (0.16, 0.16, 2.2), wood)
    cube("beam", (0, 0, 2.25), (2.0, 0.16, 0.16), wood)
    cone("leaf", (0, 0, 2.5), 0.35, 0.4, leaf, 5)
    join_selected("welcome-arch")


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
        cube("Body", (0, 0, 0.95), (0.38, 0.24, 0.55), cloth),
        ico("Head", (0, 0, 1.42), 0.18, skin, 1),
        cube("Scarf", (0, 0, 1.22), (0.42, 0.28, 0.08), scarf),
        cube("ArmL", (-0.28, 0, 0.95), (0.1, 0.1, 0.46), cloth),
        cube("ArmR", (0.28, 0, 0.95), (0.1, 0.1, 0.46), cloth),
        cube("LegL", (-0.1, 0, 0.38), (0.12, 0.12, 0.7), cloth),
        cube("LegR", (0.1, 0, 0.38), (0.12, 0.12, 0.7), cloth),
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
    for name, builder in BUILDERS:
        clear()
        builder()
        report.append((name, export(name)))
    over = [item for item in report if item[1] > 800]
    if over:
        raise SystemExit(f"asset over triangle budget: {over}")


if __name__ == "__main__":
    main()
