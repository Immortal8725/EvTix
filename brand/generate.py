#!/usr/bin/env python3
"""Build Azantix gold lockup SVGs from Montserrat Medium outlines.

The A is not the font glyph. It is an open chevron (no crossbar) with a
small filled triangle in the counter, matching the brand sheet.
"""

from __future__ import annotations

from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent
MEDIUM = Path("/tmp/Montserrat-Medium.ttf")
SEMIBOLD = Path("/tmp/Montserrat-SemiBold.ttf")

# Brand sheet colours.
NEAR_BLACK = "#0B0B0B"
OFF_WHITE = "#F6F4EF"
CHAMPAGNE = "#E8D3A8"
GOLD = "#D4AF37"
BRONZE = "#A8771F"
INK = "#1A1A1A"
WHITE = "#FFFFFF"

WORD = "AZANTIX"
SLOGAN = "Access, Elevated."
DESCRIPTOR = "Tickets · Events · Nightlife"
TRACKING = 150  # extra units between wordmark letters (0.15em)
CAP = 700
A_ADVANCE = 732


def font_path(font: TTFont, char: str) -> tuple[str, int]:
    glyph_set = font.getGlyphSet()
    name = font.getBestCmap()[ord(char)]
    pen = SVGPathPen(glyph_set)
    glyph_set[name].draw(pen)
    return pen.getCommands(), glyph_set[name].width


def chevron_a() -> str:
    """Open A in font space (y up). Stroke is constant; the triangle is filled."""
    # Centerline feet sit a little above the baseline so the stroke ends on it.
    return (
        '<path d="M 78 18 L 366 612 L 654 18" fill="none" '
        'stroke="{fill}" stroke-width="108" stroke-linejoin="miter" '
        'stroke-linecap="butt" stroke-miterlimit="3"/>'
        '<path d="M 366 468 L 312 372 L 420 372 Z" fill="{fill}"/>'
    )


def foil_defs(gradient_id: str) -> str:
    return f'''<linearGradient id="{gradient_id}" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="760">
      <stop offset="0" stop-color="#F4E8CC"/>
      <stop offset="0.22" stop-color="{CHAMPAGNE}"/>
      <stop offset="0.48" stop-color="{GOLD}"/>
      <stop offset="0.78" stop-color="#C4962C"/>
      <stop offset="1" stop-color="{BRONZE}"/>
    </linearGradient>
    <linearGradient id="{gradient_id}-sheen" gradientUnits="userSpaceOnUse" x1="0" y1="180" x2="0" y2="340">
      <stop offset="0" stop-color="{WHITE}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="{WHITE}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="{WHITE}" stop-opacity="0"/>
    </linearGradient>'''


def wordmark_group(font: TTFont, fill: str, tracking: int = TRACKING) -> tuple[str, int]:
    parts: list[str] = []
    x = 0
    for char in WORD:
        if char == "A":
            body = chevron_a().replace("{fill}", fill)
            parts.append(f'<g transform="translate({x} 0)">{body}</g>')
            x += A_ADVANCE + tracking
            continue
        commands, width = font_path(font, char)
        parts.append(
            f'<g transform="translate({x} 0)"><path d="{commands}" fill="{fill}"/></g>'
        )
        x += width + tracking
    width = x - tracking
    # Font y-up, parked on a baseline that the outer SVG flips.
    group = f'<g transform="translate(0 {CAP}) scale(1 -1)">{"".join(parts)}</g>'
    return group, width


def text_line(font: TTFont, text: str, fill: str, scale: float, tracking: float) -> tuple[str, float]:
    """One line of Montserrat, origin at the top of the caps, y growing downward."""
    parts: list[str] = []
    x = 0.0
    space = 340 * scale
    for char in text:
        if char == " ":
            x += space
            continue
        commands, width = font_path(font, char)
        parts.append(
            f'<g transform="translate({x:.2f} 0) scale({scale:.4f} -{scale:.4f})">'
            f'<path d="{commands}" fill="{fill}"/></g>'
        )
        x += width * scale + tracking
    width = max(0.0, x - tracking)
    svg = f'<g transform="translate(0 {CAP * scale:.2f})">{"".join(parts)}</g>'
    return svg, width


