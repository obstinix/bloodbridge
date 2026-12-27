# What to bring back from 3bed120

Measured in Chrome at 1440, 768 and 390 px. Screenshots are in `screenshots/` on this computer: `old`, `old-intended` (with hidden parts shown) and `main`.

## Look

- Canvas `#080808`, raised `#111111`, high `#181818`, overlay `#202020`; hairlines `#1E1E1E`, `#2A2A2A`, `#383838`.
- Crimson `#C41E3A`, with deep, soft and two transparent versions. Ink `#F4F0EC` and `#BFBAB4`.
- Blood groups: A amber `#E8A838`, B blue `#38A8E8`, AB violet `#9B59E8`, O crimson. O- is a filled badge; the others are outlined.
- Stock: critical crimson, low orange `#E8821A`, adequate green `#27AE60`, surplus blue `#2980B9`.
- Instrument Serif italic for headlines and large numbers, Bricolage Grotesque for text, JetBrains Mono for small capitals, figures and labels.
- Square, uppercase buttons; pill-shaped filters; cards with 10 to 16 px corners; a 3 px coloured edge on the left for status.
- Sections alternate between canvas and raised.

## Landing page

- Hero: dotted background, five circuit lines with angled steps, three pulsing dots, outlined badge, two-line headline with crimson "Counts.", two buttons, three-figure panel.
- Ticker on the hero's bottom edge: fixed label, coloured dots, groups in bold.
- Four large italic totals with dividers.
- Three step cards with an icon box, a faint oversized number and dashed connectors.
- Stock grid beside its heading and legend, with three sort buttons.
- Request cards with a pulsing edge when critical, eight type cards, large italic quote, name strip, dark red call to action, four-column footer.

## Signed-in pages

- Fixed blurred top bar with a crimson underline on the active link.
- Sidebar, 240 px or 64 px: initials, role in crimson, active item with a crimson edge, scrolling activity feed, log out, collapse button.
- Donor card: dark red glow, crimson stripe, faint oversized group, moving sheen, QR code. The second card flips.
- Impact ring, badges with a glow when earned, 53-week heatmap, timeline with coloured dots.
- Podium with the winner raised, matrix with cross highlighting and tooltips, small alert charts, forecast with a shaded band.

## Motion

| Name | Where | Timing |
|---|---|---|
| Circuit lines, dots | Hero, sign-in | 6 to 14 s loops, 2 s pulse |
| Ticker | Hero | 28 s loop |
| Count up | Totals, impact | 1 to 2 s, slowing at the end |
| Reveal and stagger | Sections, cards | 400 ms, 80 ms apart |
| Tilt | Stat cards, donor card | 6 degrees, 400 ms return |
| Bar fill, flash on change | Stock bars | 600 ms |
| Pulse | Critical bars, dots, card edges, Live badge | 1.2 to 1.8 s |
| Banner slide and draining bar | Emergency banner | 8 s |
| Impact ring | Impact page | 1.6 s |
| Card flip, sheen | Donor card | 600 ms, 6 s |
| Sidebar feed | Sidebar | 8 s loop |
| Lift and glow on hover | Request cards, rare cards, donor card | 220 ms, 2 px |
| Page change | Every route | 220 ms out, 280 ms in |
| Typing dots, toast, skeleton shimmer, map fly-to | Assistant, settings, tables, map | 0.3 to 1.5 s |

`ChatWidget`, a floating chat button, exists in the code but no page used it. The toast's animation was never defined, so it did not move.

## Faults found in the old site

| Fault | Where | Cause |
|---|---|---|
| Cards that never appear | 11 on the landing page (3 steps, 8 types), 4 rare types, 3 on impact, all 5 alerts | They wait for a scroll signal that is only sent to their parent |
| Whole page crashes | Analytics, for administrators | React hooks called after an early return |
| Banner covers the page title | Every page tested with a title at the top, plus the sidebar profile; 44 px high, 65 px on a phone | It is fixed on top and nothing makes room for it |
| Banner inside the embedded widget | `/widget/embed` | It is in the root layout |
| Filter covers two hospitals | Map, at 1440 and 390 px | It is positioned over the list |
| Sidebar covers the content | Every dashboard at 390 px | It stays open, 240 px wide |
| Map barely visible | 390 px | The list takes 320 px |
| Sideways scrolling | Rare blood (246 px) and widget (94 px) at 390 px | Fixed widths |
| No top bar | Compatibility, rare blood, widget | Never added |
| Matrix highlight is wrong | Compatibility | Rows and columns swapped |
| Ring chart squashed, legend on top of it | Analytics | Column too narrow |
| Low contrast | Grey `#7A7570` is 3.9 to 4.4 to 1; `#4A4540` is about 2 to 1; crimson text is 3.0 to 3.4 to 1 | Small text needs 4.5 to 1. Slightly lighter shades for text only; fills stay the same |
