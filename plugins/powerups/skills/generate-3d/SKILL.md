---
name: generate-3d
description: Build an accurate 3D model of a real object, from research and photos. Use when asked to model or recreate a product, piece of furniture or any other real thing in 3D. For pixel art of it, use generate-pixel afterwards.
---

# Generate 3D

**First, know exactly what it is.** The same name often covers several types, sizes, materials and colors, above all in furniture. Look up which ones exist, and if more than one fits, ask the user which is theirs. A photo is best. Don't guess, unless they tell you to find the closest match.

**Then do the work in a subagent**, one for each object. Give it this file's full path and the exact object. `scripts/` is next to this file.

1. **Research.** Find as many photos as you can: front, side, back, above and close-ups. Find the real dimensions. Start with the maker's product sheets and drawings. Look at every photo. They are for reference only, so keep them in a temporary folder.
2. **Build.** Write one model file, shaped like `scripts/example.js`, with the helpers in `scripts/kit.js`. Use real size: 1 unit is 1 cm. Take the colors and curves from the photos, even where the listed sizes suggest something flatter.
3. **Compare.** Run `node scripts/view.mjs model.js out.png` and look at it beside the photos, from the same angles. To match a photo, add its angle and the camera's distance: `yaw,pitch,cm`, like `-.62,.34,200`. Fix proportions first, then the details that make it that object, including how it's made: layers, seams and joints. Repeat until it matches from every side.
4. **Animate it, if the real thing moves.** Find a video or manual that shows how, then simplify it to 1 to 3 clear moves, and leave out the fiddly steps in between. Matching parts, like a pair of doors, move together. Nothing goes too far and comes back, stretches, or passes through anything else. If the whole object grows, keep it centered. Make it a little playful, like a caricature of the real motion, but keep the simple physics: light parts move more than heavy ones, and what hangs also turns. Use this easing exactly:
   - **The whole opening**, from 0 to 1 after `t` seconds: `o = 1 - (1 + w*t) * exp(-w*t)`. It starts quickly and settles with no bounce. `w` is 4.6 for most things (about 1 second), 3.4 for cabinet doors, and 2.7 for something as big as a dining table (about 2). To close, use `1 - o`.
   - **One move** follows `o` directly, with no easing of its own. A hinge turns `angle * o`.
   - **Two or three moves** each get a share of `o`, from `a` to `b`: `x = clamp((o-a)/(b-a), 0, 1)`, then `x*x*(3-2*x)`. Shares overlap a little, and the first is the longest. An extending table: the two ends slide apart 0 to .56, the leaf comes up .54 to .72, its top half unfolds .66 to 1.
   - **Something that never stops**, like a mobile or a fan, loops instead: `o` runs evenly from 0 to 1 every `drifts` seconds (15 for a slow mobile). Big parts make one slow turn. The small, light ones at the ends make two, seen from the room, so you see each leaf's face, then its edge. Neighbors turn opposite ways, and a small slow sine sway on top keeps it from looking mechanical. Whole turns and whole waves end exactly where they began. If a turn would hit something, change its direction or timing before you drop it.

It's done when you'd recognize it from its outline alone, and nothing floats, gaps or flickers.

Report the dimensions and their sources, and anything you had to guess.