def fit_line(font: TTFont, text: str, fill: str, target: float, tracking_em: float) -> tuple[str, float, float]:
    scale = 0.3
    tracking = tracking_em * 1000 * scale
    svg, width = text_line(font, text, fill, scale, tracking)
    for _ in range(6):
        if width <= 1:
            break
        scale *= target / width
        tracking = tracking_em * 1000 * scale
        svg, width = text_line(font, text, fill, scale, tracking)
    return svg, width, CAP * scale


def lockup_svg(
    *,
    background: str | None,
    word_fill: str,
    slogan_fill: str | None,
    descriptor_fill: str | None,
    rule_fill: str | None,
    flat: bool,
) -> str:
    font = TTFont(str(MEDIUM))
    gradient = word_fill == "url(#foil)"
    word, word_width = wordmark_group(font, word_fill)
    pad_x = 96
    pad_top = 96
    cursor = pad_top + CAP
    lines = ""
    if slogan_fill:
        cursor += 72
        rule_w = max(180, word_width * 0.12)
        rule_x = pad_x + (word_width - rule_w) / 2
        lines += f'<rect x="{rule_x:.2f}" y="{cursor:.2f}" width="{rule_w:.2f}" height="7" rx="3" fill="{rule_fill}"/>'
        cursor += 56
        slogan, slogan_w, slogan_h = fit_line(font, SLOGAN, slogan_fill, word_width * 0.62, 0.045)
        left = pad_x + (word_width - slogan_w) / 2
        lines += f'<g transform="translate({left:.2f} {cursor:.2f})">{slogan}</g>'
        cursor += slogan_h
        if descriptor_fill:
            cursor += 48
            desc, desc_w, desc_h = fit_line(font, DESCRIPTOR, descriptor_fill, word_width * 0.78, 0.18)
            left = pad_x + (word_width - desc_w) / 2
            lines += f'<g transform="translate({left:.2f} {cursor:.2f})">{desc}</g>'
            cursor += desc_h
    height = cursor + 96
    width = word_width + pad_x * 2
    bg = f'<rect width="{width:.0f}" height="{height:.0f}" fill="{background}"/>' if background else ""
    defs = foil_defs("foil") if gradient else ""
    sheen = ""
    if gradient and not flat:
        sheen_group, _ = wordmark_group(font, "url(#foil-sheen)")
        sheen = f'<g transform="translate({pad_x} {pad_top})">{sheen_group}</g>'
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.0f} {height:.0f}" fill="none">
  <defs>{defs}</defs>
  {bg}
  <g transform="translate({pad_x} {pad_top})">{word}</g>
  {sheen}
  {lines}
</svg>
'''


def icon_svg(fill: str, flat: bool) -> str:
    font = TTFont(str(SEMIBOLD))
    x_path, x_width = font_path(font, "X")
    # Cap height inside a 512 tile, with room for the rounded corners.
    scale = 0.30
    a_advance = A_ADVANCE * scale
    gap = 28
    x_advance = x_width * scale
    block = a_advance + gap + x_advance
    origin_x = (512 - block) / 2
    baseline = 256 + (CAP * scale) / 2
    a = chevron_a().replace("{fill}", fill)
    gradient = fill == "url(#foil)"
    defs = ""
    if gradient:
        defs = f'''<linearGradient id="foil" gradientUnits="userSpaceOnUse" x1="96" y1="120" x2="420" y2="400">
      <stop offset="0" stop-color="#F6EBD2"/>
      <stop offset="0.35" stop-color="{CHAMPAGNE}"/>
      <stop offset="0.62" stop-color="{GOLD}"/>
      <stop offset="1" stop-color="{BRONZE}"/>
    </linearGradient>'''
    sheen = ""
    if gradient and not flat:
        sheen = f'''<g transform="translate({origin_x:.2f} {baseline:.2f}) scale({scale} -{scale})" opacity="0.35">
      <path d="M 78 18 L 366 612 L 654 18" fill="none" stroke="{WHITE}" stroke-width="40" stroke-linejoin="miter" stroke-linecap="butt"/>
    </g>'''
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>{defs}</defs>
  <rect width="512" height="512" rx="112" fill="{NEAR_BLACK}"/>
  <g transform="translate({origin_x:.2f} {baseline:.2f}) scale({scale} -{scale})">{a}</g>
  <g transform="translate({origin_x + a_advance + gap:.2f} {baseline:.2f}) scale({scale} -{scale})">
    <path d="{x_path}" fill="{fill}"/>
  </g>
  {sheen}
</svg>
'''


