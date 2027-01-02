import json
from math import isfinite
from pathlib import Path
import struct


PROJECT = Path(__file__).resolve().parents[2]
SPEC = json.loads((PROJECT / "assets/spec.json").read_text())
COMPONENTS = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
ARITIES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read_glb(path):
    raw = path.read_bytes()
    assert struct.unpack_from("<4sII", raw) == (b"glTF", 2, len(raw)), "Invalid GLB header"
    json_length, json_type = struct.unpack_from("<I4s", raw, 12)
    assert json_type == b"JSON" and json_length % 4 == 0, "Invalid JSON chunk"
    end = 20 + json_length
    document = json.loads(raw[20:end])
    binary_length, binary_type = struct.unpack_from("<I4s", raw, end)
    binary = raw[end + 8:]
    assert binary_type == b"BIN\0" and binary_length == len(binary) and binary_length % 4 == 0
    assert document["asset"]["version"] == "2.0"
    buffer, = document["buffers"]
    assert 0 <= len(binary) - buffer["byteLength"] < 4 and "uri" not in buffer
    assert not document.get("images"), "Expected solid-color materials with no external textures"
    assert not document.get("cameras"), "Camera should not be exported"
    return document, binary


def accessor(document, binary, i):
    info = document["accessors"][i]
    view = document["bufferViews"][info["bufferView"]]
    fmt = struct.Struct("<" + COMPONENTS[info["componentType"]] * ARITIES[info["type"]])
    stride = view.get("byteStride", fmt.size)
    first = info.get("byteOffset", 0)
    count = info["count"]
    size = first + (count - 1)*stride + fmt.size
    assert count > 0 and stride >= fmt.size and 0 <= first < size <= view["byteLength"]
    start = view.get("byteOffset", 0)
    assert view["buffer"] == 0 and start + view["byteLength"] <= len(binary)
    values = [fmt.unpack_from(binary, start + first + row*stride) for row in range(count)]
    assert all(isfinite(v) for row in values for v in row), f"Non-finite values in accessor {i}"
    return values


