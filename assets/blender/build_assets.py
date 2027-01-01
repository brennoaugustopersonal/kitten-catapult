import bpy
import math
import os
from mathutils import Vector

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
EXPORT_DIR = os.path.join(ROOT_DIR, 'assets', 'export')
os.makedirs(EXPORT_DIR, exist_ok=True)


def clean_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def material(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, alpha)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (*color, alpha)
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Alpha'].default_value = alpha
        if emission and 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
            bsdf.inputs['Emission Strength'].default_value = 1.4
    if alpha < 1.0:
        mat.surface_render_method = 'DITHERED'
    return mat


MAT = {}


def setup_materials():
    defs = {
        'wood': ((0.43, 0.20, 0.09), {}),
        'wood_light': ((0.70, 0.39, 0.16), {}),
        'rope': ((0.72, 0.54, 0.29), {}),
        'stone': ((0.48, 0.52, 0.58), {}),
        'glass': ((0.58, 0.86, 1.0), {'alpha': 0.42, 'roughness': 0.22}),
        'ice': ((0.48, 0.82, 1.0), {'alpha': 0.62, 'roughness': 0.28}),
        'barrel_red': ((0.62, 0.11, 0.08), {}),
        'metal': ((0.20, 0.22, 0.26), {'metallic': 0.2}),
        'leaf': ((0.20, 0.58, 0.24), {}),
        'leaf_light': ((0.36, 0.72, 0.31), {}),
        'trunk': ((0.34, 0.17, 0.08), {}),
        'flower_pink': ((1.0, 0.28, 0.57), {}),
        'flower_yellow': ((1.0, 0.76, 0.18), {}),
        'cloud': ((0.95, 0.97, 1.0), {}),
        'rock': ((0.42, 0.47, 0.47), {}),
        'ginger': ((0.96, 0.42, 0.12), {}),
        'ginger_cream': ((1.0, 0.73, 0.42), {}),
        'snowy': ((0.92, 0.96, 1.0), {}),
        'snowy_shadow': ((0.62, 0.78, 0.92), {}),
        'shadowcat': ((0.20, 0.19, 0.28), {}),
        'shadowcat_light': ((0.39, 0.35, 0.52), {}),
        'mouse_gray': ((0.55, 0.57, 0.62), {}),
        'mouse_light': ((0.78, 0.76, 0.72), {}),
        'king_purple': ((0.34, 0.19, 0.48), {}),
        'gold': ((1.0, 0.68, 0.08), {'metallic': 0.25, 'roughness': 0.35}),
        'eye': ((0.025, 0.02, 0.035), {'roughness': 0.22}),
        'eye_white': ((1.0, 1.0, 1.0), {'roughness': 0.25}),
        'nose': ((1.0, 0.22, 0.43), {}),
        'chroma_pink': ((1.0, 0.05, 0.48), {'emission': (1.0, 0.05, 0.48)}),
        'chroma_cyan': ((0.02, 0.85, 1.0), {'emission': (0.02, 0.85, 1.0)}),
        'chroma_yellow': ((1.0, 0.72, 0.02), {'emission': (1.0, 0.72, 0.02)}),
    }
    for name, (color, kwargs) in defs.items():
        MAT[name] = material(name, color, **kwargs)


def root_empty(name):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    root.empty_display_type = 'PLAIN_AXES'
    return root


