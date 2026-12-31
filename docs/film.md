# The film

One unbroken shot, from inside a blood vessel to a bag that someone will receive. This file is the shot list. It is written before anything is built, and it is changed when a decision changes.

## Scale and rules

- One unit is 10 µm. A red cell is 0.78 units across. The first vessel is 9 units wide (90 µm, a small vein).
- Red cell: `t(r) = sqrt(1 - (r/R)²) × (0.81 + 7.83 (r/R)² - 4.39 (r/R)⁴)`, R = 3.91 µm. The dimple is 0.81 µm thick and the rim 2.57 µm, a ratio of 0.316. Fischer gives 0.314 for the Evans-Fung cell.
- Blood is red in every group. Amber, blue and white belong to the markers on the surface, the labels and the tags.
- Red cells fill the middle. A clear layer about 3 µm thick lies along the wall. Platelets and white cells keep near it.
- The flow is slower than life, and the markers are larger than life. The page says so.
- One value, `p` from 0 to 7, drives the camera, the cells and the words in the same frame. Nothing eases a second time.
- Every tenth of a screen of scrolling moves something. The camera's speed is never zero, not even at rest.

## What went wrong before

The camera stood still for more than half of the scroll. Words moved with the page and the scene followed later, so they slid over each other. Two sections were pinned while nothing changed. Streams were flat, cells left them, and blood was yellow, blue and purple.

## The seven chapters

Word and subject areas are parts of the window: left, top, right, bottom. They never touch. Phones put the subject above and the words below. The numbers are in `AREAS` in `frontend/src/film/shots.ts`, where the page, the camera and the tests all read them.

### 1. Inside (p 0 to 1)
- **Lens:** 26 mm, f/2, focus at 5 units.
- **Camera:** drifts downstream, slower than the cells, a third of the way out from the middle. The vessel bends gently to the right, so the far end is out of sight and light comes round the bend.
- **Light:** warm and strong from ahead, through the blood. Cells near the lens are dark shapes with glowing edges. Far ones melt into red haze.
- **Moves:** everything, at each cell's own speed. A soft pulse passes about once a second.
- **Touch:** the pointer parts the cells. They swirl behind it and close again.
- **Words:** "Every Second Counts." One line, two buttons, the notice.
- **Becomes 2:** one cell ahead drifts towards the middle. The camera chooses it and speeds up to match.

### 2. One cell (p 1 to 2)
- **Lens:** 26 to 85 mm, f/1.4. Focus tightens onto the cell.
- **Camera:** falls in beside it. Because both now move at the same speed, the rush around them seems to slow.
- **Light:** closer and brighter, from behind and to the left. The thin middle glows orange, the thick rim stays deep red.
- **Moves:** the cell turns slowly and flexes. Neighbours slide past, out of focus.
- **Touch:** choose a blood group. Markers sink into the membrane and others rise. The choice is remembered.
- **Words:** "Yours carries a signature."
- **Becomes 3:** the camera backs away through the wall. The lining passes the lens.

### 3. Eight streams (p 2 to 3.2)
- **Lens:** 45 mm, f/4.
- **Camera:** pulls back until eight vessels come out of the haze, side by side. All stand at nearly the same distance, so a wider vessel on the screen always means more blood.
- **Light:** a large soft light from behind and above, a warm edge from the left.
- **Moves:** cells flow inside every vessel. Width and crowding are units held against the target.
- **Touch:** point at a vessel. It comes forward, those it can give to are lit, and its units and state are shown.
- **Words:** "Eight streams." The groups and their units, each tied to its own vessel.
- **Becomes 4:** the vessel of the chosen group comes to the camera until its wall fills the frame.

### 4. The touch (p 3.2 to 4.2)
- **Lens:** 60 mm, f/2.8.
- **Camera:** comes to rest beside the open vessel, still drifting with the flow.
- **Light:** cools slightly from the moment of the touch.
- **Moves:** the lining dents. A pale bloom of round and rod-shaped bacteria spreads from the point and is carried away. Cells near it dull and clump.
- **Touch:** mouse, finger or the button "Touch the blood". It happens by itself when the story goes on without it. "Start again" undoes it.
- **Words:** "Go on. Touch it." Then: "One touch is enough. That is why blood stays sealed from arm to bag."
- **Becomes 5:** the flow slows and the camera follows the bloom downstream.

### 5. The test (p 4.2 to 5.1)
- **Lens:** 50 mm, f/4.
- **Camera:** travels with a thin plane of light that crosses the vessel.
- **Light:** cool, clinical, still not dark.
- **Moves:** five markers appear as the light passes: HIV, hepatitis B, hepatitis C, syphilis, malaria. The unit is sealed off and taken out.
- **Words:** "And some things no one can see." Then: "Every unit is tested. If there is any doubt, it is thrown away."
- **Care:** the touch and the five infections are separate things. The infections were never caused by the touch, and the page says that they arrive in the blood itself. This is not shown as anyone's result.
- **Becomes 6:** the gap left in the stream widens until it is all there is.

