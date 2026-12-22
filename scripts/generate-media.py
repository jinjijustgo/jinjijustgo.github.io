"""Generate archival silkscreen Warhol adaptation, varied-ratio Frame photography,
Pickup hero studies, Favorite widescreen interludes, Cinema frames, and Writing visuals.
Pure Python stdlib (zero extra dependencies).
"""
import math
import os
import random
import struct
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def write_png(path: str, width: int, height: int, rgb_bytes: bytearray) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)
        start = y * stride
        raw.extend(rgb_bytes[start : start + stride])

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    png = bytearray(b"\x89PNG\r\n\x1a\n")
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png.extend(chunk(b"IHDR", ihdr))
    png.extend(chunk(b"IDAT", zlib.compress(bytes(raw), level=6)))
    png.extend(chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


def clamp_byte(v: float) -> int:
    if v <= 0:
        return 0
    if v >= 255:
        return 255
    return int(v)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def render_image(width: int, height: int, seed: int, fn, grain_amp: float = 12.0, scan_dim: float = 1.0) -> bytearray:
    rng = random.Random(seed)
    buf = bytearray(width * height * 3)
    inv_w = 1.0 / max(1, width - 1)
    inv_h = 1.0 / max(1, height - 1)
    idx = 0
    for y in range(height):
        v = y * inv_h
        scan = scan_dim if (y % 3 == 0) else 1.0
        for x in range(width):
            u = x * inv_w
            r, g, b = fn(u, v, x, y, width, height)
            grain = (rng.random() - 0.5) * grain_amp
            buf[idx] = clamp_byte((r + grain) * scan)
            buf[idx + 1] = clamp_byte((g + grain) * scan)
            buf[idx + 2] = clamp_byte((b + grain) * scan)
            idx += 3
    return buf


def sd_segment(px, py, ax, ay, bx, by):
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    h = max(0.0, min(1.0, (pax * bax + pay * bay) / max(1e-6, bax * bax + bay * bay)))
    return math.hypot(pax - bax * h, pay - bay * h)


def sd_rot_box(px, py, cx, cy, hw, hh, ang):
    ca, sa = math.cos(-ang), math.sin(-ang)
    dx, dy = px - cx, py - cy
    rx = dx * ca - dy * sa
    ry = dx * sa + dy * ca
    qx = abs(rx) - hw
    qy = abs(ry) - hh
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0)


def sd_circle(px, py, cx, cy, r):
    return math.hypot(px - cx, py - cy) - r


