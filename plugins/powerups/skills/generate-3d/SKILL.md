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
4. **Animate it, if the real thing moves.** Find a video or manual that shows how, and follow it. A good example is an extending table: the end slides out, the leaf comes up from under the top, then it unfolds into place.
   - Every part follows its real rail or hinge, in the real order, each step starting just before the last one ends. Nothing stretches or passes through anything else.
   - It starts quickly and settles gently, with no bounce: about 1 second for small parts, 2 for big heavy ones. Closing is the same in reverse.
   - Look at moments along the way too: `OPEN=.5 node scripts/view.mjs …`.

It's done when you'd recognize it from its outline alone, and nothing floats, gaps or flickers.

Report the dimensions and their sources, and anything you had to guess.
