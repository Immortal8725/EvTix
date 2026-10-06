# Azantix gold trial

Gold and black is the default theme. Navy (`brand/navy/`) is the second theme a person can switch to in the product. The app icon, splash screens, OG and Story images, and email stay on this gold set.

Trial brand direction for review. It does not replace the open draft on `cursor/social-ux-colour-402b`.

The wordmark is **Montserrat Medium** (SIL Open Font License, see `OFL-Montserrat.txt`). Outfit stays the UI face. The A is not the Montserrat glyph: it is an open chevron with no crossbar and a small filled triangle in the counter. Foil gradients use champagne `#E8D3A8`, bright gold `#D4AF37`, and bronze `#A8771F`. `wordmark-flat.svg` and `app-icon-flat.svg` are the single-colour gold versions. `wordmark-mono.svg` and `app-icon-mono.svg` are one ink colour for small sizes.

Lockup order: **AZANTIX**, then **Access, Elevated.**, then the small descriptor **Tickets · Events · Nightlife**. The slogan is not on the app icon.

| File | Use |
| --- | --- |
| `wordmark.svg` | Header. Gold foil, transparent ground. |
| `wordmark-flat.svg` | Small UI, including the ticket frame. |
| `wordmark-dark.svg` / `wordmark-light.svg` | Wordmark only, on near-black and off-white. |
| `wordmark-*-tagline.svg` | Wordmark and “Access, Elevated.” |
| `wordmark-*-full.svg` | Wordmark, slogan, and descriptor. |
| `wordmark-slogan.svg` | Transparent lockup for splash screens. |
| `app-icon.svg` | Gold AX on a black rounded square. No slogan. |
| `app-icon-48.png` / `app-icon-512.png` | Favicon and store sizes. 48 px uses the flat icon so the triangle still reads. |

## Palette

| Role | Hex | Notes |
| --- | --- | --- |
| Near-black ground | `#0B0B0B` | Page background. |
| Charcoal card | `#1A1A1A` | Cards and sheets. |
| Off-white | `#F7F4EF` | Primary text on dark. Light lockup ground is `#F6F4EF`. |
| Champagne | `#E8D3A8` | Secondary text on dark. |
| Bright gold | `#D4AF37` | Primary buttons and accents. |
| Bronze | `#A8771F` | Foil shadow and the ticket frame. |
| White | `#FFFFFF` | QR well, so the code still scans. |
| Success | `#5CC98D` | Green. Not gold. |
| Warning | `#FF8A3D` | Safety orange. Not metallic gold. |
| Error | `#FF6B5E` | Coral. Not gold. |
| WhatsApp | `#25D366` | Unchanged. Label is `#0B0B0B`. |

Map heat is a bronze ramp (`#8A5A12`, `#6B4A10`, `#5C3A0C`, `#3E2708`) drawn source-over, so it stains pale OpenStreetMap tiles instead of washing out. Pins are a black core, a gold ring, and a black outer halo. The count is black on gold.

## Contrast

Ratios are WCAG 2.x. AA is 4.5:1 for normal text and 3:1 for large text and UI parts. Pairs below are the ones the interface actually uses.

| Pair | Ratio | Result |
| --- | --- | --- |
| `#F7F4EF` text on `#0B0B0B` | 17.94 | AA |
| `#F7F4EF` text on `#1A1A1A` cards | 15.86 | AA |
| `#E8D3A8` secondary text on `#0B0B0B` | 13.42 | AA |
| `#E8D3A8` secondary text on `#1A1A1A` | 11.86 | AA |
| `#D4AF37` gold text on `#0B0B0B` | 9.36 | AA |
| `#D4AF37` gold text on `#1A1A1A` | 8.28 | AA |
| `#0B0B0B` label on `#D4AF37` button | 9.36 | AA |
| `#0B0B0B` label on `#E8D3A8` hover | 13.42 | AA |
| `#0B0B0B` label on `#25D366` WhatsApp | 9.92 | AA |
| `#5CC98D` success on `#0B0B0B` | 9.55 | AA |
| `#FF8A3D` warning on `#0B0B0B` | 8.39 | AA |
| `#0B0B0B` label on `#FF8A3D` warning button | 8.39 | AA |
| `#FF6B5E` error on `#0B0B0B` | 7.05 | AA |
| `#1A1A1A` slogan on `#F6F4EF` light lockup | 15.86 | AA |
| `#6B4A10` gold text on `#F7F4EF` (map / light UI) | 7.33 | AA |
| `#A08050` border on `#0B0B0B` | 5.34 | AA |
| `#A08050` border on `#1A1A1A` | 4.72 | AA |
| `#F7F4EF` on scanner green `#145C38` | 7.31 | AA |
| `#F7F4EF` on scanner warning `#8A3410` | 7.42 | AA |
| `#FFFFFF` on scanner error `#7A1F1A` | 10.30 | AA |
| Pin `#0B0B0B` on OSM land `#F2EFE9` | 17.15 | AA |
| Pin `#0B0B0B` on OSM water `#AAD3DF` | 12.27 | AA |
| Heat `#8A5A12` on OSM land `#F2EFE9` | 5.15 | AA |
| Heat `#6B4A10` on OSM land `#F2EFE9` | 7.01 | AA |
| Heat `#5C3A0C` on OSM land `#F2EFE9` | 8.86 | AA |
| Heat `#5C3A0C` on OSM water `#AAD3DF` | 6.34 | AA |
| Count `#0B0B0B` on `#D4AF37` | 9.36 | AA |

The light lockup keeps the sheet’s metallic gold wordmark on off-white. That pair is about **1.92:1**, under AA, and it is only the decorative wordmark. The slogan and descriptor on that lockup are charcoal and bronze, and every product text pair above passes AA. Bright gold is not used as small text on the light map.

## Navy theme

Navy is optional. Lockups live in `brand/navy/`. The header swaps to the white wordmark on deep navy. Accent text is `#7EB6FF`. Primary fills run `#1E6BFF` to `#7B3FF2` with white labels. `#1E6BFF` and `#7B3FF2` are not used as text on navy (4.12:1 and 3.44:1). Heat runs `#1558E0`, `#7B3FF2`, `#5B21B6`, `#BE185D`. Pins are a navy disc, a `#1558E0` ring, and a white count.

| Pair | Ratio | Result |
| --- | --- | --- |
| `#FFFFFF` on `#1E6BFF` fill | 4.56 | AA |
| `#FFFFFF` on `#7B3FF2` fill | 5.48 | AA |
| `#FFFFFF` on gradient midpoint `#4C55F8` | 5.30 | AA |
| `#7EB6FF` text on `#0B1026` | 8.98 | AA |
| `#7EB6FF` text on `#1C2230` | 7.59 | AA |
| `#C5D0E6` secondary text on `#0B1026` | 12.13 | AA |
| `#0B1026` label on `#25D366` | 9.48 | AA |
| `#FFFFFF` on `#25D366` | 1.98 | Fail, so the label stays navy |
| `#1248C8` text on `#F6F4EF` | 6.86 | AA |
| `#FFFFFF` count on `#1558E0` | 5.99 | AA |
| Pin `#0B1026` on OSM land `#F2EFE9` | 16.39 | AA |