def make_warhol_artifact():
    """Andy Warhol Hammer & Sickle (1976)-inspired expressive two-color silkscreen.
    Monumental oblique tabletop scale with hand-pulled squeegee streaks, dry-brush
    halftone shadows, and open breathing red/paper interiors so the hammer & sickle
    are clearly recognizable in form ('有样') without looking like a blunt solid emblem.
    """
    w, h = 1600, 1000
    aspect = w / h

    def smoothstep(e0, e1, x):
        t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    def sd_hammer_handle(px, py):
        # Oblique handle sweeping from bottom-right (0.44, 0.42) up-left to (-0.33, -0.17)
        ax, ay = 0.44, 0.42
        bx, by = -0.33, -0.17
        pax, pay = px - ax, py - ay
        bax, bay = bx - ax, by - ay
        t = max(0.0, min(1.0, (pax * bax + pay * bay) / (bax * bax + bay * bay)))
        d = math.hypot(pax - bax * t, pay - bay * t)
        r = lerp(0.044, 0.032, t)
        return d - r

    def sd_hammer_head(px, py):
        # Clear machinist/carpenter hammer head perched at upper-left (-0.35, -0.19)
        cx, cy = -0.35, -0.19
        # Handle vector (-0.77, -0.59) -> perpendicular head vector (0.59, -0.77)
        h_ang = math.atan2(-0.77, 0.59)
        ca, sa = math.cos(-h_ang), math.sin(-h_ang)
        rx = (px - cx) * ca - (py - cy) * sa
        ry = (px - cx) * sa + (py - cy) * ca
        # Striking face block on left + tapered peen on right
        d_block = sd_rot_box(rx, ry, -0.068, 0.0, 0.128, 0.062, 0.0) - 0.010
        if rx > 0.0:
            taper_y = lerp(0.062, 0.020, max(0.0, min(1.0, rx / 0.21)))
            d_peen = max(abs(ry) - taper_y, rx - 0.21, -rx - 0.015)
        else:
            d_peen = 1.0
        d_collar = sd_rot_box(rx, ry, 0.0, 0.038, 0.048, 0.042, 0.0) - 0.008
        return min(d_block, d_peen, d_collar)

    def sd_sickle_blade(px, py):
        # Sweeping monumental crescent arching across right & upper-middle canvas
        ox, oy = 0.08, -0.04
        r_out = 0.45
        ix, iy = -0.02, 0.01
        r_in = 0.345
        d_out = math.hypot(px - ox, py - oy) - r_out
        d_in = r_in - math.hypot(px - ix, py - iy)
        d_crescent = max(d_out, d_in)

        ang = math.atan2(py - oy, px - ox)
        ang_cut = max(-2.42 - ang, ang - 1.22)
        if ang_cut > -0.02:
            d_crescent = max(d_crescent, ang_cut * 0.32)
        return d_crescent

    def sd_sickle_tang(px, py):
        # Tang joining blade lower base (~0.23, 0.34) to ferrule (0.06, 0.35)
        return sd_segment(px, py, 0.23, 0.34, 0.06, 0.35) - 0.028

    def sd_sickle_handle(px, py):
        # Oblique wooden handle sweeping toward bottom-left (-0.42, 0.43)
        ax, ay = 0.06, 0.35
        bx, by = -0.42, 0.43
        pax, pay = px - ax, py - ay
        bax, bay = bx - ax, by - ay
        t = max(0.0, min(1.0, (pax * bax + pay * bay) / (bax * bax + bay * bay)))
        d = math.hypot(pax - bax * t, pay - bay * t)
        r = 0.036 + 0.020 * math.sin(t * math.pi * 0.85)
        return d - r

    def sd_ferrule(px, py):
        return sd_segment(px, py, 0.07, 0.348, 0.02, 0.356) - 0.042

    def sd_all_tools(px, py):
        return min(
            sd_sickle_blade(px, py),
            sd_sickle_tang(px, py),
            sd_sickle_handle(px, py),
            sd_ferrule(px, py),
            sd_hammer_handle(px, py),
            sd_hammer_head(px, py),
        )

    def pixel_fn(u, v, x, y, width, height):
        # Warm archival cotton rag paper (#ECE9E1)
        fiber = (
            math.sin(u * 44.0 + math.cos(v * 21.0) * 1.5) * 2.2
            + math.cos(v * 72.0 + u * 13.0) * 1.8
            + math.sin((u + v) * 26.0) * 1.4
        )
        vign = ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 16.0
        pr = 236.0 + fiber - vign * 0.4
        pg = 233.0 + fiber - vign * 0.42
        pb = 225.0 + fiber - vign * 0.45

        px = (u - 0.5) * aspect
        py = v - 0.5

        # Moderate hand-pulled silkscreen tooth & coarse halftone grain
        wob = (
            math.sin(px * 36.0 + py * 22.0) * 0.0045
            + math.cos(px * 78.0 - py * 54.0) * 0.0028
        )
        s_screen = 0.5 + 0.5 * math.sin(u * 280.0 + v * 165.0)
        s_cross = 0.5 + 0.5 * math.sin(px * 46.0 - py * 26.0)

        # Layer 1: Soft translucent dry-brush charcoal cast shadow
        d_sh = sd_all_tools(px - 0.078 + wob, py - 0.058 + wob)
        if d_sh < 0.020:
            sh_cov = 1.0 - smoothstep(-0.006, 0.020, d_sh)
            soft = sh_cov * (0.16 + 0.14 * s_screen)
            pr = lerp(pr, 36.0, soft)
            pg = lerp(pg, 34.0, soft)
            pb = lerp(pb, 34.0, soft)

        # Layer 2: Vermilion Crimson (#CC1818) silkscreen pass (misregistered + squeegee streaks)
        d_red = sd_all_tools(px + 0.026 + wob * 1.1, py - 0.016 + wob)
        if d_red < 0.010:
            cov = 1.0 - smoothstep(-0.006, 0.010, d_red)
            streak = 0.72 + 0.28 * s_cross
            # Subtle dry-brush knockouts along edges & broad interior bands
            if d_red > -0.022 and s_screen > 0.66:
                streak *= 0.36
            elif d_red < -0.035 and s_cross < 0.18 and s_screen > 0.55:
                streak *= 0.42
            ink = cov * streak
            pr = lerp(pr, 204.0, ink)
            pg = lerp(pg, 24.0, ink)
            pb = lerp(pb, 24.0, ink)

        # Layer 3: Expressive Carbon Black (#161616) hollow contour & shadow screenprint plate
        # Keeps interiors open so warm paper & vermilion breathe through — understated, never blunt solid black!
        bpx = px - 0.014 - wob
        bpy = py + 0.012 + wob
        d_sb = sd_sickle_blade(bpx, bpy)
        d_st = min(sd_sickle_tang(bpx, bpy), sd_ferrule(bpx, bpy))
        d_shnd = sd_sickle_handle(bpx, bpy)
        d_hhnd = sd_hammer_handle(bpx, bpy)
        d_hhd = sd_hammer_head(bpx, bpy)
        d_blk_all = min(d_sb, d_st, d_shnd, d_hhnd, d_hhd)

        blk_ink = 0.0
        # Hollow outer contour / edge stroke around all tool silhouettes
        if -0.022 < d_blk_all < 0.008:
            edge = 1.0 - smoothstep(-0.022, 0.008, abs(d_blk_all + 0.006))
            blk_ink = max(blk_ink, edge * (0.58 + 0.24 * s_screen))

        # Sickle blade spine shadow (keeps inner cutting bevel glowing red/paper)
        if d_sb < 0.004:
            r_out_edge = math.hypot(bpx - 0.08, bpy + 0.04) - 0.45
            if r_out_edge > -0.042:
                spine = (1.0 - smoothstep(-0.042, -0.008, -r_out_edge)) * (0.48 + 0.28 * s_screen)
                blk_ink = max(blk_ink, spine)
            # Subtle halftone dry-brush shading inside blade
            if s_screen > 0.72 and s_cross < 0.48:
                blk_ink = max(blk_ink, 0.34)

        # Sickle handle half-shadow
        if d_shnd < 0.004:
            line_side = (bpx - 0.06) * 0.08 - (bpy - 0.35) * (-0.48)
            if line_side > 0.002:
                blk_ink = max(blk_ink, 0.56 * (0.72 + 0.28 * s_screen))

        # Hammer handle half-shadow
        if d_hhnd < 0.004:
            line_side = (bpx - 0.44) * (-0.59) - (bpy - 0.42) * (-0.77)
            if line_side < -0.004:
                blk_ink = max(blk_ink, 0.60 * (0.72 + 0.28 * s_screen))

        # Hammer head bevel shadow (leaves top face open red/paper)
        if d_hhd < 0.004:
            cx, cy = -0.35, -0.19
            h_ang = math.atan2(-0.77, 0.59)
            ca, sa = math.cos(-h_ang), math.sin(-h_ang)
            ry_local = (bpx - cx) * sa + (bpy - cy) * ca
            if ry_local > 0.012:
                blk_ink = max(blk_ink, 0.66 * (0.75 + 0.25 * s_screen))

        if blk_ink > 0.0:
            ink = min(0.76, blk_ink)
            pr = pr * (1.0 - ink * 0.90) + 22.0 * ink * 0.90
            pg = pg * (1.0 - ink * 0.91) + 20.0 * ink * 0.91
            pb = pb * (1.0 - ink * 0.91) + 22.0 * ink * 0.91

        # Tiny silkscreen corner registration crop marks
        if (abs(u - 0.04) < 0.001 and 0.04 < v < 0.072) or (abs(v - 0.056) < 0.0016 and 0.025 < u < 0.055):
            pr, pg, pb = lerp(pr, 20, 0.45), lerp(pg, 20, 0.45), lerp(pb, 20, 0.45)
        if (abs(u - 0.96) < 0.001 and 0.928 < v < 0.96) or (abs(v - 0.944) < 0.0016 and 0.945 < u < 0.975):
            pr, pg, pb = lerp(pr, 204, 0.55), lerp(pg, 24, 0.55), lerp(pb, 24, 0.55)

        return (pr, pg, pb)

    out = os.path.join(ROOT, "public", "images", "warhol-artifact.png")
    buf = render_image(w, h, 1976, pixel_fn, grain_amp=14.0, scan_dim=1.0)
    write_png(out, w, h, buf)
    print("wrote", out)


