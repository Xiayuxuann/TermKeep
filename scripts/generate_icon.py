"""Generate a crisp multi-resolution TermKeep icon (.ico and .png) using Pillow."""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw


def draw_termkeep_icon(size: int = 256) -> Image.Image:
    """Draw a clean rounded-square gradient badge with a stylized TK + bookmark/spark motif."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = int(size * 0.06)
    radius = int(size * 0.22)

    # Create diagonal deep-indigo to teal-cyan gradient
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = grad.load()
    c1 = (59, 130, 246)   # vibrant blue
    c2 = (99, 102, 241)   # indigo
    c3 = (14, 165, 233)   # sky cyan
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2.0 * max(1, size - 1))
            if t < 0.5:
                k = t * 2.0
                r = int(c2[0] * (1 - k) + c1[0] * k)
                g = int(c2[1] * (1 - k) + c1[1] * k)
                b = int(c2[2] * (1 - k) + c1[2] * k)
            else:
                k = (t - 0.5) * 2.0
                r = int(c1[0] * (1 - k) + c3[0] * k)
                g = int(c1[1] * (1 - k) + c3[1] * k)
                b = int(c1[2] * (1 - k) + c3[2] * k)
            px[x, y] = (r, g, b, 255)

    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=radius, fill=255)
    img.paste(grad, (0, 0), mask)

    # Subtle inner border highlight
    draw = ImageDraw.Draw(img)
    border_w = max(2, size // 64)
    draw.rounded_rectangle(
        [pad + border_w, pad + border_w, size - pad - border_w, size - pad - border_w],
        radius=max(4, radius - border_w),
        outline=(255, 255, 255, 70),
        width=border_w,
    )

    # Draw crisp geometric "T" (left) and stylized "K" / shield-accent (right)
    white = (255, 255, 255, 250)
    amber = (253, 224, 71, 255)  # highlight pill accent representing preserved term

    # T horizontal bar
    t_top = int(size * 0.27)
    t_bar_h = int(size * 0.11)
    t_left = int(size * 0.20)
    t_right = int(size * 0.54)
    draw.rounded_rectangle([t_left, t_top, t_right, t_top + t_bar_h], radius=t_bar_h // 2, fill=white)

    # T vertical stem
    t_cx = (t_left + t_right) // 2
    t_stem_w = int(size * 0.115)
    t_bot = int(size * 0.74)
    draw.rounded_rectangle(
        [t_cx - t_stem_w // 2, t_top, t_cx + t_stem_w // 2, t_bot],
        radius=t_stem_w // 3,
        fill=white,
    )

    # K stem
    k_left = int(size * 0.57)
    k_stem_w = int(size * 0.105)
    draw.rounded_rectangle([k_left, t_top, k_left + k_stem_w, t_bot], radius=k_stem_w // 3, fill=white)

    # K upper & lower diagonals (thick polygons)
    k_mid_y = (t_top + t_bot) // 2
    k_join_x = k_left + int(k_stem_w * 0.7)
    k_right = int(size * 0.81)
    arm_t = int(size * 0.095)
    draw.polygon(
        [
            (k_join_x, k_mid_y - arm_t // 2),
            (k_right - arm_t, t_top),
            (k_right, t_top),
            (k_join_x + arm_t, k_mid_y + arm_t // 4),
        ],
        fill=amber,
    )
    draw.polygon(
        [
            (k_join_x + arm_t // 4, k_mid_y - arm_t // 4),
            (k_right, t_bot),
            (k_right - arm_t, t_bot),
            (k_join_x, k_mid_y + arm_t // 2),
        ],
        fill=white,
    )

    # Small golden highlight underline pill at bottom-left
    pill_y = int(size * 0.80)
    pill_h = max(4, int(size * 0.055))
    draw.rounded_rectangle(
        [t_left, pill_y, t_right, pill_y + pill_h],
        radius=pill_h // 2,
        fill=amber,
    )

    return img


def main() -> None:
    root = Path(__file__).resolve().parent.parent / "assets"
    root.mkdir(parents=True, exist_ok=True)

    base = draw_termkeep_icon(256)
    base.save(root / "icon.png", format="PNG")
    base.save(
        root / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated icons in {root}")


if __name__ == "__main__":
    main()
