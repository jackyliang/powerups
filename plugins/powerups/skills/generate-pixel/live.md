# Drawing live on a page, at 60 frames a second

Read this when models turn or move on a page, instead of being saved as pictures. A frame lasts 16.7 ms. Leave about 2 ms of it for the browser.

## Setting it up

`scripts/ink.js` and `../generate-3d/scripts/kit.js` also run in a browser. Copy both to the page with the model file. They use some of the same names, so give each its own scope, as here or with a bundler.

```js
const text=async f=>(await fetch(f)).text();
const buildPiece=Function(await text('kit.js')+';return buildPiece')();
const render=Function(await text('ink.js')+';return render')();
let piece;Function('piece',await text('model.js'))(p=>piece={id:'model',...p});
const model=buildPiece(piece),notes={};         // once. notes belong to one model on one canvas
model.pose(open);                               // 0 to 1, each time something moves
const px=render(model,yaw,360,288,notes);       // the same notes every time, so colors don't flicker
ctx.putImageData(new ImageData(new Uint8ClampedArray(px.buffer),360,288),0,0);
```

Keep the canvas at 360 × 288 and enlarge it with CSS (`image-rendering: pixelated`). Work out the turn from the time that has passed, never from the number of frames.

## Find the slow part first

- **Time the whole page**, not only the renderer. In our gallery the slowest scenes were lamps, and the cost was the glow around them, not the 3D.
- **Slow the processor down 4x** in Chrome's developer tools. That only stands in for an old phone, so try a real one too, in Safari.
- **Count two things:** frames of the page, and how often the object itself is drawn again. A page can scroll at 60 while the object turns at 20.
- **Don't trust one timing.** Switch between old and new a few times, on a quiet computer.

## What helped, biggest gains first

1. **Blur shadows and glow yourself.** Canvas `shadowBlur` and `filter: blur()` are slow on a big canvas. Draw the shape into a small array, one cell for every 4 × 4 pixels, run a box blur over it two or three times, and enlarge it. Scale the blur with the canvas. This alone took a page with a lit lamp from 22 to 60 frames a second, slowed down 4x.
2. **Split big functions.** Browsers don't fully speed up a very long function. Cutting one giant render function into small ones, with the same math, made it 2.5 times as fast in Safari's engine and 1.5 times in Chrome's.
3. **Draw only the dots you show.** Half the width and height is a quarter of the work.
4. **Draw ahead.** The first picture of a model is the slowest. Make it while nothing else happens, keep it hidden, and fade it in once it's on screen. Drawing while someone scrolls freezes the page and swallows the fade.
5. **Skip what can't be seen.** Leave out the far sides of closed shapes. Anything else that uses those faces, like the floor shadow, still needs them.
6. **Share the time.** When several things move, give each frame a budget and let them take turns. Draw nothing that's at rest or off screen.
7. **Keep an even beat.** If one picture takes longer than a frame, draw on every second frame. Decide from the last few timings, not just one.
8. **Use the same arrays again** instead of making new ones for every picture, and keep colors as signed whole numbers (`|0`).

Little or nothing came from packing two values into one number, joining flat triangles, filling whole pixels at once, or moving the work to a worker.

## Check that it still looks the same

Compare finished pictures before and after, with the shadow and glow, at every size you use. Then watch it move. These slipped past checks of the model alone: a hole in a shadow, a blur three times too wide on small canvases, and shades that jumped as an object came to rest.

Notes must outlast the movement. Drop them when the object changes, not when it stops.