def icon_mono_svg(fill: str) -> str:
    """Single-colour AX with no tile, for monochrome and small stamps."""
    font = TTFont(str(SEMIBOLD))
    x_path, x_width = font_path(font, "X")
    scale = 1
    a = chevron_a().replace("{fill}", fill)
    gap = 80
    width = A_ADVANCE + gap + x_width
    height = CAP + 40
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">
  <g transform="translate(0 {CAP + 20}) scale(1 -1)">{a}</g>
  <g transform="translate({A_ADVANCE + gap} {CAP + 20}) scale(1 -1)">
    <path d="{x_path}" fill="{fill}"/>
  </g>
</svg>
'''


def main() -> None:
    specs = {
        "wordmark-dark.svg": dict(background=NEAR_BLACK, word_fill="url(#foil)", slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=False),
        "wordmark-light.svg": dict(background=OFF_WHITE, word_fill="url(#foil)", slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=False),
        "wordmark-dark-tagline.svg": dict(background=NEAR_BLACK, word_fill="url(#foil)", slogan_fill=GOLD, descriptor_fill=None, rule_fill=GOLD, flat=False),
        "wordmark-light-tagline.svg": dict(background=OFF_WHITE, word_fill="url(#foil)", slogan_fill=INK, descriptor_fill=None, rule_fill="#6B4A10", flat=False),
        "wordmark-slogan.svg": dict(background=None, word_fill="url(#foil)", slogan_fill=GOLD, descriptor_fill=CHAMPAGNE, rule_fill=GOLD, flat=False),
        "wordmark-dark-full.svg": dict(background=NEAR_BLACK, word_fill="url(#foil)", slogan_fill=GOLD, descriptor_fill=CHAMPAGNE, rule_fill=GOLD, flat=False),
        "wordmark-light-full.svg": dict(background=OFF_WHITE, word_fill="url(#foil)", slogan_fill=INK, descriptor_fill="#6B4A10", rule_fill="#6B4A10", flat=False),
        "wordmark.svg": dict(background=None, word_fill="url(#foil)", slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=False),
        "wordmark-flat.svg": dict(background=None, word_fill=GOLD, slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=True),
        "wordmark-mono.svg": dict(background=None, word_fill=INK, slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=True),
        "wordmark-mono-light.svg": dict(background=None, word_fill=WHITE, slogan_fill=None, descriptor_fill=None, rule_fill=None, flat=True),
    }
    for name, kwargs in specs.items():
        (ROOT / name).write_text(lockup_svg(**kwargs), encoding="utf-8")
        print(name)
    (ROOT / "app-icon.svg").write_text(icon_svg("url(#foil)", flat=False), encoding="utf-8")
    (ROOT / "app-icon-flat.svg").write_text(icon_svg(GOLD, flat=True), encoding="utf-8")
    (ROOT / "app-icon-mono.svg").write_text(icon_mono_svg(INK), encoding="utf-8")
    (ROOT / "app-icon-mono-light.svg").write_text(icon_mono_svg(WHITE), encoding="utf-8")
    print("icons")


if __name__ == "__main__":
    main()
