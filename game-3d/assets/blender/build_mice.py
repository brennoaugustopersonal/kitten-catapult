from math import cos, sin, tau

from kitten_common import Mesh, SPEC, armature, export, material, pose, reset, stash


VARIANTS = {"scoutMouse": (1, 1), "guardMouse": (1.16, 1.03), "kingMouse": (1.28, 1.23)}


def make_mouse(variant):
    reset()
    spec = SPEC["assets"][variant]
    name = spec["root"]
    wide, tall = VARIANTS[variant]
    palette = spec["palette"]
    fur, pink, belly = [material(key, palette[key]) for key in ("fur", "ears", "belly")]
    ink = material("eye_and_nose", "#33253D")
    ivory = material("teeth_and_glint", "#FFF4DC")
    thread = material("whisker_thread", "#755773")
    accent = material("crown" if variant == "kingMouse" else "helmet" if variant == "guardMouse" else "scout_kerchief",
                      palette["accent"], metallic=0.48 if variant != "scoutMouse" else 0)
    nose = (0, -0.525, 0.895)
    tail = [(0, .27, .26), (.02, .44, .23), (.15, .64, .22), (.35, .74, .26), (.60, .70, .36),
            (.67, .57, .49), (.59, .45, .59), (.47, .48, .64), (.43, .55, .57), (.49, .59, .53)]

    def scaled(v):
        return wide*v[0], v[1], tall*v[2]

    bones = [
        ("root", None, (0, 0, 0), (0, 0, 0.22)),
        ("body", "root", (0, 0, 0.42), (0, 0, 0.77)),
        ("head", "body", (0, -0.20, 0.86), (0, -0.20, 1.18)),
        ("nose", "head", (0, -0.44, 0.895), nose),
        ("tail_1", "body", tail[0], tail[3]),
        ("tail_2", "tail_1", tail[3], tail[-1]),
    ]
    for side, sign in (("l", 1), ("r", -1)):
        bones.extend([
            (f"ear_{side}", "head", (sign*0.21, -0.1, 1.06), (sign*0.31, -0.09, 1.34)),
            (f"arm_{side}", "body", (sign*0.22, -0.105, 0.66), (sign*0.29, -0.22, 0.41)),
            (f"foot_{side}", "body", (sign*0.16, 0.02, 0.23), (sign*0.16, -0.15, 0.095)),
        ])
    if variant == "kingMouse":
        bones.append(("cape", "body", (0, 0.23, 0.75), (0, 0.39, 0.22)))
    rig = armature(name, [(bone, parent, scaled(head), scaled(end)) for bone, parent, head, end in bones])
    mesh = Mesh()

    def oval(at, size, mat, bone, sides=10, rings=6, tilt=0):
        mesh.ellipsoid(scaled(at), scaled(size), mat, bone, sides, rings, tilt)

    royal = variant == "kingMouse"
    oval((0, .019, .467), (.35 if royal else .30, .34 if royal else .29, .36), fur, "body", 12, 7)
    oval((0, -.218, .409), (.257 if royal else .22, .161, .25), belly, "body", 10, 5)
    oval((0, -.179, .922), (.291, .264, .258), fur, "head", 12, 7)
    oval((0, -.395, .847), (.160, .160, .106), belly, "head", 10, 5)
    oval(nose, (.076, .058, .054), ink, "nose", 9, 5)
    for side, sign in (("l", 1), ("r", -1)):
        ear = f"ear_{side}"
        oval((sign*.298, -.101, 1.217), (.207,.071,.218), fur, ear, 12, 6, sign*18)
        oval((sign*.308, -.154, 1.228), (.158,.042,.170), pink, ear, 10, 5, sign*18)
        oval((sign*.128, -.405, .980), (.084,.060,.093), ink, "head", 10, 6, sign*9)
        oval((sign*.128 - .019, -.451, 1.014), (.029,.019,.031), ivory, "head", 6, 4)
        oval((sign*.031, -.500, .782), (.030,.043,.053), ivory, "head", 7, 4, sign*8)
        oval((sign*.255, -.156, .535), (.120,.117,.170), fur, f"arm_{side}", 9, 5, sign*-24)
        oval((sign*.302, -.228, .447), (.074,.077,.075), pink, f"arm_{side}", 7, 4)
        oval((sign*.158, -.076, .104), (.124,.187,.104), fur, f"foot_{side}", 9, 5)
        oval((sign*.157, -.215, .08), (.076,.061,.053), pink, f"foot_{side}", 7, 4)
        if royal:
            mesh.tube([scaled((sign*x,y,z)) for x,y,z in [(0,-.552,.843), (.085,-.54,.823),
                      (.155,-.484,.826), (.205,-.419,.888)]], [.024,.036,.022,.005], thread, ["nose"]*4, 7)
        else:
            for j in range(2):
                mesh.tube([scaled((sign*x,y,z)) for x,y,z in [( .092,-.530,.849), (.18,-.49,.862-j*.025),
                          (.275,-.453,.907-j*.077)]], [.011,.009,.003], thread, ["nose"]*3, 5)
    mesh.tube([scaled(v) for v in tail], [.059,.061,.057,.051,.045,.037,.032,.024,.018,.009], pink,
              ["tail_1"]*3 + [{"tail_1": .5, "tail_2": .5}] + ["tail_2"]*6, 8)
    if variant == "scoutMouse":
        oval((0, -0.333, 0.677), (0.115, 0.041, 0.062), accent, "body", 10, 5, 9)
    elif variant == "guardMouse":
        rim = material("rubber_helmet_edge", "#4F546B")
        oval((0, -.15, 1.197), (.332,.259,.180), accent, "head", 14, 6)
        oval((0, -.19, 1.125), (.350,.277,.052), rim, "head", 14, 4)
        oval((0, -.25, 1.337), (.083,.126,.049), accent, "head", 8, 4)
        for sign in (-1, 1):
            for x, y in ((.192,-.407), (.274,-.345)):
                oval((sign*x,y,1.129), (.032,.025,.029), ivory, "head", 6, 3)
            mesh.tube([scaled((sign*x,y,z)) for x,y,z in [(.319,-.24,1.12), (.269,-.323,.936), (.158,-.426,.786)]],
                      [.019,.021,.019], rim, ["head"]*3, 5)
    else:
        crown(mesh, scaled, accent, material("crown_inlay", "#AA4087"))
        cape(mesh, scaled, material("royal_felt", palette["cape"]), material("cape_trim", "#FFF1DD"))
    mesh.object(f"{name}_lod0", rig, skin=True)
    animate(rig, variant)
    export(variant)


