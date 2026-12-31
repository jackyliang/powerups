---
name: generate-animation
description: Animate a 3D model the way the real object moves, like a door, drawer, lid, folding table, fan or mobile. Use when asked to animate, open, close or move an object, or after generate-3d when the real thing moves.
---

# Generate Animation

This animates a model made with generate-3d. Find a video or manual of the real thing, then keep only the 1 to 3 moves that tell its story. Drop fiddly steps, but keep the one people know it by, like the twist of a lens cap.

## The twelve principles, for objects

Use all twelve. Before you start, write one line on what each means for this object.

1. **Squash and stretch.** Hard parts keep their size, so show weight with speed instead. Soft parts, like cushions, silicone or a blob, squash up to 15% when they land.
2. **Anticipation.** A small move the other way first: a cap winds back before it twists off, a robot nudges back before it drives out. If the part already rests against something, let the whole object or something beside it wind up instead. Use `lively` below.
3. **Staging.** One clear idea at a time, facing the viewer. Keep the important part in view, even if the real thing hides it. If the whole object grows, keep it centered.
4. **Pose to pose.** Get closed and open right first, then the poses between them.
5. **Follow through and overlap.** Things don't all move or stop at once. The next move starts before the last one ends, lighter parts arrive a little later, and each goes slightly past its place and settles. A row of drawers opens one after another from the bottom, each .09 behind. A matching pair of doors opens together.
6. **Slow in and slow out.** Use the easing below, exactly.
7. **Arcs.** Hinged, hanging and flying parts move in arcs. Only drawers and lifts go straight.
8. **Secondary action.** One small extra that supports the main move, like earbuds turning to face you as they rise, or a wheel turning as it rolls.
9. **Timing.** Light things are quick, heavy things take longer.
10. **Exaggeration.** Go a little past real, like a caricature. Light parts swing and spin more than heavy ones.
11. **Solid drawing.** It has to work from every side. Nothing floats or passes through anything else.
12. **Appeal.** It should be fun to watch twice.

## Easing

- **The whole opening**, from 0 to 1 after `t` seconds: `o = 1 - (1 + w*t) * exp(-w*t)`. It starts quickly and settles softly. `w` is 4.6 for most things (about 1 second), 3.4 for cabinet doors and laptops, 2.6 for drawers and chairs, 2.7 for a dining table (about 2 seconds) and 2.1 for something small to show off. To close, use `1 - o`.
- **One plain move** follows `o` directly, with no easing of its own.
- **`lively(x, dip, past)`** adds the wind-up and the settle to any move. It still starts at exactly 0 and ends at exactly 1. Small, light things: `lively(x,.13,.15)` goes about 8% back, then 7% past. Chairs, drawers and doors: `lively(x,0,.1)`, only about 3% past. Big heavy tables: at most a centimeter past. On a short move, set the amounts in centimeters, or they won't show. Use 0 for either one where the part would hit something.
- **Two or three moves** each get a share of `o`, from `a` to `b`: `x = clamp((o-a)/(b-a), 0, 1)`, then `x*x*(3-2*x)`. The main move is the longest, and a row of similar parts gets equal shares. An extending table: the ends slide apart 0 to .56, the leaf comes up .54 to .72, its top half unfolds .66 to 1.

## Loops

Something that never stops loops: `o` runs evenly from 0 to 1 every `drifts` seconds and ends exactly where it began.

- **Drifting, like a mobile** (15 seconds): big arms make one slow turn. The small, light ones make two, seen from the room, so you see each leaf's face, then its edge. Neighbors turn opposite ways, with a small slow sine sway on top.
- **A beat, like a speaker** (half a second each): a quick push that rings out, `exp(-5*x) * sin(3*PI*x)` with `x` from 0 to 1 in each beat. Multiply it by twice the push you want.
- **A cycle, like a machine cleaning itself**: give each stage a share of `o`, with short rests between. Keep the important part in view the whole time, even if the real machine hides it.

## In the model

```js
// Put pull:3.4 beside tilt to set w, or drifts:15 for a loop. Inside build(k):
const {part,flex,swing,min,max,sin,cos,PI}=k;
const step=(o,a,b)=>{const x=max(0,min(1,(o-a)/(b-a)));return x*x*(3-2*x)};
const bump=(x,a,b)=>sin(PI*max(0,min(1,(x-a)/(b-a))))**2;
const lively=(x,dip,past)=>x*x*(3-2*x)-dip*bump(x,0,.3)+past*bump(x,.6,1); // x is o, or its share: (o-a)/(b-a), kept within 0 to 1
const hinge=(y,z,a)=>o=>{const c=cos(a*o),s=sin(a*o);return ([X,Y,Z])=>[X,y+(Y-y)*c-(Z-z)*s,z+(Z-z)*c+(Y-y)*s]};
part(()=>{/* drawn open */},o=>[0,0,-30*(1-o)]);             // slides
flex(()=>{/* drawn closed */},swing(x,z,PI/2));              // a door, hinged on its front outer edge
flex(()=>{/* drawn closed */},hinge(y,z,PI/2));              // a flap that drops to the front, or a lid with a minus angle
flex(()=>{/* drawn closed */},o=>hinge(y,z,-PI/2)(step(o,0,.6))); // the same lid, as the first of two moves
```

Watch it: `node ../generate-pixel/scripts/pixel.mjs model.js out.png --play 24`, and from other sides with `OPEN=.5 node ../generate-3d/scripts/view.mjs model.js out.png`. If a move looks rushed, give it more time or drop it.
