from math import cos, sin, tau

from kitten_common import Mesh, SPEC, armature, export, material, pose, reset, socket, stash


VARIANTS = {
    "ginger": (0.38, 0.42, 0.31, 1.00),
    "snowy": (0.32, 0.45, 0.27, 0.94),
    "shadow": (0.48, 0.43, 0.35, 1.06),
}


def make_kitten(variant):
    reset()
    spec = SPEC["assets"][variant]
    name = spec["root"]
    width, depth, height, head_scale = VARIANTS[variant]
    fur, stripe, cream, accent, iris = [material(key, spec["palette"][key]) for key in ("fur", "markings", "muzzle", "accent", "eyes")]
    pink = material("felt_nose", "#F28B9A")
    ink = material("soft_black", "#2A2231")
    glint = material("eye_glint", "#FFFFFF")
    gold = material("bell", "#D6A477")
    head = (0, -0.32, 0.88)
    ear_sweep = {"ginger": .03, "snowy": .20, "shadow": .08}[variant]
    scarf = [(0.25, -0.43, .53), (.37, -.25, .57), (.43, .02, .64), (.50, .27, .65), (.51, .54, .74)]
    paw_x = width * 0.72
    tail = [(0, .40, .44), (.03, .55, .51), (.18, .69, .68), (.36, .74, .79),
            (.49, .73, .88), (.51, .68, .98), (.44, .57, 1.04), (.31, .53, 1.02)]
    bones = [
        ("root", None, (0, 0, 0), (0, 0, 0.20)),
        ("body", "root", (0, 0, 0.45), (0, 0, 0.85)),
        ("head", "body", head, (0, -0.34, 1.20)),
    ]
    for side, sign in (("l", 1), ("r", -1)):
        x = sign * .29 * head_scale
        bones.append((f"ear_{side}", "head", (x, -.30, 1.11), (x + sign * .15, -.30 + ear_sweep, 1.56)))
    bones += [("tail_1", "body", tail[0], tail[3]), ("tail_2", "tail_1", tail[3], tail[-1])]
    if variant == "snowy":
        bones.extend([("scarf_1", "body", scarf[1], scarf[2]), ("scarf_2", "scarf_1", scarf[2], scarf[-1])])
    for position, y in (("f", -0.39), ("b", 0.31)):
        for side, sign in (("l", 1), ("r", -1)):
            bones.append((f"paw_{position}{side}", "body", (sign*paw_x, y, 0.32), (sign*paw_x, y, 0.08)))
    rig = armature(name, bones)
    mesh = Mesh()
    mesh.ellipsoid((0, .05, .43), (width, depth, height), fur, "body", 12, 7)
    mesh.ellipsoid((0, -.28, .39), (width * .69, .15, height * .68), cream, "body", 8, 5)
    mesh.ellipsoid(head, (.456*head_scale, .355*head_scale, .361*head_scale), fur, "head", 16, 9)
    for side, sign in (("l", 1), ("r", -1)):
        x = sign * .29 * head_scale
        ear = f"ear_{side}"
        mesh.tube([(x * .91, -.31, 1.08), (x + sign * .027, -.31, 1.22),
                   (x + sign * .096, -.30 + ear_sweep * .48, 1.43),
                   (x + sign * .15, -.29 + ear_sweep, 1.55)],
                  [.164, .146, .073, .014], [fur, fur, stripe], [ear]*4, 8)
        mesh.ellipsoid((x + sign * .057, -.426 + ear_sweep * .24, 1.285), (.093, .043, .138), pink, ear, 8, 5, sign * 25)
        eye_x = sign * .190*head_scale
        eye_y = -.625 - (head_scale - 1) * .33
        lid_tilt = sign * (13 if variant == "shadow" else -6)
        mesh.ellipsoid((eye_x, eye_y, .951), (.145, .079, .155), ink, "head", 12, 7, lid_tilt)
        mesh.ellipsoid((eye_x + .008, eye_y - .061, .944), (.101, .037, .113), iris, "head", 9, 5, lid_tilt)
        mesh.ellipsoid((eye_x + .008, eye_y - .090, .950), (.062, .023, .082), ink, "head", 9, 5, lid_tilt)
        mesh.ellipsoid((eye_x - .025, eye_y - .107, .990), (.034, .014, .034), glint, "head", 7, 4)
        mesh.ellipsoid((eye_x + .044, eye_y - .108, .929), (.013, .008, .015), glint, "head", 5, 3)
        mesh.ellipsoid((sign*.102, eye_y + .004, .748), (.146, .100, .093), cream, "head", 9, 5)
        if variant == "ginger":
            for z, stripe_y in ((.745, -.499), (.799, -.526)):
                mesh.tube([(sign*.355, stripe_y - .022, z), (sign*.397, stripe_y + .038, z + .018),
                           (sign*.437, stripe_y + .125, z + .042)], [.013, .038, .02], stripe, ["head"]*3, 6)
        for position, y in (("f", -0.39), ("b", 0.31)):
            paw = f"paw_{position}{side}"
            mesh.ellipsoid((sign*paw_x, y, .144), (.159, .204, .144), fur, paw, 9, 5)
            mesh.ellipsoid((sign*paw_x, y-.177, .112), (.099, .044, .057), cream, paw, 7, 4)
    nose_y = -.733 - (head_scale - 1) * .33
    nose = [mesh.vertex((x, nose_y + y, z), "head")
            for x, y, z in [(-.063,.01,.812), (0,.002,.830), (.063,.01,.812),
                             (0,.006,.757), (0,-.041,.801), (0,.043,.798)]]
    for i in range(4):
        j = (i + 1) % 4
        mesh.face((nose[j], nose[i], nose[4]), pink)
        mesh.face((nose[i], nose[j], nose[5]), pink)
    mesh.ellipsoid((0, nose_y + .047, .695), (.061, .031, .027), ink, "head", 8, 4)
    tail_weights = ["tail_1"]*3 + [{"tail_1": .5, "tail_2": .5}] + ["tail_2"]*4
    tail_radii = [.10, .13, .151, .17, .169, .136, .103, .018] if variant == "shadow" else [.086, .106, .112, .103, .098, .089, .075, .020]
    colors = [fur, stripe, fur, stripe, fur, stripe, fur] if variant == "ginger" else [fur]*5 + [stripe]*2
    mesh.tube(tail, tail_radii, colors, tail_weights, 10)
    mesh.tube([(0.29*cos_turn, -.19 + .33*sin_turn, .54)
               for cos_turn, sin_turn in ring(12)], [0.043]*12, accent, ["body"]*12, 6, True)
    if variant == "snowy":
        ribbon(mesh, scarf, accent, stripe)
        mesh.ellipsoid(scarf[0], (.115, .088, .074), accent, "body", 8, 5)
    else:
        mesh.ellipsoid((0, -.515, .51), (.073, .065, .077), gold, "body", 8, 5)
    if variant == "ginger":
        mesh.tube([(-.11,-.40,1.18), (-.06,-.44,1.275), (.03,-.39,1.35), (.12,-.32,1.38)],
                  [.106,.084,.044,.006], [fur, fur, stripe], ["head"]*4, 8)
    if variant == "shadow":
        for j, sign in enumerate((-1, 1)):
            mesh.tube([(.43,.72,.87+j*.08), (.46+sign*.12,.68,1.02+j*.04), (.49+sign*.16,.60,1.12+j*.035)],
                      [.078,.048,.004], stripe, ["tail_2"]*3, 6)
    mesh.object(f"{name}_lod0", rig, skin=True)
    socket(rig, "socket_muzzle", "head", (0, nose_y - 0.039, 0.815))
    animate(rig, variant)
    export(variant)