def crown(mesh, scaled, gold, inlay):
    rows = []
    for height, radius in ((1.085, 0.167), (1.157, 0.18), (1.272, 0.202), (1.266, 0.179), (1.105, 0.132)):
        rows.append([
            mesh.vertex(scaled((radius*cos(tau*i/12), -0.14 + 0.83*radius*sin(tau*i/12),
                                height + (0.135 if i % 2 == 0 and height > 1.25 else 0))), "head", (i/12, height-1))
            for i in range(12)
        ])
    for j, (a, b) in enumerate(zip(rows, rows[1:] + rows[:1])):
        for i in range(12):
            k = (i+1) % 12
            mesh.face((a[i], a[k], b[k], b[i]), gold if j != 0 else inlay, False)
    for x, y, z, r in ((0,-.315,1.223,.054), (-.107,-.286,1.197,.026), (.107,-.286,1.197,.026)):
        mesh.ellipsoid(scaled((x,y,z)), scaled((r,.028,r*1.13)), inlay, "head", 6, 4, smooth=False)


def cape(mesh, scaled, cloth, hem):
    rows = []
    for j, (z, radius) in enumerate(((0.79, 0.24), (0.66, 0.29), (0.39, 0.34), (0.23, 0.39), (0.20, 0.395))):
        w = min(j/3, 1)
        weights = {"body": 1-w, "cape": w} if 0 < w < 1 else "cape" if w else "body"
        rows.append([
            mesh.vertex(scaled((radius*cos(tau*i/16), 0.10 + radius*sin(tau*i/16), z + 0.035*cos(tau*i/4))), weights,
                        (i/8, j/4))
            for i in range(9)
        ])
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(8):
            mesh.face((a[i], b[i], b[i+1], a[i+1]), hem if j in (0, 3) else cloth)


