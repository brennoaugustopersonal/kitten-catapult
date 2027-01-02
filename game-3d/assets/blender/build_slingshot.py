from math import cos, sin, tau

from kitten_common import Mesh, SPEC, armature, export, material, pose, reset, socket, stash


def build():
    reset()
    spec = SPEC["assets"]["slingshot"]
    name = spec["root"]
    wood, edge, wrap, band = [material(key, spec["palette"][key]) for key in ("wood", "edge", "wrap", "band")]
    yarn_edge = material("woven_braid", "#77B2A3")
    paw_inlay = material("raised_amber_paw", "#E9AA69")
    pouch = material("stitch_leather", "#BE817A")
    stem = [(0, 0, .16), (-.03, -.005, .40), (-.061, .023, .63), (-.038, .046, .84), (0, .047, 1.03)]
    tips = {side: (sign*0.69, 0.02, 1.79) for side, sign in (("l", 1), ("r", -1))}
    pocket = (0, 0.24, 1.59)
    bones = [("root", None, (0, 0, 0), (0, 0, 0.25))]
    for side, sign in (("l", 1), ("r", -1)):
        bones.append((f"arm_{side}", "root", (sign*0.11, 0.04, 0.90), tips[side]))
    bones.append(("pouch", "root", pocket, (0, 0.24, 1.85)))
    rig = armature(name, bones)
    mesh = Mesh()
    mesh.box((0, 0, 0.095), (1.83, 1.23, 0.19), 0.068, wood, "root", edge)
    mesh.box((0, 0, 0.225), (1.37, 0.91, 0.16), 0.045, edge, "root", wood)
    mesh.box((0, 0.035, 0.34), (0.55, 0.55, 0.15), 0.032, wood, "root", edge)
    mesh.tube(stem, [.24,.20,.152,.152,.183], wood, ["root"]*5, 12)
    mesh.ellipsoid((0,.347,.306), (.121,.093,.027), paw_inlay, "root", 9, 4)
    for x, y in ((-.122,.258),(0,.228),(.122,.258)):
        mesh.ellipsoid((x,y,.304), (.045,.054,.022), paw_inlay, "root", 7, 3)
    for side, sign in (("l", 1), ("r", -1)):
        arm = f"arm_{side}"
        tip = tips[side]
        fork = [(sign*0.05, 0.039, 0.83), (sign*0.21, 0.051, 1.071),
                (sign*0.44, 0.05, 1.33), (sign*0.59, 0.031, 1.57), tip,
                (sign*0.70, 0.016, 1.88)]
        mesh.tube(fork, [0.17, 0.153, 0.126, 0.113, 0.108, 0.067], [wood, wood, wood, edge, wood],
                  ["root", {"root": 0.4, arm: 0.6}, arm, arm, arm, arm], 12)
        mesh.tube([(tip[0]-sign*0.044, 0.027, 1.66), (tip[0]-sign*0.018, 0.025, 1.716), tip,
                   (tip[0]+sign*0.006, 0.018, 1.826)],
                  [0.117, 0.124, 0.123, 0.105], [wrap, wrap, wrap], [arm]*4, 10)
        spiral = []
        for sample in range(23):
            t = sample / 22
            angle = t * tau * 3
            spiral.append((tip[0] + sign * ((t-.7)*.095 + .116*cos(angle)),
                           .025 + .12*sin(angle), 1.661 + t*.159 - .043*cos(angle)))
        mesh.tube(spiral, [.013]*len(spiral), yarn_edge, [arm]*len(spiral), 4)
        mesh.tube([(tip[0], 0.125, 1.75), (sign*0.46, 0.17, 1.68), (sign*0.24, 0.205, 1.61),
                   (sign*0.15, 0.233, 1.59)],
                  [0.041, 0.036, 0.036, 0.043], band,
                  [arm, {arm: 0.67, "pouch": 0.33}, {arm: 0.33, "pouch": 0.67}, "pouch"], 6)
        socket(rig, "socket_band_left" if side == "l" else "socket_band_right", arm, (tip[0], 0.125, 1.75))
    mesh.ellipsoid(pocket, (0.218, 0.059, 0.106), pouch, "pouch", 12, 6)
    mesh.ellipsoid((0, pocket[1] - 0.041, pocket[2]), (0.175, 0.027, 0.079), band, "pouch", 10, 4)
    mesh.object(f"{name}_lod0", rig, skin=True)
    socket(rig, "socket_pouch", "pouch", pocket)
    animate(rig)
    export("slingshot")


def animate(rig):
    drawn = {"arm_l": pose((-14, 0, -9)), "arm_r": pose((-15, 0, 10)),
             "pouch": pose((12, 0, 0), (0, 0.78, -0.16), (1.1, 1, 0.95))}
    snap = {"arm_l": pose((20, 0, 5)), "arm_r": pose((18, 0, -5)),
            "pouch": pose((-26, 0, 0), (0, -0.37, 0.17))}
    rebound = {"arm_l": pose((-13, 0, 6)), "arm_r": pose((-15, 0, -6)),
               "pouch": pose((16, 0, 3), (0, 0.28, -0.06))}
    easing = {"arm_l": pose((3, 0, -2)), "arm_r": pose((3, 0, 2)),
              "pouch": pose((-8, 0, 1), (0, -0.08, 0.048))}
    stash(rig, "idle", [(1, {}), (22, {"pouch": pose((4, 0, 1), (0, 0.019, -0.02))}), (43, {})])
    stash(rig, "pull", [(1, {}), (7, {"pouch": pose((5, 0, 0), (0, 0.24, -0.06))}), (19, drawn), (24, drawn)])
    stash(rig, "release", [(1, drawn), (3, snap), (6, rebound), (9, easing), (12, {"arm_l": pose((-3,0,0)), "arm_r": pose((-4,0,0))}), (16, {})])
    stash(rig, "recoil", [(1, snap), (5, rebound), (8, easing), (10, {"arm_l": pose((-3,0,0)), "arm_r": pose((-4,0,0))}),
                          (13, {"pouch": pose((4, 0, 0), (0, 0.044, -0.025))}), (21, {})])