### 6. The bridge (p 5.1 to 6.1)
- **Lens:** 35 mm, f/4.
- **Camera:** glides sideways across the gap.
- **Light:** near dark, with both vessels lit from inside.
- **Moves:** suitable cells leave the donor's side and cross in an arch made only of flow.
- **Touch:** choose another open request.
- **Words:** "A gap only a donor can close." The request, from the API.
- **Becomes 7:** the camera joins the crossing cells, into the needle and up the tube.

### 7. Give (p 6.1 to 7)
- **Lens:** 50 mm, f/2.8.
- **Camera:** comes out of the tube into the bag, through its skin and into the room, then settles in front of it.
- **Light:** daylight from a window on the left. Warm white walls.
- **Moves:** the bag fills slowly. The donor card lies in front.
- **Touch:** turn the card over.
- **Words:** "Someone gave this." Real totals and the call to action. Open requests, the privacy promise and the sources follow in the same daylight.

## Sources, opened and read

- Five mandatory tests in India: https://dghs.mohfw.gov.in/bts.php
- Donor skin is the main source of bacteria: https://pmc.ncbi.nlm.nih.gov/articles/PMC9141022/
- Diverting the first part of a donation lowers contamination: https://pmc.ncbi.nlm.nih.gov/articles/PMC2689061/
- Red cells crowd the middle, and white cells and platelets move to the wall: https://pmc.ncbi.nlm.nih.gov/articles/PMC4037490/
- Proportions of the Evans-Fung cell: https://pmc.ncbi.nlm.nih.gov/articles/PMC9222013

## Decisions

Written down as they are made.

- **WebGL2, not WebGPU.** A test page with 16,384 cells, each keeping its distance through a grid of shared counters, ran at 240 frames a second with `three/webgpu` in Chrome and Edge. For browsers without WebGPU, three falls back to WebGL2, and there the shared counters do not compile. We would have to write and tune the simulation twice. In WebGL2 with the state held in textures it is written once and looks the same everywhere. Firefox was not tested: Windows would not start the copy that comes with Playwright.
- **How a cell is moved.** Position, speed and turn are three textures. Every step draws each cell into a grid, and each cell reads the 27 places around it. The pointer stirs a small flat fluid laid over the picture, and the cells are carried by it.
- **How a cell is drawn.** The shader walks through the Evans-Fung shape to find how much cell the light crosses, and darkens it by that amount. Close cells have more points and more steps than far ones.
- **The wall's cells are 42 by 11 micrometres,** as in life, about five red cells long. The first Cycles frame had them five times too small.
- **Tone curve:** Khronos neutral. The usual film curves turned strong reds brown or pink.
- **One route.** The chosen vessel hangs in the row, comes close, is touched, bends to the right, is tested and sealed, and its missing part becomes the gap of the bridge. The camera only cuts once, while the wall of the first vessel fills the picture.
- **Everything after the touch follows the scroll,** so the seal, the gap and the arch run backwards as well. Only the touch and the group are kept, because a person chose them.
- **The arch** is held together by plasma. The vessels narrow into it, so no cut ends hang in space.
- **The wall's relief is drawn once** into a texture. Working it out for every pixel took most of the time on a weak chip: 13 frames a second before, 61 after.
- **Cells are sorted by distance** from their places, read back a frame or two late. Each goes to the graphics card once, with as many points as it needs.
- **Chapter 7 is made of renders.** The bag is cloth under pressure, simulated in Blender. Two pictures of it, full and nearly empty, meet at the level of the blood.
- **How many cells.** The brief asked for 15,000 in view. The approved look has about 1,900 cells in the first vessel, 2,000 in the row and up to 4,700 at the bridge. More would hide the light and the wall.
- **Speed** at 1920 by 1080: RTX 5070 Laptop 240 frames a second in most chapters, slowest 1% at 120 or more. Intel integrated graphics 48 to 67, slowest 1% about 18 to 20, drawn at half the width.
- **No work all at once.** The first visit used to stop for a second when the eight vessels came. Now their cells settle a step at a time during chapter 1, all shaders are compiled before the film starts, and the later words, card and room are drawn once behind the first picture. The longest frame of a first scroll went from 1,058 ms to 154 ms, when the room opens. An average, or the slowest 1%, does not show such a stop: look at the longest frames.
- **Not done:** sound, and an environment map baked in Blender. Wet reflections use a blurred picture of the scene instead.
- **Target frames:** `tools/blender/film.py`, one for each chapter, and `room.py` for the bag. Run `python tools/blender/fonts.py` once before chapter 7 or the bag.
