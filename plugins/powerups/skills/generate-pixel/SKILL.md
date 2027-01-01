---
name: generate-pixel
description: Turn a 3D model into clean pixel art, as a still or a full turn. Use when asked for pixel art, a sprite or a pixel version of an object, or when one drawn live on a page is slow.
---

# Generate Pixel

This draws a model made with generate-3d. If there is no model yet, make one with that skill first.

```sh
node scripts/pixel.mjs model.js out.png [angle...]   # angles in radians
node scripts/pixel.mjs model.js out.png --turn 24    # a full turn, as a sprite sheet (16 frames or more)
node scripts/pixel.mjs model.js out.png --play 24    # moving parts opening or looping, as a sprite sheet
node scripts/pixel.mjs model.js out.png --close 24   # the same parts closing
```

- The settings are already tested. Don't change them unless the user asks.
- Show lamps lit: `--open 1`. It also opens moving parts. With `--play`, a lamp fades up.
- For fur, set `fur:true` in the model. For woven cloth, set `soft:true`.
- Leave things out. In a copy of the model, keep the shape and the few details that make the object recognizable, a little bolder than real. Drop the rest, like small lettering and minor buttons. It should look like pixel art, not a small photo.
- Push the contrast. Make shadows in folds, gaps and undersides darker than real, next to bright edges. Fun beats accurate here.
- Add a subtle gradient. Where light fades across a surface, paint it in 4 or 5 flat steps, each only a little brighter than the last. You notice it up close, not as stripes.
- Look at the result at its real size. Fix what's messy in the model, not in the picture.
- Enlarge it only by whole numbers (`--scale 2`), with no smoothing (`image-rendering: pixelated` on a web page).
- To show it turning or moving live on a page, read `live.md` next to this file first. It covers how to keep 60 frames a second.
