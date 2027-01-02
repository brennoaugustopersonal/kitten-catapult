import json
from math import cos, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

PROJECT = Path(__file__).resolve().parents[2]
SPEC = json.loads((PROJECT / "assets/spec.json").read_text())


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.render.fps = SPEC["fps"]
    scene.render.fps_base = 1


def material(name, color, roughness=0.76, metallic=0, emission=0):
    def linear(n):
        return n / 12.92 if n <= 0.04045 else ((n + 0.055) / 1.055) ** 2.4

    rgba = tuple(linear(int(color[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.materials = []
        self.weights = []
        self.uvs = []

    def vertex(self, xyz, weight, uv=(0, 0)):
        self.vertices.append(xyz)
        self.weights.append({weight: 1.0} if isinstance(weight, str) else weight)
        self.uvs.append(uv)
        return len(self.vertices) - 1

    def face(self, indices, mat, smooth=True):
        if mat not in self.materials:
            self.materials.append(mat)
        self.faces.append((indices, self.materials.index(mat), smooth))

    def ellipsoid(self, center, size, mat, weight=None, sides=10, rings=6, tilt=0, smooth=True):
        x, y, z = center
        sx, sy, sz = size
        a = radians(tilt)
        def point(dx, dy, dz, uv):
            return self.vertex((x + dx * cos(a) + dz * sin(a), y + dy, z - dx * sin(a) + dz * cos(a)), weight, uv)

        top = point(0, 0, sz, (0.5, 1))
        rows = []
        for j in range(1, rings):
            pitch = tau * j / (2 * rings)
            rows.append([
                point(sx * sin(pitch) * cos(tau * i / sides), sy * sin(pitch) * sin(tau * i / sides),
                      sz * cos(pitch), (i / sides, 1 - j / rings)) for i in range(sides)
            ])
        bottom = point(0, 0, -sz, (0.5, 0))
        for i in range(sides):
            k = (i + 1) % sides
            self.face((top, rows[0][i], rows[0][k]), mat, smooth)
            for a, b in zip(rows, rows[1:]):
                self.face((a[i], b[i], b[k], a[k]), mat, smooth)
            self.face((bottom, rows[-1][k], rows[-1][i]), mat, smooth)

    def tube(self, points, radii, mats, weights=None, sides=8, closed=False, smooth=True):
        points = list(map(Vector, points))
        if weights is None:
            weights = [None] * len(points)
        rows = []
        for j, (point, radius, weight) in enumerate(zip(points, radii, weights, strict=True)):
            prev = points[(j - 1) % len(points)] if closed or j else point
            following = points[(j + 1) % len(points)] if closed or j + 1 < len(points) else point
            tangent = (following - prev).normalized()
            axis = Vector((0, 1, 0)) if abs(tangent.y) < 0.93 else Vector((1, 0, 0))
            u = tangent.cross(axis).normalized()
            v = tangent.cross(u)
            rows.append([
                self.vertex(point + radius * (cos(tau * i / sides) * u + sin(tau * i / sides) * v),
                            weight, (i / sides, j / (len(points) - 1))) for i in range(sides)
            ])
        count = len(rows) if closed else len(rows) - 1
        for j in range(count):
            a, b = rows[j], rows[(j + 1) % len(rows)]
            mat = mats[j] if isinstance(mats, (list, tuple)) else mats
            for i in range(sides):
                k = (i + 1) % sides
                self.face((a[i], a[k], b[k], b[i]), mat, smooth)
        if not closed:
            self.face(tuple(reversed(rows[0])), mats[0] if isinstance(mats, (tuple, list)) else mats, False)
            self.face(tuple(rows[-1]), mats[-1] if isinstance(mats, (tuple, list)) else mats, False)

    def box(self, center, size, bevel, mat, weight=None, edge=None):
        x, y, z = center
        sx, sy, sz = (n / 2 for n in size)
        rows = []
        for j, (level, inset) in enumerate(((-sz, bevel), (-sz + bevel, 0), (sz - bevel, 0), (sz, bevel))):
            a, b, c = sx - inset, sy - inset, bevel * 0.5
            coords = ((a, b-c), (a-c, b), (-a+c, b), (-a, b-c), (-a, -b+c),
                      (-a+c, -b), (a-c, -b), (a, -b+c))
            rows.append([self.vertex((x+px, y+py, z+level), weight, (i/8, j/3)) for i, (px, py) in enumerate(coords)])
        self.face(tuple(reversed(rows[0])), mat, False)
        for j, (lower, upper) in enumerate(zip(rows, rows[1:])):
            for i in range(8):
                k = (i+1) % 8
                self.face((lower[i], lower[k], upper[k], upper[i]), (edge or mat) if j != 1 else mat, False)
        self.face(tuple(rows[-1]), mat, False)

    def object(self, name, parent=None, skin=False):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], [face for face, _, _ in self.faces])
        data.update()
        for mat in self.materials:
            data.materials.append(mat)
        uv = data.uv_layers.new(name="UVMap")
        for poly, (_, index, smooth) in zip(data.polygons, self.faces, strict=True):
            poly.material_index = index
            poly.use_smooth = smooth
            for loop_index in poly.loop_indices:
                uv.data[loop_index].uv = self.uvs[data.loops[loop_index].vertex_index]
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        if parent:
            obj.parent = parent
        if skin:
            groups = {bone.name: obj.vertex_groups.new(name=bone.name) for bone in parent.data.bones}
            for i, weights in enumerate(self.weights):
                assert weights and len(weights) <= SPEC["maxBoneInfluences"], (name, i, weights)
                assert abs(sum(weights.values()) - 1) < 1e-6, (name, i, weights)
                for bone, value in weights.items():
                    groups[bone].add([i], value, "REPLACE")
            mod = obj.modifiers.new("Toy skin", "ARMATURE")
            mod.object = parent
        return obj


def empty(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


def armature(name, bones):
    obj = bpy.data.objects.new(name, bpy.data.armatures.new(name))
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in bones:
        bone = obj.data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = obj.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def socket(rig, name, bone, location):
    obj = empty(name)
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = Matrix.Translation(location)


def pose(rot=(0, 0, 0), move=(0, 0, 0), scale=(1, 1, 1)):
    return tuple(map(radians, rot)), move, scale


REST = pose()


def stash(rig, name, keys):
    affected = sorted(set().union(*(changes.keys() for _, changes in keys)))
    rig.animation_data_create()
    for frame, changes in keys:
        for name_bone in affected:
            bone = rig.pose.bones[name_bone]
            bone.rotation_mode = "XYZ"
            rotation, translation, scale = changes.get(name_bone, REST)
            bone.rotation_euler = rotation
            bone.location = bone.bone.matrix_local.to_3x3().inverted() @ Vector(translation)
            bone.scale = scale
            for prop in ("rotation_euler", "location", "scale"):
                bone.keyframe_insert(prop, frame=frame, group=name_bone)
    action = rig.animation_data.action
    action.name = name
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, keys[0][0], action)
    track.mute = True
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()


def export(asset):
    spec = SPEC["assets"][asset]
    destination = PROJECT / SPEC["exportDirectory"] / spec["file"]
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.scene.frame_set(1)
    result = bpy.ops.export_scene.gltf(
        filepath=str(destination), export_format="GLB", export_yup=True, export_cameras=False, export_lights=False,
        export_animations=bool(spec["clips"]), export_animation_mode="NLA_TRACKS", export_anim_slide_to_zero=True,
    )
    if "FINISHED" not in result:
        raise RuntimeError(f"Could not export {destination}")