def finish(obj, name, loc, mat, parent):
    obj.name = name
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def sphere(name, loc, scale, mat, parent, segments=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.scale = scale
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def ico(name, loc, scale, mat, parent, subdivisions=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.scale = scale
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def cube(name, loc, scale, mat, parent, bevel=0.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.scale = scale
    obj.rotation_euler = rot
    if bevel:
        mod = obj.modifiers.new('soft toy edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    return obj


def cyl(name, loc, radius, depth, mat, parent, vertices=12, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.rotation_euler = rot
    if bevel:
        mod = obj.modifiers.new('soft edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    return obj


def cone(name, loc, radius, depth, mat, parent, vertices=12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=0, depth=depth, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.rotation_euler = rot
    return obj


def torus(name, loc, major, minor, mat, parent, rot=(0, 0, 0), major_segments=12, minor_segments=4):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=major_segments,
                                    minor_segments=minor_segments, location=(0, 0, 0))
    obj = bpy.context.object
    finish(obj, name, loc, mat, parent)
    obj.rotation_euler = rot
    return obj


def cylinder_between(name, a, b, radius, mat, parent, vertices=10):
    a, b = Vector(a), Vector(b)
    mid = (a + b) * 0.5
    vec = b - a
    obj = cyl(name, mid, radius, vec.length, mat, parent, vertices=vertices)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = vec.to_track_quat('Z', 'Y')
    return obj


def join_static(root, name='merged'):
    children = [obj for obj in root.children if obj.type == 'MESH']
    if not children:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for obj in children:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except RuntimeError:
                pass
    bpy.ops.object.select_all(action='DESELECT')
    for obj in children:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = children[0]
    bpy.ops.object.join()
    children[0].name = name
    children[0].parent = root


def export_scene(name):
    filepath = os.path.join(EXPORT_DIR, name + '.glb')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
    )
    print('EXPORTED', filepath)


def build_cat(asset_id, body_key, accent_key):
    clean_scene()
    root = root_empty(asset_id)
    body = sphere('body', (0, 0, 0.56), (0.48, 0.40, 0.43), MAT[body_key], root, 8, 4)
    sphere('belly', (0, -0.31, 0.48), (0.28, 0.12, 0.25), MAT[accent_key], root, 8, 4)
    sphere('head', (0, -0.36, 0.88), (0.39, 0.31, 0.34), MAT[body_key], root, 8, 4)
    cone('ear_l', (-0.22, -0.36, 1.17), 0.15, 0.32, MAT[body_key], root, vertices=4, rot=(0.12, 0.0, -0.12))
    cone('ear_r', (0.22, -0.36, 1.17), 0.15, 0.32, MAT[body_key], root, vertices=4, rot=(0.12, 0.0, 0.12))
    cone('ear_inner_l', (-0.22, -0.395, 1.16), 0.075, 0.17, MAT['nose'], root, vertices=4, rot=(0.12, 0.0, -0.12))
    cone('ear_inner_r', (0.22, -0.395, 1.16), 0.075, 0.17, MAT['nose'], root, vertices=4, rot=(0.12, 0.0, 0.12))
    sphere('eye_white_l', (-0.15, -0.635, 0.94), (0.095, 0.035, 0.105), MAT['eye_white'], root, 8, 4)
    sphere('eye_white_r', (0.15, -0.635, 0.94), (0.095, 0.035, 0.105), MAT['eye_white'], root, 8, 4)
    sphere('eye_l', (-0.15, -0.665, 0.94), (0.045, 0.020, 0.055), MAT['eye'], root, 8, 4)
    sphere('eye_r', (0.15, -0.665, 0.94), (0.045, 0.020, 0.055), MAT['eye'], root, 8, 4)
    sphere('nose', (0, -0.68, 0.82), (0.055, 0.025, 0.038), MAT['nose'], root, 8, 4)
    sphere('cheek_l', (-0.16, -0.635, 0.80), (0.065, 0.020, 0.035), MAT[accent_key], root, 8, 4)
    sphere('cheek_r', (0.16, -0.635, 0.80), (0.065, 0.020, 0.035), MAT[accent_key], root, 8, 4)
    for i, x in enumerate((-0.26, 0.26)):
        sphere('paw_front_' + ('l' if x < 0 else 'r'), (x, -0.28, 0.18), (0.14, 0.15, 0.11), MAT[accent_key], root, 8, 4)
        sphere('paw_back_' + ('l' if x < 0 else 'r'), (x, 0.18, 0.18), (0.14, 0.15, 0.11), MAT[body_key], root, 8, 4)
    cylinder_between('tail_base', (0.22, 0.28, 0.48), (0.36, 0.50, 0.70), 0.085, MAT[body_key], root)
    cylinder_between('tail_mid', (0.36, 0.50, 0.70), (0.28, 0.56, 0.98), 0.075, MAT[body_key], root)
    sphere('tail_tip', (0.28, 0.56, 1.02), (0.11, 0.10, 0.12), MAT[accent_key], root, 8, 4)
    export_scene(asset_id)


def build_mouse(asset_id='mouse', king=False):
    clean_scene()
    root = root_empty(asset_id)
    body_mat = MAT['king_purple'] if king else MAT['mouse_gray']
    light_mat = MAT['mouse_light']
    scale = 1.18 if king else 1.0
    sphere('body', (0, 0, 0.35 * scale), (0.34 * scale, 0.29 * scale, 0.31 * scale), body_mat, root, 8, 4)
    sphere('head', (0, -0.24 * scale, 0.57 * scale), (0.28 * scale, 0.24 * scale, 0.25 * scale), body_mat, root, 8, 4)
    sphere('snout', (0, -0.45 * scale, 0.52 * scale), (0.13 * scale, 0.12 * scale, 0.10 * scale), light_mat, root, 8, 4)
    sphere('nose', (0, -0.56 * scale, 0.54 * scale), (0.045 * scale, 0.03 * scale, 0.04 * scale), MAT['nose'], root, 8, 4)
    sphere('ear_l', (-0.20 * scale, -0.20 * scale, 0.82 * scale), (0.14 * scale, 0.05 * scale, 0.18 * scale), body_mat, root, 8, 4)
    sphere('ear_r', (0.20 * scale, -0.20 * scale, 0.82 * scale), (0.14 * scale, 0.05 * scale, 0.18 * scale), body_mat, root, 8, 4)
    sphere('ear_inner_l', (-0.20 * scale, -0.235 * scale, 0.82 * scale), (0.08 * scale, 0.02 * scale, 0.11 * scale), MAT['nose'], root, 8, 4)
    sphere('ear_inner_r', (0.20 * scale, -0.235 * scale, 0.82 * scale), (0.08 * scale, 0.02 * scale, 0.11 * scale), MAT['nose'], root, 8, 4)
    sphere('eye_l', (-0.10 * scale, -0.45 * scale, 0.64 * scale), (0.038 * scale, 0.02 * scale, 0.045 * scale), MAT['eye'], root, 8, 4)
    sphere('eye_r', (0.10 * scale, -0.45 * scale, 0.64 * scale), (0.038 * scale, 0.02 * scale, 0.045 * scale), MAT['eye'], root, 8, 4)
    cylinder_between('tail', (0, 0.26 * scale, 0.28 * scale), (0.18 * scale, 0.55 * scale, 0.18 * scale), 0.035 * scale, MAT['nose'], root, vertices=8)
    sphere('paw_l', (-0.17 * scale, -0.20 * scale, 0.11 * scale), (0.08 * scale, 0.08 * scale, 0.055 * scale), light_mat, root, 8, 4)
    sphere('paw_r', (0.17 * scale, -0.20 * scale, 0.11 * scale), (0.08 * scale, 0.08 * scale, 0.055 * scale), light_mat, root, 8, 4)
    if king:
        cyl('crown_base', (0, -0.20 * scale, 1.02 * scale), 0.18, 0.10, MAT['gold'], root, vertices=8)
        for i in range(5):
            ang = i / 5 * math.tau
            cone('crown_spike_' + str(i), (math.cos(ang) * 0.14, -0.20 * scale + math.sin(ang) * 0.05, 1.14 * scale), 0.055, 0.18, MAT['gold'], root, vertices=4)
    export_scene(asset_id)


def build_catapult():
    clean_scene()
    root = root_empty('catapult')
    cube('base_l', (-0.45, 0, 0.22), (0.10, 0.90, 0.10), MAT['wood'], root, bevel=0.035)
    cube('base_r', (0.45, 0, 0.22), (0.10, 0.90, 0.10), MAT['wood'], root, bevel=0.035)
    cube('axle', (0, -0.05, 0.52), (0.55, 0.08, 0.08), MAT['wood_light'], root, bevel=0.025)
    cube('brace_l', (-0.34, 0.04, 0.40), (0.08, 0.65, 0.08), MAT['wood'], root, bevel=0.025, rot=(0.0, 0.0, -0.35))
    cube('brace_r', (0.34, 0.04, 0.40), (0.08, 0.65, 0.08), MAT['wood'], root, bevel=0.025, rot=(0.0, 0.0, 0.35))
    cyl('wheel_fl', (-0.55, -0.55, 0.20), 0.20, 0.12, MAT['wood_light'], root, vertices=12, rot=(0, math.pi / 2, 0), bevel=0.02)
    cyl('wheel_fr', (0.55, -0.55, 0.20), 0.20, 0.12, MAT['wood_light'], root, vertices=12, rot=(0, math.pi / 2, 0), bevel=0.02)
    cyl('wheel_bl', (-0.55, 0.55, 0.20), 0.20, 0.12, MAT['wood_light'], root, vertices=12, rot=(0, math.pi / 2, 0), bevel=0.02)
    cyl('wheel_br', (0.55, 0.55, 0.20), 0.20, 0.12, MAT['wood_light'], root, vertices=12, rot=(0, math.pi / 2, 0), bevel=0.02)
    cube('arm', (0, -0.30, 0.76), (0.12, 0.92, 0.11), MAT['wood_light'], root, bevel=0.04, rot=(math.radians(28), 0, 0))
    sphere('cup', (0, -1.04, 1.08), (0.28, 0.24, 0.14), MAT['wood'], root, 8, 4)
    cylinder_between('rope_l', (-0.42, -0.28, 0.50), (-0.09, -0.96, 1.03), 0.025, MAT['rope'], root, vertices=8)
    cylinder_between('rope_r', (0.42, -0.28, 0.50), (0.09, -0.96, 1.03), 0.025, MAT['rope'], root, vertices=8)
    export_scene('catapult')


def build_block(asset_id, mat_key, scale=(0.42, 0.42, 0.42), cylinder_shape=False, alpha=False):
    clean_scene()
    root = root_empty(asset_id)
    if cylinder_shape:
        cyl('body', (0, 0, 0.43), scale[0], scale[2] * 2, MAT[mat_key], root, vertices=14, bevel=0.025)
        torus('band_low', (0, 0, 0.22), scale[0] * 0.98, 0.025, MAT['metal'], root)
        torus('band_high', (0, 0, 0.66), scale[0] * 0.98, 0.025, MAT['metal'], root)
    else:
        cube('body', (0, 0, scale[2]), scale, MAT[mat_key], root, bevel=0.045)
    export_scene(asset_id)


def build_yarn():
    clean_scene()
    root = root_empty('yarn_ball')
    sphere('core', (0, 0, 0.32), (0.32, 0.32, 0.32), MAT['chroma_pink'], root, 8, 4)
    torus('thread_a', (0, 0, 0.32), 0.28, 0.025, MAT['chroma_cyan'], root, rot=(0.7, 0.2, 0.0))
    torus('thread_b', (0, 0, 0.32), 0.27, 0.022, MAT['chroma_yellow'], root, rot=(0.1, 0.9, 0.35))
    cylinder_between('loose_thread', (0.24, 0.0, 0.22), (0.65, 0.18, 0.10), 0.022, MAT['chroma_pink'], root, vertices=8)
    join_static(root, 'yarn_static')
    export_scene('yarn_ball')


def build_tree():
    clean_scene()
    root = root_empty('tree')
    cyl('trunk', (0, 0, 0.55), 0.13, 1.1, MAT['trunk'], root, vertices=8, bevel=0.02)
    sphere('leaf_low', (0, 0, 1.30), (0.62, 0.56, 0.48), MAT['leaf'], root, 8, 4)
    sphere('leaf_high', (0.05, -0.02, 1.72), (0.45, 0.40, 0.38), MAT['leaf_light'], root, 8, 4)
    sphere('apple_a', (-0.28, -0.30, 1.35), (0.07, 0.07, 0.07), MAT['flower_pink'], root, 8, 4)
    sphere('apple_b', (0.27, -0.20, 1.52), (0.06, 0.06, 0.06), MAT['flower_yellow'], root, 8, 4)
    join_static(root, 'tree_static')
    export_scene('tree')


def build_flower():
    clean_scene()
    root = root_empty('flower')
    cyl('stem', (0, 0, 0.18), 0.018, 0.36, MAT['leaf'], root, vertices=6)
    for i in range(5):
        ang = i / 5 * math.tau
        ico('petal_' + str(i), (math.cos(ang) * 0.07, math.sin(ang) * 0.07, 0.39), (0.055, 0.035, 0.035), MAT['flower_pink'], root, subdivisions=1)
    ico('center', (0, 0, 0.40), (0.045, 0.045, 0.04), MAT['flower_yellow'], root, subdivisions=1)
    join_static(root, 'flower_static')
    export_scene('flower')


def build_cloud():
    clean_scene()
    root = root_empty('cloud')
    sphere('puff_a', (-0.28, 0, 0), (0.38, 0.24, 0.22), MAT['cloud'], root, 8, 4)
    sphere('puff_b', (0.05, 0, 0.12), (0.45, 0.28, 0.28), MAT['cloud'], root, 8, 4)
    sphere('puff_c', (0.38, 0, -0.01), (0.32, 0.22, 0.20), MAT['cloud'], root, 8, 4)
    join_static(root, 'cloud_static')
    export_scene('cloud')


def build_fence():
    clean_scene()
    root = root_empty('fence')
    cube('post_l', (-0.55, 0, 0.42), (0.08, 0.08, 0.42), MAT['wood_light'], root, bevel=0.025)
    cube('post_r', (0.55, 0, 0.42), (0.08, 0.08, 0.42), MAT['wood_light'], root, bevel=0.025)
    cube('rail_top', (0, 0, 0.62), (0.66, 0.055, 0.055), MAT['wood'], root, bevel=0.018)
    cube('rail_low', (0, 0, 0.34), (0.66, 0.055, 0.055), MAT['wood'], root, bevel=0.018)
    join_static(root, 'fence_static')
    export_scene('fence')


def build_rock():
    clean_scene()
    root = root_empty('rock')
    ico('body', (0, 0, 0.22), (0.45, 0.34, 0.25), MAT['rock'], root, subdivisions=1)
    export_scene('rock')


def build_all():
    setup_materials()
    build_cat('cat_ginger', 'ginger', 'ginger_cream')
    build_cat('cat_snowy', 'snowy', 'snowy_shadow')
    build_cat('cat_shadow', 'shadowcat', 'shadowcat_light')
    build_mouse('mouse', king=False)
    build_mouse('king_mouse', king=True)
    build_catapult()
    build_block('block_wood', 'wood_light')
    build_block('block_stone', 'stone')
    build_block('block_glass', 'glass')
    build_block('block_ice', 'ice')
    build_block('barrel', 'barrel_red', scale=(0.30, 0.30, 0.35), cylinder_shape=True)
    build_yarn()
    build_tree()
    build_flower()
    build_cloud()
    build_fence()
    build_rock()


if __name__ == '__main__':
    build_all()
