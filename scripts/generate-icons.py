#!/usr/bin/env python3
"""Generate anti-aliased RGBA PNG icons for the TelaIA Chrome Extension."""

import math
import os
import struct
import zlib


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def sdf_rounded_box(px, py, cx, cy, hw, hh, r):
    dx = abs(px - cx) - (hw - r)
    dy = abs(py - cy) - (hh - r)
    qx = max(dx, 0.0)
    qy = max(dy, 0.0)
    return math.hypot(qx, qy) + min(max(dx, dy), 0.0) - r


def sdf_circle(px, py, cx, cy, r):
    return math.hypot(px - cx, py - cy) - r


def sdf_segment(px, py, ax, ay, bx, by):
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    denom = bax * bax + bay * bay
    h = clamp((pax * bax + pay * bay) / denom) if denom > 0 else 0.0
    return math.hypot(pax - bax * h, pay - bay * h)


def blend_over(dst, src):
    sr, sg, sb, sa = src
    dr, dg, db, da = dst
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    out_r = (sr * sa + dr * da * (1.0 - sa)) / out_a
    out_g = (sg * sa + dg * da * (1.0 - sa)) / out_a
    out_b = (sb * sa + db * da * (1.0 - sa)) / out_a
    return (out_r, out_g, out_b, out_a)


def render_icon(size):
    aa = max(1.0 / size, 0.014)
    rows = []

    for y in range(size):
        row = bytearray([0])  # PNG filter type 0
        ny = (y + 0.5) / size
        for x in range(size):
            nx = (x + 0.5) / size

            # Base rounded square squircle
            d_box = sdf_rounded_box(nx, ny, 0.5, 0.5, 0.45, 0.45, 0.19)
            bg_alpha = 1.0 - smoothstep(-aa, aa, d_box)

            if bg_alpha <= 0.0:
                row.extend((0, 0, 0, 0))
                continue

            # Rich diagonal gradient: deep slate-navy -> indigo -> vibrant cyan-violet accent
            g = clamp(0.65 * nx + 0.55 * ny - 0.1)
            bg_r = (14 + 28 * g) / 255.0
            bg_g = (18 + 30 * (1.0 - abs(g - 0.5)) + 18 * g) / 255.0
            bg_b = (42 + 78 * g) / 255.0

            # Subtle radial glow behind center emblem
            glow = math.exp(-((nx - 0.5) ** 2 + (ny - 0.46) ** 2) * 8.5)
            bg_r = clamp(bg_r + 0.08 * glow)
            bg_g = clamp(bg_g + 0.22 * glow)
            bg_b = clamp(bg_b + 0.34 * glow)

            color = (bg_r, bg_g, bg_b, bg_alpha)

            # Subtle inner border highlight
            border_band = abs(d_box + 0.015) - 0.008
            border_a = (1.0 - smoothstep(-aa, aa, border_band)) * 0.26 * bg_alpha
            color = blend_over(color, (0.56, 0.82, 1.0, border_a))

            # Viewfinder / Screen-read corner brackets
            sw = 0.030  # half stroke width
            corners = [
                ((0.23, 0.33), (0.23, 0.23), (0.33, 0.23)),
                ((0.67, 0.23), (0.77, 0.23), (0.77, 0.33)),
                ((0.23, 0.67), (0.23, 0.77), (0.33, 0.77)),
                ((0.67, 0.77), (0.77, 0.77), (0.77, 0.67)),
            ]
            d_corners = 999.0
            for a, b, c in corners:
                d_corners = min(
                    d_corners,
                    sdf_segment(nx, ny, a[0], a[1], b[0], b[1]) - sw,
                    sdf_segment(nx, ny, b[0], b[1], c[0], c[1]) - sw,
                )
            corner_a = 1.0 - smoothstep(-aa, aa, d_corners)
            if corner_a > 0.0:
                color = blend_over(color, (0.38, 0.88, 1.0, corner_a * 0.92))

            # Center luminous AI Eye / Question-Spark emblem
            # Almond eye outer arc (intersection of two large circles)
            d_eye = max(
                sdf_circle(nx, ny, 0.5, 0.66, 0.31),
                sdf_circle(nx, ny, 0.5, 0.34, 0.31),
            )
            eye_fill_a = 1.0 - smoothstep(-aa, aa, d_eye)
            if eye_fill_a > 0.0:
                color = blend_over(color, (0.07, 0.11, 0.24, eye_fill_a * 0.9))

            eye_ring_a = 1.0 - smoothstep(-aa, aa, abs(d_eye) - 0.022)
            if eye_ring_a > 0.0:
                color = blend_over(color, (0.85, 0.96, 1.0, eye_ring_a))

            # Glowing iris circle
            d_iris = sdf_circle(nx, ny, 0.5, 0.5, 0.095)
            iris_a = 1.0 - smoothstep(-aa, aa, d_iris)
            if iris_a > 0.0:
                # Cyan to electric violet gradient inside iris
                t = clamp((nx - 0.4) / 0.2)
                ir = 0.20 * (1.0 - t) + 0.55 * t
                ig = 0.85 * (1.0 - t) + 0.45 * t
                ib = 1.0
                color = blend_over(color, (ir, ig, ib, iris_a))

            # Bright 4-point AI spark inside pupil
            dx = abs(nx - 0.5)
            dy = abs(ny - 0.5)
            d_spark = (dx ** 0.62 + dy ** 0.62) ** (1.0 / 0.62) - 0.048
            spark_a = 1.0 - smoothstep(-aa, aa, d_spark)
            if spark_a > 0.0:
                color = blend_over(color, (1.0, 1.0, 1.0, spark_a))

            # Top-right bright emerald/cyan live indicator dot
            d_dot = sdf_circle(nx, ny, 0.77, 0.23, 0.055)
            dot_a = 1.0 - smoothstep(-aa, aa, d_dot)
            if dot_a > 0.0:
                color = blend_over(color, (0.18, 0.95, 0.68, dot_a))

            r8 = int(clamp(color[0]) * 255 + 0.5)
            g8 = int(clamp(color[1]) * 255 + 0.5)
            b8 = int(clamp(color[2]) * 255 + 0.5)
            a8 = int(clamp(color[3]) * 255 + 0.5)
            row.extend((r8, g8, b8, a8))
        rows.append(bytes(row))

    return encode_png(size, size, b"".join(rows))


def png_chunk(chunk_type, data):
    chunk = chunk_type + data
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + chunk + struct.pack("!I", crc)


def encode_png(width, height, raw_data):
    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    compressed = zlib.compress(raw_data, level=9)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", compressed)
        + png_chunk(b"IEND", b"")
    )


def main():
    out_dir = os.path.join(os.path.dirname(__file__), "..", "extension", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in (16, 32, 48, 128):
        path = os.path.join(out_dir, f"icon{size}.png")
        with open(path, "wb") as f:
            f.write(render_icon(size))
        print(f"Generated {path}")


if __name__ == "__main__":
    main()
