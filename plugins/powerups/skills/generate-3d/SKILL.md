---
name: generate-3d
description: Build an accurate 3D model of a real object, from research and photos. Use when asked to model or recreate a product, piece of furniture or any other real thing in 3D. If the real thing moves, use generate-motion next. For pixel art of it, use generate-pixel last.
---

# Generate 3D

**First, know exactly what it is.** The same name often covers several types, sizes, materials and colors, above all in furniture. Look up which ones exist, and if more than one fits, ask the user which is theirs. A photo is best. Don't guess, unless they tell you to find the closest match.

**Then do the work in a subagent**, one for each object. Give it this file's full path and the exact object. `scripts/` is next to this file.

1. **Research.** Find as many photos as you can: front, side, back, above and close-ups. Find the real dimensions. Start with the maker's product sheets and drawings. Look at every photo. They are for reference only, so keep them in a temporary folder.
2. **Build.** Write one model file, shaped like `scripts/example.js`, with the helpers in `scripts/kit.js`. Use real size: 1 unit is 1 cm. Take the colors and curves from the photos, even where the listed sizes suggest something flatter.
3. **Compare.** Run `node scripts/view.mjs model.js out.png` and look at it beside the photos, from the same angles. To match a photo, add its angle and the camera's distance: `yaw,pitch,cm`, like `-.62,.34,200`. Fix proportions first, then the details that make it that object, including how it's made: layers, seams and joints. Repeat until it matches from every side.

If it will be drawn live, build it so that it's quick to draw:

- **Close your shapes.** The renderer skips the far side of a closed solid. It can't do that when a side is missing, or when the shape passes through itself.
- **Use as many triangles as the shape needs**, up to about 15,000. Models with 10,000 are nearly as quick as small ones. What costs time is layers that overlap on screen, like slats, pleats and shades inside shades, so leave out the ones nobody can see.
- **Build each model once**, then only pose and turn it.

It's done when you'd recognize it from its outline alone, and nothing floats, gaps or flickers.

Report the dimensions and their sources, and anything you had to guess.
