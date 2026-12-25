"""Builds the village houses. Run inside Blender after lib.py."""
import json

L = json.load(open(ART + "/layout.json"))

def build_house(kind):
    s = L['shapes'][kind]
    w, h, d, rise = s['width'], s['height'], s['depth'], s['rise']
    rng = random.Random(kind)
    wall = mat("Wall", "#f6e3bf", 0.9)
    roof = mat("Roof", "#d9705f", 0.7)
    roof2 = mat("Roof2", "#c45f55", 0.7)
    beam = mat("Beam", "#8a5a3f", 0.8)
    stone = mat("Stone", "#a7a3b5", 0.95)
    door_m = mat("Door", "#a8653a", 0.6)
    trim = mat("Trim", "#9a6748", 0.75)
    gold = mat("Gold", "#ffcf5c", 0.35, metal=0.2)
    leaf = mat("Leaf", "#6fbf73", 0.85)
    dark = mat("Recess", "#3b3355", 0.9)
    pinks = [mat("FlowerPink", "#ff8fab", 0.8), mat("FlowerYellow", "#ffd166", 0.8), mat("FlowerWhite", "#fff1f5", 0.8)]
    parts = []
    A = parts.append

    # stone footing made of chunky blocks
    A(box(w + 0.1, 0.2, d + 0.1, stone, place(0, 0.1, 0), 0.05))
    n = int(w / 0.3)
    for side in (0, 1):
        for i in range(n):
            x = -w / 2 + (i + 0.5) * w / n
            if abs(x) < 0.3 and kind != 'none':
                continue
            A(box(w / n * 0.92, 0.2 + rng.random() * 0.08, 0.16, stone, place(x, 0.12, (d / 2 + 0.02) * (1 if side == 0 else -1)), 0.05))

    A(box(w, h, d, wall, place(0, h / 2, 0), 0.07, 3))

    if kind != 'tower':
        # gable walls and a fat, slightly bowed shingle roof
        for z in (d / 2 - 0.05, -d / 2 + 0.05):
            A(extrude([(-w / 2, h - 0.05), (w / 2, h - 0.05), (0, h + rise)], 0.1, wall, place(0, 0, z)))
        half = w / 2 + 0.2
        slope = math.atan2(rise + 0.1, half)
        length = math.hypot(half, rise + 0.1) + 0.06
        rows, cols = 6, max(5, int((d + 0.4) / 0.33))
        for sgn in (-1, 1):
            A(box(length, 0.08, d + 0.3, roof2, place(sgn * half / 2, h + (rise + 0.1) / 2 - 0.06, 0, 0, 0, -sgn * slope), 0.03))
            for r in range(rows):
                t = (r + 0.5) / rows
                bow = -0.05 * math.sin(t * math.pi)
                for c in range(cols + (r % 2)):
                    z = -(d + 0.4) / 2 + (c + 0.5 - 0.5 * (r % 2)) * (d + 0.4) / cols
                    z = max(-(d + 0.4) / 2 + 0.1, min((d + 0.4) / 2 - 0.1, z))
                    x = sgn * half * (1 - t)
                    y = h - 0.02 + (rise + 0.1) * t + bow
                    A(box(length / rows * 1.32, 0.085, (d + 0.4) / cols * 0.95, roof if (r + c) % 3 else roof2,
                          place(x, y + 0.045, z, rng.uniform(-.03, .03), 0, -sgn * (slope - 0.1)), 0.035, 2))
        for i in range(6):
            z = -(d + 0.4) / 2 + (i + 0.5) * (d + 0.4) / 6
            A(ball(0.13, 0.1, (d + 0.4) / 12 * 1.15, roof2, place(0, h + rise + 0.11, z), 12, 8))
        # white barge boards along the front gable
        for sgn in (-1, 1):
            A(box(length + 0.02, 0.13, 0.08, trim, place(sgn * half / 2, h + (rise + 0.1) / 2 - 0.05, d / 2 + 0.19, 0, 0, -sgn * slope), 0.03))
        A(ball(0.09, 0.09, 0.06, gold, place(0, h + rise + 0.04, d / 2 + 0.25), 12, 8))
        # chimney
        cx, cz = -w * 0.27, -d * 0.18
        cy = h + rise * 0.45
        for i in range(4):
            A(box(0.34 - 0.01 * i, 0.22, 0.32, stone, place(cx + rng.uniform(-.015, .015), cy + 0.2 * i, cz, 0, rng.uniform(-.1, .1)), 0.05))
        A(box(0.44, 0.1, 0.42, stone, place(cx, cy + 0.78, cz), 0.04))
        A(cyl(0.1, 0.12, 0.18, roof2, place(cx, cy + 0.9, cz), 12, 0.02))
    else:
        for r in range(7):
            t = r / 7
            y = h + rise * t
            rad = (w / 2 + 0.3) * (1 - t) ** 1.15
            count = max(6, int(rad * 20))
            for i in range(count):
                a = (i + 0.5 * (r % 2)) / count * math.tau
                A(box(0.95 * math.tau * rad / count, 0.085, rise / 7 * 1.7, roof if (i + r) % 3 else roof2,
                      place(math.sin(a) * rad * 0.94, y + 0.05, math.cos(a) * rad * 0.94, math.atan2(rise, w / 2 + 0.3) * 0.95, a), 0.035))
        A(cyl(w / 2 + 0.26, 0.02, rise, roof2, place(0, h + rise / 2 - 0.02, 0), 20))
        A(cyl(0.03, 0.025, 0.4, gold, place(0, h + rise + 0.15, 0), 8))
        A(ball(0.09, 0.09, 0.09, gold, place(0, h + rise + 0.36, 0), 12, 8))
        A(box(w + 0.18, 0.14, d + 0.18, beam, place(0, h - 0.02, 0), 0.04))
        A(box(w + 0.12, 0.12, d + 0.12, beam, place(0, 2.02, 0), 0.04))

    # timber corners and belts
    for sx in (-1, 1):
        for sz in (-1, 1):
            A(box(0.13, h - 0.1, 0.13, beam, place(sx * (w / 2 - 0.02), h / 2 + 0.08, sz * (d / 2 - 0.02)), 0.035))
    belts = {'cottage': [], 'tall': [1.0], 'bakery': [], 'tower': [0.92, 1.5]}[kind]
    for y in belts:
        A(box(w + 0.04, 0.09, d + 0.05, beam, place(0, y, 0), 0.03))
    if kind != 'tower':
        A(box(w + 0.04, 0.1, 0.1, beam, place(0, h - 0.02, d / 2), 0.03))

    # windows: a dark recess, a chunky frame, a sill, and some flower boxes
    for i, slot in enumerate(s['windows']):
        turns = (0,) if not slot['side'] else (-math.pi / 2, math.pi / 2)
        for turn in turns:
            out = (w if slot['side'] else d) / 2
            P = place(0, 0, 0, 0, turn) @ place(slot['u'], slot['y'], out)
            small = kind in ('bakery', 'tower')
            fw, fh = (0.3 if small else 0.34), 0.42
            attic = not slot['side'] and slot['y'] > h and kind != 'tower'
            if attic:
                A(cyl(0.2, 0.2, 0.03, dark, P @ place(0, 0, 0.005, math.pi / 2), 24))
                ring = [(0.2 * math.cos(q * math.tau / 24), 0.2 * math.sin(q * math.tau / 24), 0.05) for q in range(25)]
                t = tube(ring, 0.042, trim, None, 8)
                t.data.transform(P)
                A(t)
                A(box(0.03, 0.36, 0.03, trim, P @ place(0, 0, 0.1), 0.01, 1))
                A(box(0.36, 0.03, 0.03, trim, P @ place(0, 0, 0.1), 0.01, 1))
                continue
            A(box(fw - 0.04, fh - 0.04, 0.03, dark, P @ place(0, 0, 0.005), 0.0))
            for sx in (-1, 1):
                A(box(0.065, fh + 0.04, 0.1, trim, P @ place(sx * (fw / 2 - 0.02), 0, 0.045), 0.02))
            A(box(fw + 0.05, 0.07, 0.1, trim, P @ place(0, fh / 2 - 0.01, 0.045), 0.02))
            A(box(fw + 0.12, 0.065, 0.15, trim, P @ place(0, -fh / 2 + 0.0, 0.06), 0.02))
            A(box(0.03, fh - 0.05, 0.03, trim, P @ place(0, 0, 0.1), 0.01, 1))
            A(box(fw - 0.05, 0.03, 0.03, trim, P @ place(0, 0.03, 0.1), 0.01, 1))
            if not slot['side'] and 1.2 < slot['y'] < 1.5 and kind != 'tower' and i % 2 == 0:
                A(box(fw + 0.06, 0.1, 0.14, beam, P @ place(0, -fh / 2 - 0.06, 0.12), 0.03))
                for k in range(5):
                    x = (k - 2) * fw / 4.6
                    A(ball(0.055, 0.05, 0.055, leaf, P @ place(x, -fh / 2 + 0.0, 0.14), 8, 6))
                    if k % 2 == 0:
                        A(ball(0.042, 0.042, 0.042, pinks[(i + k) % 3], P @ place(x + .02, -fh / 2 + 0.055, 0.17), 8, 6))

    # round-topped door with a step
    k = 0.82
    arch = [(-0.2, 0), (0.2, 0)] + [(0.2 * math.cos(a * math.pi / 10), 0.58 + 0.2 * math.sin(a * math.pi / 10)) for a in range(11)]
    big = [(x * 1.32, y * 1.07) for x, y in arch]
    A(extrude(big, 0.09, trim, place(0, 0.12, d / 2 + 0.03), 0.015))
    A(extrude(arch, 0.09, door_m, place(0, 0.12, d / 2 + 0.07), 0.015))
    for x in (-0.07, 0.07):
        A(box(0.014, 0.6, 0.012, dark, place(x, 0.44, d / 2 + 0.118), 0))
    A(ball(0.032, 0.032, 0.032, gold, place(0.13, 0.46, d / 2 + 0.135), 10, 8))
    A(box(0.62, 0.1, 0.3, stone, place(0, 0.06, d / 2 + 0.2), 0.04))
    A(box(0.46, 0.09, 0.2, stone, place(0, 0.13, d / 2 + 0.13), 0.04))

    if kind == 'bakery':
        red, cream = mat("AwningA", "#ff9aa2", 0.8), mat("AwningB", "#fff4e0", 0.8)
        for sgn in (-1, 1):
            for i in range(5):
                x = sgn * (0.35 + i * 0.2)
                c = red if i % 2 == 0 else cream
                A(box(0.2, 0.05, 0.36, c, place(x, 0.99, d / 2 + 0.18, 0.5), 0.015))
                A(ball(0.1, 0.07, 0.03, c, place(x, 0.9, d / 2 + 0.335), 10, 6))
        # hanging sign with a loaf
        A(tube([(w / 2 - 0.1, 1.62, d / 2), (w / 2 - 0.1, 1.64, d / 2 + 0.5)], 0.025, beam))
        A(cyl(0.2, 0.2, 0.06, trim, place(w / 2 - 0.1, 1.38, d / 2 + 0.36, math.pi / 2), 20, 0.02))
        bread = mat("Bread", "#e0a458", 0.7)
        A(ball(0.13, 0.075, 0.05, bread, place(w / 2 - 0.1, 1.38, d / 2 + 0.41), 14, 8))

    name = "House_" + kind
    o = join(parts, name)
    soften(o)
    return o

