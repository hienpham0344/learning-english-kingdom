#!/usr/bin/env python3
"""Bake the original transparent world PNGs on an integer grid with Pillow."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

WORLD = Path(__file__).resolve().parents[1] / "public/world"
ACTOR = (272, 160, 144)  # width, height, exclusive sole line
MONSTER = (288, 240, 212)
INK, GOLD, LIGHT = "#311d3d", "#ffad29", "#fff8bf"
ICE, MAGIC, FIRE = "#89efff", "#b383ff", "#ff5532"
WAVE = (0, 1, 2, 0, -1, -2)
ORBIT = ((10, 0), (7, 7), (0, 10), (-7, 7), (-10, 0), (-7, -7), (0, -10), (7, -7))

# Source-space lower leg windows (excluding staffs, bows and fabric), eye
# centres, outer shoulder and the point where the cape leaves the body.
ACTORS = {
    "knight-1": (110, 29, 55, 95, 65, 83, 42, 86, 36),
    "knight-2": (117, 26, 49, 75, 49, 67, 49, 76, 33),
    "knight-3": (110, 29, 57, 95, 64, 84, 42, 88, 35),
    "knight-4": (111, 30, 53, 77, 52, 71, 44, 75, 28),
    "knight-5": (110, 28, 54, 92, 64, 81, 45, 83, 34),
    "knight-6": (117, 26, 49, 75, 49, 67, 49, 76, 33),
    "teacher": (114, 28, 47, 65, 34, 49, 37, 26, 59),
}


def blank(w, h):
    return Image.new("RGBA", (w, h))


def scaled(src, w, h):
    return src.resize((w, h), Image.Resampling.NEAREST)


def clamp(n, lo, hi):
    return max(lo, min(n, hi))


def star(d, x, y, r, color=GOLD):
    s = max(1, r // 3)
    d.rectangle((x - s, y - r, x + s, y + r), color)
    d.rectangle((x - r, y - s, x + r, y + s), color)
    d.rectangle((x - s, y - s, x + s, y + s), LIGHT)


def rune(d, x, y, r, color):
    h = r // 2
    outline = [(x + a, y + b) for a, b in
               ((-h, -r), (h, -r), (r, -h), (r, h), (h, r), (-h, r), (-r, h), (-r, -h), (-h, -r))]
    d.line(outline, color, 3)
    d.line([(x, y-h), (x+h, y), (x, y+h), (x-h, y), (x, y-h)], LIGHT, 2)


def cross_eyes(d, x, y, gap, r=4):
    for cx in (x - gap, x + gap):
        for sign in (-1, 1):
            d.line((cx - r, y - sign*r, cx + r, y + sign*r), LIGHT, 5)
        for sign in (-1, 1):
            d.line((cx - r, y - sign*r, cx + r, y + sign*r), INK, 3)


def bend(src, shift_x, shift_y, margin=18, pin_head=None):
    """Shift whole scanlines then columns, never leaving holes along the joints."""
    w, h = src.size
    rows = blank(w + margin*2, h)
    for y in range(h):
        rows.paste(src.crop((0, y, w, y+1)), (margin + shift_x(y), y))
    out = blank(rows.width, h + margin*2)
    for x in range(rows.width):
        dy = shift_y(x-margin)
        if dy and pin_head and pin_head(x-margin):
            # Keep the face rigid, blend the shoulder into the moving sleeve.
            out.paste(rows.crop((x, 0, x+1, 46)), (x, margin))
            arm = rows.crop((x, 46, x+1, 73))
            out.paste(scaled(arm, 1, 27+dy), (x, margin+46))
            out.paste(rows.crop((x, 73, x+1, h)), (x, margin+73+dy))
        else:
            out.paste(rows.crop((x, 0, x+1, h)), (x, margin+dy))
    return out


def boot_center(img):
    # Pixel centres are x + 1/2. Round the mean to a pixel *edge* so a
    # horizontal flip about the even cell's centre needs no half-pixel shift.
    a = img.getchannel("A")
    xs = [x for y in range(max(0, a.height-26), a.height)
          for x in range(a.width) if a.getpixel((x, y))]
    return (sum(xs) + len(xs)) // len(xs)


def actor_fx(frame, name, i, x, y):
    d = ImageDraw.Draw(frame)
    color = {"knight-1": ICE, "knight-2": MAGIC, "knight-3": "#59f284",
             "knight-4": "#48eede", "knight-5": FIRE,
             "knight-6": GOLD, "teacher": "#70baff"}[name]
    power = (4, 12, 20, 7)[i]
    reach = (64, 94, 110, 84)[i]
    if name in ("knight-1", "knight-5"):
        # Broad, tapered crescent. The fire blade sheds embers along the edge.
        for j in range(-power, power+1):
            px, py = x + reach - j*j//9, y + 3*j + (i-2)*12
            w = 3 + (power - abs(j))//2
            d.rectangle((px-w, py, px+2, py+3), color)
            d.rectangle((px-w, py, px-2, py+2), LIGHT if name == "knight-5" else "#fbffff")
            if j % 5 == 0:
                star(d, px + 6, py - 4, 3, GOLD)
    elif name == "knight-3":
        tip = x + reach + 10
        d.line((x+37, y-16, tip, y-16), "#249564", 8)
        d.line((x+40, y-17, tip-4, y-17), LIGHT, 3)
        d.polygon([(tip-16, y-25), (tip+6, y-17), (tip-16, y-8), (tip-10, y-17)], GOLD)
        d.line((tip-11, y-19, tip+2, y-17), LIGHT, 2)
        d.line([(x+51, y-50), (x+20-i*4, y-16), (x+46, y+23)], color, 2)
        for j in range(3):
            star(d, tip-20-17*j, y-29+j*12, 4, color)
    elif name == "knight-4":
        px, py = x+reach-6, y-(11, 40, 25, 4)[i]
        for j in range(8):
            t = reach - 6*j
            d.rectangle((x+t-3, py+j*j//2, x+t, py+j*j//2+3), color)
        d.rectangle((px-4, py-14, px+4, py-6), LIGHT, INK, 2)
        d.ellipse((px-10, py-8, px+10, py+10), color, LIGHT, 3)
        for dx, dy in ORBIT:
            star(d, px+dx*power//8, py+dy*power//8, 3, color)
    elif name == "teacher":
        # Source teacher faces left. Mirror the entire finished cell below.
        px = x-53
        for side in (-1, 1):
            d.polygon([(px, y), (px+side*20, y-6), (px+side*20, y+14), (px, y+21)], LIGHT, INK, 2)
            for j in range(3):
                d.line((px+side*4, y+4+j*4, px+side*15, y+j*4), "#a56347", 2)
        for j in range(4):
            star(d, x-reach+j*12, y-12-(j+i)%3*10, 3+power//5, color)
    else:
        px, py = x+reach-10, y-35
        rune(d, px, py, power+6, color)
        for dx, dy in ORBIT:
            star(d, px+dx*(power+10)//10, py+dy*(power+10)//10, 4, color)
        star(d, px, py, power//2+3, ICE if name == "knight-6" else color)


def actor_frame(src, name, row, i):
    w, h, base = ACTOR
    cx = w//2
    frame = blank(w, h)
    teacher = name == "teacher"
    leg, left, split, right, eye_l, eye_r, eye_y, arm, cape = ACTORS[name]
    # bob, lean, alternating stride, left/right knee lift, arm swing, hem
    if row == 0:
        bob = (0, -1, -2, -1, 0, -2)[i]
        lean, stride, up_l, up_r = 0, 0, 0, 0
        swing, cloth = (0, 1, 0, -1, 0, 12)[i], (0, 1, 2, -1, 0, -2)[i]
    elif row == 1:
        bob, lean, stride, up_l, up_r, swing, cloth = (
            (1, 4, 11, 0, 0, -7, -3), (2, 6, 6, 7, 0, -4, -6),
            (-1, 5, -10, 9, 0, 3, -8), (-2, 4, -15, 0, 5, 7, -5),
            (1, 6, 9, 0, 7, 5, -8), (-1, 5, -8, 0, 9, -2, -6),
        )[i]
    elif row == 2:
        bob, lean, stride, up_l, up_r, swing, cloth = (
            (4, 5, -5, 10, 0, 8, -6), (0, 0, 1, 0, 6, 3, -5),
            (-3, -3, 7, 4, 0, -6, -13), (3, -11, 10, 0, 3, 7, -8),
            (13, 5, 5, 0, 0, -4, 3), (3, -13, 3, 0, 6, -9, 4),
        )[i]
    elif row == 3:
        bob, lean, stride, up_l, up_r, swing, cloth = (
            (4, -9, 4, 0, 4, -9, 2), (-2, 6, 7, 5, 0, 8, -9),
            (1, 11, 10, 6, 0, 13, -11), (4, 4, 6, 0, 0, 4, -4),
        )[i]
    else:
        bob, lean, stride, up_l, up_r, swing, cloth = (
            (1, -9, 4, 0, 5, -7, -6), (15, -14, 7, 4, 0, -4, 0),
            (26, -16, 9, 0, 0, 4, 3), (32, -10, 11, 0, 0, 2, 1),
        )[i]
    body = src.copy()
    if (row == 0 and i == 4) or (row == 2 and i == 5):
        d = ImageDraw.Draw(body)
        for eye in (eye_l, eye_r):
            r = 4 if teacher or eye == eye_r else 5
            d.ellipse((eye-r, eye_y-r, eye+r, eye_y+r), "#ffd09a")
            d.line((eye-r, eye_y, eye+r, eye_y+int(row == 2)*3), INK, 2)
    if row == 4 and i >= 2:
        cross_eyes(ImageDraw.Draw(body), (eye_l+eye_r)//2, eye_y, (eye_r-eye_l)//2)

    # Separate just the boots, keeping robes and tails as a single surface.
    boots = blank(src.width, 128)
    boots.paste(src.crop((left, leg, right, 128)), (left, leg))
    body.paste((0, 0, 0, 0), (left, leg, right, 128))
    boot_cx = boot_center(boots)
    posed = blank(w, 128)
    for a, b, side, lift in ((left, split, -1, up_l), (split, right, 1, up_r)):
        sole = boots.crop((a, leg, b, 128))
        # Drive the ankle from the knee, keeping a solid connection under
        # even the narrow caster robes. The sole stays full size when tucked.
        dx = side * stride
        ox = cx - boot_cx + a
        if row == 1 and i in (3, 4):
            # The legs pass behind the tunic. Swap which boot leads without
            # drawing a diagonal bar between opposite knees.
            ox = cx - boot_cx + (left if side > 0 else right-sole.width)
            dx = -side * (10 if i == 3 else 6)
        top = 128 - sole.getbbox()[3] - lift
        tone = sole.getpixel((sole.width//2, 2))
        if not tone[3]:
            tone = INK
        joint = ox + sole.width//2
        ImageDraw.Draw(posed).line((joint, leg-7, joint+dx, top+6), tone, 10)
        posed.alpha_composite(sole, (ox+dx, top))
    # Correct residual mass asymmetry after posing, independent of the prop.
    boot_x = cx-boot_center(posed)
    frame.alpha_composite(posed, (boot_x, base-128))
    assert boot_x + boot_center(posed) == cx and posed.getbbox()[3] == 128
    # Compress about the hips, never translate the boots with the chest.
    body_h = 128 - bob
    body = scaled(body, body.width, body_h)
    direction = -1 if teacher else 1
    def horizontal(y):
        return direction * (lean * clamp(body_h-y, 0, 80)//80
                            + swing * clamp(36-abs(y-body_h*3//5), 0, 36)//60)

    def vertical(x):
        hand = clamp(direction*(x-arm)+6, 0, 18)
        hem = clamp(direction*(cape-x), 0, 24)
        return -swing*hand//18 + cloth*hem//24

    warped = bend(body, horizontal, vertical, pin_head=lambda x: direction*(x-arm) < 12)
    frame.alpha_composite(warped, (cx-boot_cx-18, base-body_h-18))
    if row == 3:
        actor_fx(frame, name, i, cx, base-48)
    if row == 4 and i >= 2:
        # A stepped sideways fall with a fixed contact line.
        silhouette = frame.crop(frame.getbbox())
        silhouette = silhouette.transpose(Image.Transpose.ROTATE_90)
        sh = (81, 56)[i-2]
        sw = 138
        fallen = bend(scaled(silhouette, sw, sh), lambda y: (y-sh)*18//sh, lambda x: 0, 20)
        frame = blank(w, h)
        frame.alpha_composite(fallen, (cx-sw//2-20+9, base-sh-20))
        for j in range(3):
            star(ImageDraw.Draw(frame), cx-48+28*j, base-sh-8-(j+i)%2*10, 5)
    # Never allow a lowered staff to extend through the ground.
    frame.paste((0, 0, 0, 0), (0, base, w, h))
    if frame.getbbox()[3] != base:
        frame = ImageOps.expand(frame, (0, base-frame.getbbox()[3], 0, 0)).crop((0, 0, w, h))
    assert frame.getbbox()[3] == base
    return ImageOps.mirror(frame) if teacher else frame


SLIME, DRAGON, WIZARD = "friendly-slime", "present-simple-dragon", "present-continuous-wizard"
GOLEM, GOBLIN, ROYAL = "chalk-golem", "castle-goblin", "royal-boss"
# Accent, debris shadow and the source fragment carried through the tumble.
SPECIES = {
    SLIME: ("#ff94ab", "#d7558c", (73, 0, 137, 46)),
    DRAGON: (FIRE, "#33579b", (105, 3, 169, 65)),
    WIZARD: (MAGIC, "#593592", (42, 0, 132, 61)),
    GOLEM: (ICE, "#856650", (63, 27, 118, 69)),
    GOBLIN: ("#99e850", "#9a4439", (34, 25, 83, 76)),
    ROYAL: (GOLD, "#9e203b", (18, 44, 87, 100)),
}


def spear(d, x, y, length):
    d.line((x, y, x+length, y-9), INK, 7)
    d.line((x, y-1, x+length, y-10), "#ce8042", 3)
    d.polygon([(x-18, y+1), (x+2, y-8), (x+7, y), (x+4, y+7)], INK)
    d.polygon([(x-13, y+1), (x+1, y-5), (x+4, y+3)], ICE)
    d.line((x+8, y-5, x+9, y+3), GOLD, 4)


def crown(d, x, y):
    d.polygon([(x-16, y-10), (x-7, y-3), (x, y-16), (x+7, y-3),
               (x+16, y-10), (x+12, y+6), (x-12, y+6)], GOLD, INK, 2)
    d.rectangle((x-10, y, x+10, y+3), LIGHT)
    d.rectangle((x-3, y-4, x+3, y+1), FIRE)


def drop(d, x, y, r, color):
    d.ellipse((x-r, y-r, x+r, y+r), color, "#fff0f7", 2)
    d.rectangle((x-r//2, y-r//2, x, y), "#fff7fb")


def defeat(src, name, frame, i):
    w, _, base = MONSTER
    cx = w//2
    d = ImageDraw.Draw(frame)
    accent, dark, fragment = SPECIES[name]
    if i == 0:
        width = src.width+38
        frame.alpha_composite(scaled(src, width, 38), (cx-width//2, base-38))
        cross_eyes(d, cx, base-18, 15, 6)
        for sign in (-1, 1):
            star(d, cx+sign*(width//2+8), base-17, 7, accent)
        return
    if i == 3:
        for j, (dx, dy) in enumerate(ORBIT):
            x, y = cx+dx*7, base-82+dy*6
            r = 13+(j%3)*4
            d.ellipse((x-r, y-r, x+r, y+r), "#b2b6d8")
            d.ellipse((x-r+2, y-r, x+r-3, y+r-6), "#fff7df")
            d.ellipse((x-r, y-r-6, x, y+1), "#fffdf0")
            star(d, x+dx*3, y+dy*2, 6, accent)
        return
    cy = base-(81 if i == 1 else 109)
    # Use nearest-neighbour quarter turns of original material, not a
    # generic spinning corpse. Each species breaks into its own fragments.
    if name != SLIME:
        bit = src.crop(fragment).transpose(Image.Transpose.ROTATE_90 if i == 1 else Image.Transpose.ROTATE_180)
        bw, bh = bit.size
        shape = Image.new("1", bit.size)
        ImageDraw.Draw(shape).polygon([(0, bh//2), (7, 6), (bw//2, 0), (bw-5, 8),
                                       (bw-1, bh//2), (bw-9, bh-4), (13, bh-1)], 1)
        bit.paste((0, 0, 0, 0), (0, 0, bw, bh), ImageOps.invert(shape))
        frame.alpha_composite(bit, (cx-bw//2, cy-bh//2))
    if name == GOBLIN:
        spear(d, cx-53, cy-41 if i == 1 else cy+55, 98)
    if name == ROYAL:
        crown(d, cx+12*i, cy-45-i*8)
    for j, (dx, dy) in enumerate(ORBIT):
        x = cx+dx*(3+i*3)
        y = cy+dy*(3+i*2)
        r = 8 + ((j*5+i)%7)
        if name == SLIME:
            drop(d, x, y, r+3, "#ff89adbb")
            drop(d, x+dx*2, y+dy*2, 5, "#76e8ffb0")
        elif name == WIZARD:
            rune(d, x, y, r, accent)
            d.line((x+dx, y+dy, x+dx*2, y+dy*2), dark, 5)
        elif name == GOLEM:
            d.polygon([(x-r, y), (x-6, y-r), (x+8, y-r+3), (x+r, y+7),
                       (x+1, y+r), (x-r, y+6)], "#d5c6ad", dark, 3)
            d.line((x-r+4, y, x-3, y-r+4, x+6, y-r+5), LIGHT, 3)
        else:
            d.polygon([(x-r, y-6), (x+r, y-r), (x+r//2, y+6), (x, y+r)], dark, accent, 3)
            star(d, x+dx*2, y+dy*2, r//2, GOLD if name != DRAGON else FIRE)


def monster_frame(src, name, row, i):
    w, h, base = MONSTER
    cx = w//2
    frame = blank(w, h)
    if row == 3:
        defeat(src, name, frame, i)
        return frame

    d = ImageDraw.Draw(frame)
    accent = SPECIES[name][0]
    step = WAVE[i]
    attack = (0, 8, 16, 4)[i] if row == 1 else 0
    recoil = (10, -7)[i] if row == 2 else 0
    lean = recoil + ((9, -6, -14, -3)[i] if row == 1 else 0)
    dh = (12, 3, -4, 6)[i] if row == 1 else 0
    dw = 0
    if name == SLIME:
        dh += (0, 13, 20, 3, -12, -7)[i]
        dw = dh*3//4
    elif name in (GOLEM, GOBLIN, ROYAL):
        dh += (0, 5, 1, -3, 4, 1)[i]
    body = scaled(src, src.width+dw, src.height-dh)
    bw, bh = body.size
    ox, oy = cx-bw//2, base-bh

    def horizontal(y):
        dx = lean*min(bh-y, 90)//90
        if name == SLIME:
            dx += WAVE[(i+y//23)%6]*2
        elif name == WIZARD:
            dx += step*max(0, y-82)//18
        elif name in (GOBLIN, GOLEM, ROYAL):
            dx += step*clamp(y-bh+50, 0, 40)//10
        elif name == DRAGON:
            dx += step*max(0, y-120)//15
        return dx

    def vertical(x):
        if name == DRAGON:
            # Blue wing fans from the shoulder, tail swings in counter-time.
            return (0, -10, -17, 2, 18, 10)[i]*clamp(x-87, 0, 86)//86
        if name == WIZARD:
            return step*clamp(39-x, 0, 33)//8 - attack*clamp(48-x, 0, 42)//42
        if name == GOBLIN:
            return step*clamp(45-x, 0, 45)//13
        if name == ROYAL:
            return step*clamp(x-113, 0, 64)//10
        if name == GOLEM:
            return -step*clamp(54-x, 0, 54)//14
        return 0

    if name == ROYAL:
        # Vermilion, gold-trimmed mantle silhouetted behind the wing.
        edge = cx+91+step*5
        cape = [(cx-13, base-130), (edge-25, base-83), (edge, base-28+step*5),
                (edge-28, base-36), (edge-40, base-21), (cx, base-52)]
        d.polygon(cape, "#a11d51", "#5b1d48", 4)
        d.line(cape[2:5], GOLD, 4)
    # Pull one foot at a time under the body, leaving the opposite boot planted.
    if name in (GOLEM, GOBLIN, ROYAL):
        split = {GOLEM: 89, GOBLIN: 84, ROYAL: 73}[name]
        for side, (a, b) in enumerate(((0, split), (split, bw))):
            lift = max(0, (1 if side else -1)*step)*5
            if not lift:
                continue
            boot = body.crop((a, bh-28, b, bh))
            body.paste((0, 0, 0, 0), (a, bh-28, b, bh))
            body.alpha_composite(boot, (a+step*(4 if side else -4), bh-28-lift))
    # A separate wing mask keeps the dragon's feet still through the downstroke.
    if name == DRAGON:
        wing = blank(bw, bh)
        mask = Image.new("1", (bw, bh))
        ImageDraw.Draw(mask).polygon([(82, 0), (bw, 0), (bw, 72), (119, 99), (98, 91), (78, 43)], 1)
        wing.paste(body, mask=mask)
        body.paste((0, 0, 0, 0), (0, 0, bw, bh), mask)
        frame.alpha_composite(bend(wing, horizontal, vertical, 24), (ox-24, oy-24))
        frame.alpha_composite(bend(body, horizontal, lambda x: step*clamp(x-130, 0, 55)//10, 24), (ox-24, oy-24))
    else:
        frame.alpha_composite(bend(body, horizontal, vertical, 24), (ox-24, oy-24))

    if name == SLIME:
        for j in range(4):
            drop(d, cx+13+j*11, base-18-(i*10+j*19)%66, 3+j%3, "#fec6dc")
        star(d, cx-35+step*4, oy+44, 6+i%3, LIGHT)
    elif name == WIZARD:
        for j in range(3):
            dx, dy = ORBIT[(i+j*3)%8]
            rune(d, cx+dx*10, oy+61+dy*4, 7, MAGIC if j else ICE)
    elif name == DRAGON:
        for j in range(3):
            star(d, ox+25+lean-j*9, oy+65+step+j*4, 5-j, FIRE if j else GOLD)
    elif name == GOBLIN:
        spear(d, cx-84-attack, base-69+step*3, 110)
        d.line([(cx-20+lean, oy+35), (cx-26+step*2+lean, oy+17), (cx-16+lean, oy+26)], "#d65738", 4)
    elif name == GOLEM:
        foot = cx+(40 if step < 0 else -10)
        for j in range(4):
            x, y = foot+j*9-21, base-2-(i*7+j*5)%12
            d.rectangle((x, y, x+4, y+3), "#e7d6b8")
        d.line([(cx+12, oy+48), (cx+18, oy+54), (cx+12, oy+62), (cx+21, oy+68)],
               ICE if i%3 else LIGHT, 3+i%3)
    else:
        crown(d, cx-48+lean, oy+22)
        for j in range(3):
            star(d, cx-72+j*23+lean, oy+5+step*2+j%2*6, 4+i%3, GOLD)

    if row == 1:
        px, py = cx-80-attack*2, base-82
        if name in (WIZARD, ROYAL):
            rune(d, px, py, 11+attack, accent)
            star(d, px, py, 6+attack, LIGHT)
        elif name == SLIME:
            for j in range(3):
                drop(d, px+j*11, py-j*17, 6+attack//2, "#ffb6d9cc")
        elif name == DRAGON:
            for j in range(6):
                x, y = cx-55-j*(5+attack//2), oy+69+3*j+WAVE[j]*3
                star(d, x, y, 8+attack//2-j, FIRE)
                star(d, x, y, 4+attack//3-j//2, GOLD)
        elif name == GOLEM:
            for j in range(4):
                x = px+j*19
                d.polygon([(x, base-4), (x+8, base-16-attack*3+j*4), (x+16, base-4)], "#f9e9c8", "#866358", 3)
        else:
            d.line((px-12, py+12, px+33, py+7), LIGHT, 3)
        for j in range(4):
            dx, dy = ORBIT[(j*2+i)%8]
            star(d, px+dx*2, py+dy*3, 4+i%2, accent)
    if row == 2:
        for j in range(3):
            dx, dy = ORBIT[(j*3+i*2)%8]
            star(d, cx+dx*5, oy-5+dy, 8, GOLD if j else ICE)
        d.line([(cx-27, oy-1), (cx, oy+4), (cx+26, oy-1)], LIGHT, 2)
    return frame


def bake(group, names, grid, counts, draw):
    folder = WORLD / "sheets" / group
    folder.mkdir(parents=True, exist_ok=True)
    w, h, _ = grid
    for name in names:
        with Image.open(WORLD / group / f"{name}.png") as image:
            src = image.convert("RGBA")
        sheet = blank(w*6, h*len(counts))
        for row, count in enumerate(counts):
            signatures = set()
            for col in range(count):
                cell = draw(src, name, row, col)
                if cell.getbbox() is None or cell.tobytes() in signatures:
                    raise ValueError(f"Empty or duplicate frame: {name} {row}/{col}")
                signatures.add(cell.tobytes())
                sheet.paste(cell, (w*col, h*row))
        sheet.save(folder / f"{name}.png", compress_level=9)
        print(f"{group}/{name}.png {sheet.width}x{sheet.height} RGBA {sum(counts)} frames")


if __name__ == "__main__":
    bake("actors", ACTORS, ACTOR, (6, 6, 6, 4, 4), actor_frame)
    bake("monsters", SPECIES, MONSTER, (6, 4, 2, 4), monster_frame)