def make_frame_photos():
    """12 atmospheric low-saturation photography studies with authentic varied aspect ratios
    (3:2, 2:3, 4:3, 7:6) so the 6-col editorial grid has natural uneven bottom edges.
    """
    specs = [
        ("photo-01.png", 600, 900),   # 2:3 portrait — concrete facade & daylight window
        ("photo-02.png", 900, 600),   # 3:2 landscape — coffee cup warm window ledge
        ("photo-03.png", 900, 600),   # 3:2 landscape — dusk river bridge reflection
        ("photo-04.png", 840, 720),   # 7:6 medium — dappled leaf shadow on plaster wall
        ("photo-05.png", 900, 600),   # 3:2 landscape — minimal darkroom table lamp
        ("photo-06.png", 600, 900),   # 2:3 portrait — quiet stairwell geometry
        ("photo-07.png", 900, 600),   # 3:2 landscape — horizon fog ocean calm
        ("photo-08.png", 800, 600),   # 4:3 — sodium streetlamp rain halo
        ("photo-09.png", 600, 900),   # 2:3 portrait — tall building sky slit
        ("photo-10.png", 900, 600),   # 3:2 landscape — projector beam dust cone
        ("photo-11.png", 840, 720),   # 7:6 medium — eclipse aperture ring
        ("photo-12.png", 900, 600),   # 3:2 landscape — evening train window blur
    ]

    def p01(u, v, x, y, w, h):
        # Quiet Japanese concrete facade & warm doorway (2:3 portrait)
        wall = 165 - v * 28 + math.sin(u * 24.0) * 6.0
        seam = 0.85 if (abs((u * 4.0) % 1.0) < 0.02 or abs((v * 8.0) % 1.0) < 0.015) else 1.0
        win = 1.0 if (0.14 < u < 0.86 and 0.16 < v < 0.36) else 0.0
        mullion = 1.0 if (abs(u - 0.5) < 0.018 or abs(u - 0.32) < 0.012 or abs(u - 0.68) < 0.012) else 0.0
        door = 1.0 if (0.28 < u < 0.72 and 0.54 < v < 0.82) else 0.0
        road = 1.0 if v > 0.84 else 0.0
        r = wall * seam
        g = (wall - 2) * seam
        b = (wall - 6) * seam
        if win > 0.5 and mullion < 0.5:
            r, g, b = 128 + 30 * (1 - v), 140 + 28 * (1 - v), 148 + 32 * (1 - v)
        if door > 0.5:
            glow = math.exp(-((u - 0.5) ** 2 + (v - 0.70) ** 2) * 18.0)
            r, g, b = 34 + 130 * glow, 32 + 100 * glow, 30 + 62 * glow
        if road > 0.5:
            r, g, b = 82 + (v - 0.84) * 90, 84 + (v - 0.84) * 90, 86 + (v - 0.84) * 95
        return (r, g, b)

    def p02(u, v, x, y, w, h):
        # Warm afternoon sunlight across table (3:2)
        diag = u * 0.7 + v * 0.45
        sun = math.exp(-((diag - 0.58) ** 2) * 24.0)
        cup = 1.0 if (0.44 < u < 0.54 and 0.38 < v < 0.66) else 0.0
        table = 1.0 if v > 0.64 else 0.0
        r, g, b = 36 + 150 * sun, 38 + 145 * sun, 44 + 130 * sun
        if table > 0.5:
            r, g, b = 52 + 135 * sun, 46 + 115 * sun, 36 + 88 * sun
        if cup > 0.5:
            hi = math.exp(-((u - 0.47) ** 2) * 280.0)
            r, g, b = 198 + 48 * hi, 194 + 48 * hi, 186 + 44 * hi
        return (r, g, b)

    def p03(u, v, x, y, w, h):
        # Blue-hour river bridge & barge (3:2)
        horiz = 0.56
        bridge = 1.0 if (0.36 < v < 0.41 and math.sin(u * 40.0) > -0.75) else 0.0
        if v < horiz:
            t = v / horiz
            r, g, b = lerp(42, 118, t), lerp(68, 146, t), lerp(96, 158, t)
            if bridge > 0.5:
                r, g, b = 34, 88, 96
        else:
            t = (v - horiz) / (1.0 - horiz)
            rip = math.sin(v * 170.0 + math.sin(u * 20.0) * 1.6) * 0.5 + 0.5
            r, g, b = 26 + 38 * rip * (1 - t * 0.5), 42 + 56 * rip * (1 - t * 0.5), 54 + 62 * rip * (1 - t * 0.4)
        return (r, g, b)

    def p04(u, v, x, y, w, h):
        # Dappled tree shadow on warm plaster wall (7:6)
        shaft = max(0.0, 1.0 - abs(u - 0.58) * 3.8)
        dapple = 0.5 + 0.5 * math.sin(u * 38.0 + math.cos(v * 26.0) * 2.2) * math.cos(v * 34.0 - u * 18.0)
        light = shaft * (0.35 + 0.65 * max(0.0, dapple))
        return (62 + 168 * light, 64 + 165 * light, 58 + 150 * light)

    def p05(u, v, x, y, w, h):
        # Minimalist warm lamp pool on concrete wall (3:2)
        d = math.hypot((u - 0.5) * 1.35, v - 0.44)
        pool = math.exp(-d * d * 8.5)
        frame = 1.0 if (0.43 < u < 0.57 and 0.34 < v < 0.56) else 0.0
        r, g, b = 26 + 178 * pool, 25 + 162 * pool, 22 + 128 * pool
        if frame > 0.5:
            inner = 1.0 if (0.45 < u < 0.55 and 0.37 < v < 0.53) else 0.0
            if inner > 0.5:
                r, g, b = 112 + 80 * pool, 124 + 78 * pool, 128 + 75 * pool
            else:
                r, g, b = 22, 22, 24
        return (r, g, b)

    def p06(u, v, x, y, w, h):
        # Monochrome quiet stairwell shaft (2:3 portrait)
        diag = u * 0.62 + v * 0.45
        beam = math.exp(-((diag - 0.56) ** 2) * 34.0)
        steps = 0.85 + 0.15 * math.floor((v * 14.0)) % 2
        val = (24 + 195 * beam) * steps
        return (val, val + 2, val + 6)

    def p07(u, v, x, y, w, h):
        # Calm horizon fog over dusk sea (3:2)
        horiz = 0.52
        if v < horiz:
            t = v / horiz
            return (lerp(138, 178, t), lerp(142, 180, t), lerp(148, 184, t))
        t = (v - horiz) / (1.0 - horiz)
        wave = math.sin(v * 210.0 + math.sin(u * 14.0) * 1.1)
        g = 120 - t * 62 + wave * 14
        return (g - 8, g, g + 8)

    def p08(u, v, x, y, w, h):
        # Amber streetlamp & cobalt rain night (4:3)
        b1 = math.exp(-((u - 0.34) ** 2 + (v - 0.38) ** 2) * 26.0)
        b2 = math.exp(-((u - 0.68) ** 2 + (v - 0.60) ** 2) * 18.0)
        return (16 + 215 * b1 + 40 * b2, 20 + 150 * b1 + 75 * b2, 34 + 62 * b1 + 145 * b2)

    def p09(u, v, x, y, w, h):
        # Brutalist building towers framing slit of sky (2:3 portrait)
        slit = 1.0 if (0.42 < u < 0.58) else 0.0
        if slit > 0.5:
            return (176 + 50 * v, 186 + 44 * v, 198 + 38 * v)
        grid = 1.0 if (abs((u * 10) % 1.0) < 0.08 or abs((v * 18) % 1.0) < 0.06) else 0.0
        val = 28 + 26 * (1 - v) + grid * 16
        return (val, val + 2, val + 6)

    def p10(u, v, x, y, w, h):
        # Cinema projector dust cone (3:2)
        dy = v - 0.5
        half = 0.03 + u * 0.36
        in_beam = max(0.0, 1.0 - abs(dy) / max(0.01, half))
        fade = math.exp(-u * 1.1)
        motes = 0.5 + 0.5 * math.sin(u * 120.0 + v * 90.0)
        lum = in_beam * fade * (0.85 + 0.15 * motes)
        return (10 + 210 * lum, 10 + 206 * lum, 14 + 195 * lum)

    def p11(u, v, x, y, w, h):
        # Split aperture eclipse (7:6)
        dx, dy = u - 0.5, v - 0.5
        d1 = math.hypot(dx, dy)
        d2 = math.hypot(dx - 0.07, dy + 0.05)
        ring = math.exp(-((d1 - 0.28) ** 2) * 520.0)
        cres = 1.0 if (d1 < 0.285 and d2 > 0.235) else 0.0
        halo = math.exp(-((d1 - 0.28) ** 2) * 18.0) * 0.32
        b = min(1.0, ring * 0.9 + cres * 0.85 + halo)
        return (12 + 228 * b, 12 + 226 * b, 16 + 220 * b)

    def p12(u, v, x, y, w, h):
        # Evening train window motion blur (3:2)
        streak = (
            math.exp(-((v - 0.42) ** 2) * 90.0) * (0.5 + 0.5 * math.sin(u * 18.0))
            + math.exp(-((v - 0.58) ** 2) * 140.0) * (0.4 + 0.6 * math.cos(u * 26.0 + 1.2))
        )
        sil = 1.0 if (v > 0.72 or v < 0.22) else 0.0
        if sil > 0.5:
            return (10, 10, 14)
        return (24 + 165 * streak, 34 + 178 * streak, 48 + 162 * streak)

    fns = [p01, p02, p03, p04, p05, p06, p07, p08, p09, p10, p11, p12]
    for (fname, w, h), fn in zip(specs, fns):
        out = os.path.join(ROOT, "public", "images", "gallery", fname)
        buf = render_image(w, h, 4000 + hash(fname) % 997, fn, grain_amp=14.0, scan_dim=1.0)
        write_png(out, w, h, buf)
        print("wrote", out)