HOUSE_KINDS = ['cottage', 'bakery', 'tall', 'tower']


ROOFS = {'red': ("#d9705f", "#c25a52"), 'blue': ("#4f7fa8", "#3f6a94"), 'orange': ("#e09a4f", "#cc8340")}

def recolor(o, scheme):
    """Preview only: gives one copy its own roof color. The game does the same at run time."""
    for slot, tone in (("Roof", 0), ("Roof2", 1)):
        i = [m.name for m in o.data.materials].index("MG_" + slot)
        o.data.materials[i] = mat(slot + "_" + scheme, ROOFS[scheme][tone], 0.7)

def panes(kind):
    """Preview only: warm light behind each window."""
    s = L['shapes'][kind]
    glow = mat("PanePreview", "#ffd27a", 0.5, emit=2.2)
    out = []
    for slot in s['windows']:
        for turn in ((0,) if not slot['side'] else (-math.pi / 2, math.pi / 2)):
            P = place(0, 0, 0, 0, turn) @ place(slot['u'], slot['y'], (s['width'] if slot['side'] else s['depth']) / 2 + 0.04)
            attic = slot['y'] > s['height'] and kind != 'tower'
            out.append(cyl(0.19, 0.19, 0.03, glow, P @ place(0, 0, 0, math.pi / 2), 20) if attic else box(0.28, 0.36, 0.03, glow, P, 0))
    return out