def ribbon(mesh, path, cloth, sewn_edge):
    rows = []
    for (x, y, z), width, weight in zip(path, (.10,.125,.118,.13,.105),
                                         ("body", "scarf_1", {"scarf_1": .45, "scarf_2": .55}, "scarf_2", "scarf_2"), strict=True):
        rows.append([mesh.vertex((x + i*width, y, z + d*.022 + abs(i)*.027), weight)
                     for i, d in ((-1,1),(1,1),(1,-1),(-1,-1))])
    mesh.face(tuple(reversed(rows[0])), cloth)
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            mesh.face((a[i], a[j], b[j], b[i]), sewn_edge if i % 2 else cloth)
    mesh.face(tuple(rows[-1]), sewn_edge)


def ring(count):
    return [(cos(tau*i/count), sin(tau*i/count)) for i in range(count)]


def animate(rig, variant):
    left = {"ear_l": pose((0, 0, -17)), "ear_r": pose((0, 0, 12))}
    right = {"ear_l": pose((0, 0, 13)), "ear_r": pose((0, 0, -17))}
    curl = {"tail_1": pose((19, 0, 20)), "tail_2": pose((21, 0, -23))}
    extend = {"paw_fl": pose((-30, 0, 0)), "paw_fr": pose((-30, 0, 0)),
              "paw_bl": pose((27, 0, 0)), "paw_br": pose((27, 0, 0))}
    pinned = {"ear_l": pose((-39, 0, -18)), "ear_r": pose((-34, 0, 18))}
    def scarf(a, b):
        return {"scarf_1": pose((a, 0, b)), "scarf_2": pose((b, 0, -a))} if variant == "snowy" else {}

    squeeze = {
        "body": pose((8, 0, 0), (0, .19, -.045), (.87, .85, 1.24)),
        "head": pose((14, 0, 0), (0, .095, -.035)), **curl, **pinned, **scarf(-19, 19),
        "paw_fl": pose((39, 0, -17)), "paw_fr": pose((39, 0, 17)),
    }
    launch = {"body": pose((-23, 0, 0), (0, -.095, .065), (.82, .86, 1.22)),
              "head": pose((-16, 0, 0)), "tail_1": pose((-33, 0, 0)), "tail_2": pose((-39, 0, 0)),
              **extend, **pinned, **scarf(23, -28)}
    bursts = {
        "ginger": {"head": pose((-19, 0, 0), (0, -.097, .035), (1.22, 1.15, 1.16)),
                   "body": pose(scale=(1.12, 1.10, 1.14)), **left, **curl},
        "snowy": {**launch, "body": pose((-27, 0, 0), (0, -.16, .09), (.82, .88, 1.34)), **scarf(32, -35)},
        "shadow": {"body": pose(move=(0, 0, .12), scale=(1.23, 1.18, 1.20)), "tail_1": pose((32, 0, -30)),
                   "tail_2": pose((24, 0, 21)), **right, **extend, "head": pose((-15, 0, 0))},
    }
    hit = {"body": pose((15, 0, -18), (0, .06, -.079), (1.24, .72, 1.17)),
           "head": pose((25, 0, 13)), "tail_1": pose((-29, 0, 26)), **right, **scarf(-24, 24)}
    bounce = {"body": pose(move=(0, 0, .075), scale=(.97, 1.11, .96)), "head": pose((-10, 0, 9)),
              **left, "tail_1": pose((-13, 0, 20)), "tail_2": pose((22, 0, -19)), **scarf(8, -12)}
    stash(rig, "idle", [(1, {}), (8, {"body": pose(move=(0, 0, -.031), scale=(1.06,.91,1.04)), **curl}),
                        (15, bounce), (23, {**right, "tail_2": pose((-18, 0, 20)), **scarf(-6, 9)}),
                        (30, bounce), (36, {**left, **curl}), (47, {})])
    stash(rig, "aim", [(1, {}), (6, {"head": pose((-14, 0, 12)), **left}),
                       (13, {**squeeze, "head": pose((-11, 0, 0))}), (18, squeeze)])
    stash(rig, "stretch_pull", [(1, {}), (6, {**squeeze, "body": pose(move=(0, .09, -.021), scale=(.94,.94,1.09))}),
                                (16, squeeze), (22, {**squeeze, "tail_2": pose((9, 0, 24)), **scarf(-13, 17)})])
    stash(rig, "launch", [(1, squeeze), (4, launch), (9, {**launch, "tail_2": pose((25, 0, -13)), **scarf(-10, 20)}),
                          (16, {**launch, "tail_2": pose((-18, 0, 11)), **scarf(14, -17)})])
    flight = {**launch, "body": pose((-13, 0, 0), scale=(.93,.92,1.14)), "head": pose((-6, 0, 0))}
    stash(rig, "fly", [(1, flight), (4, {**flight, "tail_2": pose((-20, 0, 26)), **scarf(-14, 25)}),
                       (8, {**flight, "tail_1": pose((-18, 0, -16)), "tail_2": pose((11, 0, -28)), **scarf(14, -28)}),
                       (12, {**flight, "tail_2": pose((-22, 0, 16)), **scarf(-15, 19)}), (16, flight)])
    stash(rig, "power_burst", [(1, extend), (7, squeeze), (10, bursts[variant]), (15, bursts[variant]), (28, extend)])
    stash(rig, "hit", [(1, {}), (3, hit), (9, {**hit, "tail_2": pose((23, 0, -38))}), (19, {})])
    jump = {"head": pose((-18, 0, 10)), **extend, **curl, **scarf(17, -21)}
    stash(rig, "celebrate", [(1, {}), (6, squeeze),
                             (12, {**jump, "root": pose((0, 100, 0), (0, 0, .36))}),
                             (19, {**jump, **left, "root": pose((0, 225, 0), (0, 0, .49))}),
                             (26, {**jump, **right, "root": pose((0, 330, 0), (0, 0, .23))}),
                             (31, {**hit, "root": pose((0, 360, 0))}),
                             (38, {**bounce, "root": pose((0, 360, 0))}), (49, {"root": pose((0, 360, 0))})])


def build():
    for variant in VARIANTS:
        make_kitten(variant)