def make_pickup_and_favorites():
    # 3 Pickup hero images (1280x720) — high-craft darkroom monochrome + warm muted tone
    def pk1(u, v, x, y, w, h):
        # High-contrast B&W window corridor
        pane = 1.0 if (0.18 < u < 0.82 and 0.14 < v < 0.86 and abs(u - 0.5) > 0.015) else 0.0
        grad = max(0.0, 1.0 - math.hypot((u - 0.5) * 1.4, v - 0.45) * 1.15)
        edge = math.exp(-((u - 0.5) ** 2) * 1.6)
        lum = (pane * (0.18 + 0.72 * grad) + grad * 0.25) * edge
        val = 10 + 225 * lum
        return (val, val, val + 2)

    def pk2(u, v, x, y, w, h):
        # Dusk coastal horizon in muted film slate & silver
        horiz = 0.54
        if v < horiz:
            t = v / horiz
            sun = math.exp(-((u - 0.62) ** 2 + (v - 0.36) ** 2) * 26.0)
            return (28 + 64 * t + 160 * sun, 38 + 68 * t + 148 * sun, 54 + 72 * t + 115 * sun)
        t = (v - horiz) / (1.0 - horiz)
        rip = max(0.0, math.sin(v * 180.0 + math.sin(u * 22.0) * 1.5)) * math.exp(-((u - 0.62) ** 2) * 14.0)
        return (18 + 185 * rip * (1 - t * 0.5), 24 + 178 * rip * (1 - t * 0.5), 34 + 150 * rip * (1 - t * 0.5))

    def pk3(u, v, x, y, w, h):
        # Warm interior cafe shadow & brass light pool
        pool = math.exp(-((u - 0.36) ** 2 * 1.4 + (v - 0.46) ** 2) * 10.0)
        rim = math.exp(-((u - 0.72) ** 2 + (v - 0.52) ** 2) * 24.0)
        return (18 + 195 * pool + 75 * rim, 16 + 156 * pool + 82 * rim, 14 + 108 * pool + 96 * rim)

    for i, fn in enumerate([pk1, pk2, pk3], start=1):
        out = os.path.join(ROOT, "public", "images", "gallery", f"pickup-0{i}.png")
        buf = render_image(1280, 720, 5000 + i * 41, fn, grain_amp=18.0, scan_dim=1.0)
        write_png(out, 1280, 720, buf)
        print("wrote", out)

    # 2 Full-bleed Favorite interludes (1440x788)
    def fav1(u, v, x, y, w, h):
        # Monochrome train station silhouette & light mist (echoing film.4wide Favorite 1)
        mist = math.exp(-((v - 0.44) ** 2) * 18.0)
        crowd = 0.0
        for i in range(16):
            cx = (i * 0.068 + 0.04)
            w_p = 0.018 + (i % 3) * 0.008
            h_p = 0.54 + (i % 4) * 0.03
            if abs(u - cx) < w_p and v > h_p:
                crowd = 1.0
        val = 22 + 192 * mist * (0.65 + 0.35 * math.sin(u * 14.0))
        if crowd > 0.5:
            val *= 0.22
        return (val, val, val)

    def fav2(u, v, x, y, w, h):
        # Quiet amber-gray architectural dusk light
        band = math.exp(-((v - 0.62) ** 2) * 32.0)
        col = 1.0 if (0.22 < u < 0.26 or 0.74 < u < 0.78) else 0.0
        r, g, b = 22 + 165 * band, 24 + 132 * band, 32 + 102 * band
        if col > 0.5:
            r, g, b = r * 0.35, g * 0.35, b * 0.35
        return (r, g, b)

    for i, fn in enumerate([fav1, fav2], start=1):
        out = os.path.join(ROOT, "public", "images", "gallery", f"favorite-0{i}.png")
        buf = render_image(1440, 788, 6000 + i * 67, fn, grain_amp=18.0, scan_dim=1.0)
        write_png(out, 1440, 788, buf)
        print("wrote", out)


if __name__ == "__main__":
    if "--warhol-only" in sys.argv:
        make_warhol_artifact()
        print("WARHOL_ONLY_DONE")
    else:
        make_warhol_artifact()
        make_frame_photos()
        make_pickup_and_favorites()
        print("ALL_V3_MEDIA_DONE")