def validate(spec, path):
    document, binary = read_glb(path)
    data = [accessor(document, binary, index) for index in range(len(document["accessors"]))]
    nodes = document["nodes"]
    root, = document["scenes"][document.get("scene", 0)]["nodes"]
    assert nodes[root]["name"] == spec["root"], "Unexpected root"
    skins = document.get("skins", [])
    bone_names = spec.get("bones", [])
    assert len(skins) == bool(bone_names), "Missing/unexpected skin"
    joints = set()
    for skin in skins:
        joints.update(skin["joints"])
        assert len(data[skin["inverseBindMatrices"]]) == len(joints)
        assert sorted(nodes[i]["name"] for i in joints) == sorted(bone_names), "Wrong joints"
        for row in data[skin["inverseBindMatrices"]]:
            assert all(abs(sum(row[4*col + r]**2 for r in range(3))-1) < 1e-4 for col in range(3))
    assert set(spec["sockets"]) <= {node["name"] for node in nodes}, "Missing socket"
    assert all(all(abs(s-1) < 1e-5 for s in node.get("scale", (1, 1, 1))) for node in nodes), "Non-unit rest scale"
    assert all("matrix" not in node for node in nodes), "Expected decomposed transforms"
    expected_meshes = spec.get("meshes", [spec["root"] + "_lod0"])
    assert sorted(m["name"] for m in document["meshes"]) == sorted(expected_meshes), "Wrong mesh names"
    for node in nodes:
        if "mesh" in node:
            assert all(abs(t) < 1e-5 for t in node.get("translation", (0, 0, 0))), "Unapplied mesh translation"
            assert all(abs(a-b) < 1e-5 for a, b in zip(node.get("rotation", (0, 0, 0, 1)), (0, 0, 0, 1)))
            assert ("skin" in node) == bool(skins)

    triangles = {}
    for mesh in document["meshes"]:
        total = 0
        lowest, highest = float("inf"), float("-inf")
        for primitive in mesh["primitives"]:
            assert primitive.get("mode", 4) == 4, "Non-triangle primitive"
            attrs = primitive["attributes"]
            positions = data[attrs["POSITION"]]
            normals = data[attrs["NORMAL"]]
            assert len(data[attrs["TEXCOORD_0"]]) == len(normals) == len(positions), "Incomplete geometry"
            assert all(abs(sum(v*v for v in n)-1) < 1e-4 for n in normals)
            indices = [index for index, in data[primitive["indices"]]]
            assert len(indices) % 3 == 0 and 0 <= min(indices) <= max(indices) < len(positions)
            assert all(len(set(indices[i:i+3])) == 3 for i in range(0, len(indices), 3)), "Repeated triangle index"
            if skins:
                assert "JOINTS_1" not in attrs and "WEIGHTS_1" not in attrs, "Too many weight influences"
                assert len(data[attrs["JOINTS_0"]]) == len(data[attrs["WEIGHTS_0"]]) == len(positions)
                assert all(0 <= j < len(joints) for vec in data[attrs["JOINTS_0"]] for j in vec)
                assert all(all(w >= 0 for w in vec) and abs(sum(vec)-1) < 1e-4 for vec in data[attrs["WEIGHTS_0"]])
            elif "JOINTS_0" in attrs:
                raise AssertionError("Unskinned prop contains joint attributes")
            lowest = min(lowest, min(v[1] for v in positions))
            highest = max(highest, max(v[1] for v in positions))
            total += len(indices)//3
        assert abs(lowest) < 1e-5 and 0.20 <= highest <= 2.50, f"Invalid meter-scale ground bounds for {mesh['name']}"
        triangles[mesh["name"]] = total
    budget = spec["budget"]
    if "minTrianglesPerMesh" in budget:
        assert all(budget["minTrianglesPerMesh"] <= count <= budget["maxTrianglesPerMesh"] for count in triangles.values())
    else:
        assert budget["minTriangles"] <= sum(triangles.values()) <= budget["maxTriangles"]

    emissive_count = 0
    for mat in document["materials"]:
        pbr = mat["pbrMetallicRoughness"]
        assert 0.65 <= pbr.get("roughnessFactor", 1) <= 0.85
        is_metal = pbr.get("metallicFactor", 1) > 0
        assert not is_metal or (spec["root"], mat["name"]) in (("mouse_king", "crown"), ("mouse_guard", "helmet"))
        emissive_count += any(mat.get("emissiveFactor", (0, 0, 0)))
    assert emissive_count == (3 if spec["root"] == "chroma_yarn" else 0)

    clips = document.get("animations", [])
    names = [clip["name"] for clip in clips]
    assert names == spec["clips"], "Animation names/order do not match the contract"
    min_scale, max_scale = spec.get("animatedScaleRange", (0.80, 1.20))
    for clip in clips:
        moving = False
        for channel in clip["channels"]:
            target = channel["target"]
            assert target["node"] in joints and target["path"] in ("translation", "rotation", "scale")
            sampler = clip["samplers"][channel["sampler"]]
            times = [value for value, in data[sampler["input"]]]
            values = data[sampler["output"]]
            assert len(times) == len(values) and len(times) >= 2 and abs(times[0]) < 1e-5
            assert all(a < b for a, b in zip(times, times[1:]))
            assert all(abs(t*SPEC["fps"] - round(t*SPEC["fps"])) < 1e-4 for t in times), "Not on 30 fps timeline"
            if target["path"] == "scale":
                assert all(min_scale <= x <= max_scale for row in values for x in row), "Unexpected animated scale"
            if target["path"] == "rotation":
                assert all(abs(sum(x*x for x in row)-1) < 1e-4 for row in values), "Non-unit quaternion"
            moving |= any(abs(x-y) > 1e-5 for row in values[1:] for x, y in zip(row, values[0]))
        assert moving, f"Clip {clip['name']} has no movement"
    return triangles, len(skins), len(joints), names


if __name__ == "__main__":
    export = PROJECT / SPEC["exportDirectory"]
    assert {p.name for p in export.glob("*.glb")} == {a["file"] for a in SPEC["assets"].values()}
    print("| GLB | Meshes | Triangles | Skins | Bones | Animation clips |")
    print("| --- | ---: | ---: | ---: | ---: | --- |")
    for asset in SPEC["assets"].values():
        try:
            triangles, skins, joints, clips = validate(asset, export / asset["file"])
        except (AssertionError, KeyError, IndexError, ValueError, struct.error) as exc:
            raise RuntimeError(f"{asset['file']}: {exc}") from exc
        print(f"| {asset['file']} | {len(triangles)} | {sum(triangles.values())} | {skins} | {joints} | {', '.join(clips) or '—'} |")
        if len(triangles) > 1:
            print("\nProp triangles: " + ", ".join(f"{name} {count}" for name, count in sorted(triangles.items())))
