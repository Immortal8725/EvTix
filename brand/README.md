# Azantix trial palette

This is a review direction for the owner. It does not replace the gold and ember palette on `cursor/social-ux-colour-402b` until it is approved.

The wordmark and interface use **Outfit** (SIL Open Font License), a geometric sans. The master wordmark is Outfit Medium. Under it, the lockup reads **Access, Elevated.** in Outfit Medium, then the smaller descriptor **Tickets · Events · Nightlife** in Outfit Regular. UI headings use Outfit at weight 600. The A is a custom open chevron, not the font’s A, with a small blue-to-violet triangle in the opening. The X, the triangle, and the underline use the same left-to-right gradient. The slogan stays off the app icon.

## Files

| File | Use |
| --- | --- |
| `wordmark-light.svg` | Navy wordmark for off-white |
| `wordmark-dark.svg` | White wordmark for deep navy |
| `wordmark-light-tagline.svg` | Light lockup: wordmark, “Access, Elevated.”, then “Tickets · Events · Nightlife” |
| `wordmark-dark-tagline.svg` | Dark lockup in the same order |
| `app-icon.svg` | Ribbon A joined to a small x on a navy rounded square |

PNG masters (`app-icon-512.png`, `app-icon-48.png`, and the wordmark PNGs) are rendered from those SVGs. Product apps copy the rasters they need for favicons, splash screens, and mail.

## Palette

| Role | Hex | Where it is used |
| --- | --- | --- |
| Deep navy | `#0B1026` | Page background, wordmark on light, WhatsApp label, map pin fill |
| Charcoal | `#1C2230` | Cards |
| Electric blue | `#1E6BFF` | Primary fill, left end of the action gradient |
| Violet | `#7B3FF2` | Right end of the action gradient, secondary fill |
| Accent text | `#7EB6FF` | Links, prices, and kickers on navy |
| Accent on light | `#1248C8` | The same role on the off-white campus and map sheet |
| Muted | `#C5D0E6` | Secondary text on navy |
| Success | `#5CC98D` | Confirmations |
| Warning | `#FBBF24` | Holds and cautions |
| Error | `#FF6B5E` | Failures |
| WhatsApp | `#25D366` | Share button, with a navy label |
| Off-white | `#F6F4EF` | Light lockup and the outdoor map sheet |
| White | `#FFFFFF` | Text on navy, and labels on blue or violet |

`#1E6BFF` as text on navy is 4.12:1, under WCAG AA, so it is a fill only. Text on navy uses `#7EB6FF`.

Primary actions use a gradient from `#1E6BFF` to `#7B3FF2` with white type, or solid `#1E6BFF` with white type. White stays at or above 4.5:1 on every stop of that gradient, including the midpoint `#4C55F8`.

## Contrast

Ratios are for normal text (AA is 4.5:1) unless noted. Map checks use a light land tile `#F2EFE9` and a water tile `#AAD3DF`. Graphical marks use the 3:1 non-text bar.

| Pair | Ratio | Result |
| --- | --- | --- |
| White on `#1E6BFF` | 4.56 | Pass |
| White on `#7B3FF2` | 5.48 | Pass |
| White on gradient midpoint `#4C55F8` | 5.30 | Pass |
| `#1E6BFF` on `#0B1026` | 4.12 | Fail for text, so not used as text |
| `#7B3FF2` on `#0B1026` | 3.44 | Fail for text, so not used as text |
| `#7EB6FF` on `#0B1026` | 8.98 | Pass |
| `#7EB6FF` on `#1C2230` | 7.59 | Pass |
| White on `#0B1026` | 18.81 | Pass |
| White on `#1C2230` | 15.90 | Pass |
| `#C5D0E6` on `#0B1026` | 12.13 | Pass |
| `#C5D0E6` on `#1C2230` | 10.25 | Pass |
| `#5CC98D` success on `#0B1026` | 9.13 | Pass |
| `#5CC98D` on `#1C2230` | 7.72 | Pass |
| `#FBBF24` warning on `#0B1026` | 11.27 | Pass |
| `#FBBF24` on `#1C2230` | 9.52 | Pass |
| `#FF6B5E` error on `#0B1026` | 6.73 | Pass |
| `#FF6B5E` on `#1C2230` | 5.69 | Pass |
| `#0B1026` on `#25D366` | 9.48 | Pass (WhatsApp label) |
| White on `#25D366` | 1.98 | Fail, so the label stays navy |
| `#1248C8` on `#F6F4EF` | 6.86 | Pass |
| `#0B1026` on `#F6F4EF` | 17.11 | Pass |
| White on `#24563B` | 8.50 | Pass (success badge) |
| White on `#1558E0` | 5.99 | Pass (map count) |
| `#1558E0` on land `#F2EFE9` | 5.22 | Pass |
| `#1558E0` on water `#AAD3DF` | 3.74 | Pass for a mark (3:1) |
| `#7B3FF2` on land | 4.77 | Pass |
| `#7B3FF2` on water | 3.41 | Pass for a mark |
| `#5B21B6` on land / water | 7.83 / 5.60 | Pass |
| `#BE185D` on land / water | 5.26 / 3.76 | Pass for a mark |
| `#0B1026` pin on land / water | 16.39 / 11.73 | Pass |

The heat ramp is `#1558E0` → `#7B3FF2` → `#5B21B6` → `#BE185D`. Brand blue `#1E6BFF` is 2.84:1 on water, so the cool stop is the darker electric blue `#1558E0`. Pins are a navy disc with a `#1558E0` ring. The count is white on `#1558E0`.

Borders use `#6A7896` (4.25:1 on navy, 3.59:1 on charcoal), which clears the 3:1 UI-component bar.
