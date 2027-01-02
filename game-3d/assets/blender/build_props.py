from math import cos, sin, tau

from kitten_common import Mesh, SPEC, armature, empty, export, material, pose, reset, stash


def chroma_yarn():
    reset()
    spec = SPEC["assets"]["chromaYarn"]
    name = spec["root"]
    magenta, cyan, yellow = [material(color, spec["palette"][color], emission=1.15) for color in ("magenta", "cyan", "yellow")]
    rig = armature(name, [
        ("root", None, (0, 0, 0), (0, 0, 0.18)),
        ("ball", "root", (0, 0, 0.355), (0, 0, 0.68)),
        ("loop_a", "root", (0.04, -0.06, 0.65), (0.04, -0.06, 0.91)),
        ("loop_b", "root", (-0.06, 0.02, 0.62), (-0.06, 0.02, 0.88)),
    ])
    mesh = Mesh()
    mesh.ellipsoid((0, 0, 0.355), (0.349, 0.349, 0.355), magenta, "ball", 12, 5)
    for index, (height, radius, dye) in enumerate(((0.17, 0.308, yellow), (0.343, 0.354, cyan), (0.513, 0.317, yellow))):
        points = [(radius*cos(t), radius*sin(t), height + (0.026+0.009*index)*sin(t+index))
                  for t in angles(8)]
        mesh.tube(points, [0.040]*8, dye, ["ball"]*8, 3, True)
    points = [(0.43*cos(t), -0.12 + 0.13*sin(t), 0.57 + 0.20*sin(t)) for t in angles(10)]
    mesh.tube(points, [0.022]*10, cyan, ["loop_a"]*10, 3, True)
    points = [(-0.13 + 0.14*cos(t), 0.35*cos(t), 0.545 + 0.22*sin(t)) for t in angles(10)]
    mesh.tube(points, [0.021]*10, magenta, ["loop_b"]*10, 3, True)
    mesh.object(f"{name}_lod0", rig, skin=True)
    stash(rig, "idle", [(1, {}), (16, {"ball": pose((0, 0, 17), (0, 0, 0.068)),
                                     "loop_a": pose((12, 0, -24), (0, 0, 0.11)),
                                     "loop_b": pose((-17, 0, 19), (0, 0, 0.074))}),
                         (31, {"ball": pose((0, 0, -12), (0, 0, 0.037)),
                               "loop_a": pose((-9, 0, 18), (0, 0, 0.06)),
                               "loop_b": pose((12, 0, -20), (0, 0, 0.11))}), (46, {})])
    export("chromaYarn")


def angles(count):
    return [tau*i/count for i in range(count)]


def environment():
    reset()
    spec = SPEC["assets"]["openWorldProps"]
    mats = {key: material(key, value) for key, value in spec["palette"].items()}
    root = empty(spec["root"])

    round_tree = Mesh()
    round_tree.tube([(0, 0, 0), (0, 0, 0.44), (0.04, 0, 0.93)], [0.16, 0.115, 0.078], mats["bark"], sides=7)
    round_tree.ellipsoid((0, 0, 1.11), (0.46, 0.38, 0.46), mats["sage"], sides=9, rings=5)
    round_tree.ellipsoid((-0.25, 0.06, 1.3), (0.30, 0.27, 0.32), mats["mint"], sides=8, rings=5)
    round_tree.ellipsoid((0.30, -0.036, 1.18), (0.32, 0.26, 0.31), mats["leaves"], sides=8, rings=5)
    round_tree.object("prop_tree_round", root)

    pine = Mesh()
    pine.tube([(0, 0, 0), (0, 0, 0.92)], [0.137, 0.085], mats["bark"], sides=8)
    for base, radius, key in ((0.4, 0.46, "leaves"), (0.72, 0.37, "sage"), (1.0, 0.27, "mint")):
        pine.tube([(0, 0, base), (0, 0, base+0.084), (0, 0, base+0.47)], [radius*0.83, radius, 0.03],
                  mats[key], sides=9, smooth=False)
    pine.object("prop_tree_pine", root)

    fence = Mesh()
    for x in (-0.67, 0.67):
        fence.box((x, 0, 0.39), (0.16, 0.17, 0.78), 0.034, mats["bark"], edge=mats["tan"])
    for z in (0.29, 0.56):
        fence.box((0, -0.012, z), (1.44, 0.11, 0.13), 0.025, mats["tan"])
    fence.object("prop_fence", root)

    bush = Mesh()
    for x, y, z, size, key in ((-0.26, 0, 0.23, 0.23, "leaves"), (0.02, 0, 0.34, 0.34, "sage"), (0.29, 0.04, 0.21, 0.21, "mint")):
        bush.ellipsoid((x, y, z), (size*1.25, size, size), mats[key], sides=8, rings=5)
    bush.object("prop_bush", root)

    rock = Mesh()
    rock.ellipsoid((0, 0, 0.19), (0.42, 0.33, 0.19), mats["stone"], sides=10, rings=5, smooth=False)
    rock.ellipsoid((0.30, -0.03, 0.093), (0.21, 0.17, 0.093), mats["shade"], sides=7, rings=4, smooth=False)
    rock.object("prop_rock", root)

    flower = Mesh()
    flower.tube([(0, 0, 0), (0, 0, 0.16), (0.02, 0.009, 0.34)], [0.033, 0.023, 0.017], mats["leaves"], sides=6)
    flower.ellipsoid((0.02, -0.018, 0.34), (0.062, 0.027, 0.061), mats["pollen"], sides=8, rings=4)
    flower.ellipsoid((-0.059, 0, 0.14), (0.077, 0.027, 0.035), mats["sage"], sides=7, rings=4, tilt=28)
    for t in angles(5):
        flower.ellipsoid((0.02 + 0.083*cos(t), 0, 0.34 + 0.083*sin(t)), (0.047, 0.027, 0.050),
                         mats["petals"], sides=7, rings=4, tilt=0)
    flower.object("prop_flower", root)
    export("openWorldProps")


def build():
    chroma_yarn()
    environment()