def animate(rig, variant):
    twitch = {"nose": pose((13, 0, -12), (0, -0.018, 0.009)), "ear_l": pose((12, 0, -17)),
              "ear_r": pose((-9, 0, 8)), "tail_2": pose((13, 0, -21))}
    opposite = {"ear_l": pose((-7, 0, 10)), "ear_r": pose((12, 0, -17)),
                "nose": pose((7, 0, 13), (0, -0.023, 0.01)), "tail_1": pose((7, 0, 15))}
    taunt = {"head": pose((-15, 0, 13)), "arm_r": pose((-51, 0, -28)),
             "arm_l": pose((20, 0, 7)), "tail_2": pose((12, 0, 22))}
    a = {"root": pose(move=(0, 0, 0.048)), "body": pose((-9, 0, 11)), "head": pose((-12, 0, 10)),
         "arm_r": pose((-48, 0, -33)), "arm_l": pose((28, 0, 18)), "foot_l": pose((-20, 0, 0)),
         "foot_r": pose((23, 0, 0)), "tail_1": pose((28, 0, 18))}
    b = {"root": pose(move=(0, 0, 0.057)), "body": pose((-9, 0, -11)), "head": pose((-12, 0, -10)),
         "arm_l": pose((-48, 0, 33)), "arm_r": pose((28, 0, -18)), "foot_r": pose((-20, 0, 0)),
         "foot_l": pose((23, 0, 0)), "tail_1": pose((28, 0, -18)), **opposite}
    hit = {"body": pose((23, 0, 13), (0, 0.06, -0.032), (1.08, 0.90, 1.08)), "head": pose((19, 0, 20)),
           "arm_l": pose((-48, 0, 30)), "arm_r": pose((-45, 0, -26)), **twitch}
    topple = {"body": pose((64, 0, 22), (0, 0.04, -0.11)), "head": pose((12, 0, 18)),
              "arm_l": pose((-63, 0, 18)), "arm_r": pose((-56, 0, -12)), "tail_2": pose((5, 0, 22))}
    stash(rig, "idle_nervous", [(1, {}), (7, twitch), (12, {}), (17, opposite), (26, {}), (33, twitch), (42, {})])
    crouch = {"body": pose((6,0,7), (0,0,-.044), (1.13,.83,1.08)), **twitch}
    hop = {**taunt, "root": pose(move=(0,0,.25 if variant == "kingMouse" else .32)),
           "body": pose((-12,0,13), scale=(.91,1.13,.93)), "foot_l": pose((-26,0,17)), "foot_r": pose((20,0,-17))}
    stash(rig, "taunt", [(1, {}), (6, crouch), (11, hop), (15, {**hop, **opposite, "root": pose(move=(0,0,.16))}),
                         (20, crouch), (25, {**taunt, "arm_r": pose((-73, 0, -42))}), (32, {})])
    a = {**a, "ear_l": pose((-26,0,20)), "ear_r": pose((28,0,-15)), "tail_2": pose((27,0,-31))}
    b = {**b, "ear_l": pose((29,0,-17)), "ear_r": pose((-29,0,18)), "tail_2": pose((-24,0,32))}
    stash(rig, "panic", [(1, a), (4, b), (7, a), (10, b), (13, a), (16, b), (19, a)])
    stash(rig, "hit", [(1, {}), (3, hit), (10, {**hit, "head": pose((11, 0, -7))}), (19, {})])
    stash(rig, "defeat", [(1, {}), (3, hit),
                         (9, {**hit, "root": pose((110,23,0), (0,0,.40))}),
                         (15, {**topple, "root": pose((233,36,0), (0,.17,.39))}),
                         (21, {**topple, "root": pose((350,21,0), (0,.31,.11)), **opposite}),
                         (25, {**topple, "root": pose((360,14,0), (0,.36,0)), "body": pose((72,0,18), (0,0,-.095), (1.17,.81,1.14))}),
                         (36, {**topple, "root": pose((360,14,0), (0,.37,0))})])
    if variant == "kingMouse":
        windup = {"body": pose((13, 0, -23)), "head": pose((-12, 0, -14)),
                  "arm_r": pose((-123, 0, -20)), "cape": pose((-15, 0, -11))}
        strike = {"body": pose((-22, 0, 23), (0, -0.08, 0.03)), "arm_r": pose((-74, 0, 44)),
                  "head": pose((13, 0, 10)), "cape": pose((28, 0, 19)), **opposite}
        stash(rig, "king_attack", [(1, {}), (13, windup), (17, windup), (21, strike),
                                   (28, {**strike, "cape": pose((20, 0, -6))}), (44, {})])


def build():
    for variant in VARIANTS:
        make_mouse(variant)
