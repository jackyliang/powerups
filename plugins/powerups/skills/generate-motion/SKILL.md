---
name: generate-motion
description: Animate a 3D model the way the real object moves, like a door, drawer, lid, folding table, fan or mobile. Use when asked to animate, open, close or move an object, or after generate-3d when the real thing moves.
---

# Generate Motion

This animates a model made with generate-3d. Find a video or manual of the real thing, then keep only the 1 to 3 moves that tell its story. Drop fiddly steps, but keep the one people know it by, like the twist of a lens cap.

## The twelve principles, for objects

Use all twelve. Before you start, write one line on what each means for this object.

1. **Squash and stretch.** Hard parts keep their size, so show weight with speed instead. Soft parts, like cushions, silicone or a blob, squash up to 15% when they land.
2. **Anticipation.** A small move the other way first: a cap winds back before it twists off, a robot nudges back before it drives out. If the part already rests against something, let the whole object or something beside it wind up instead. Use `windup` below.
3. **Staging.** One clear idea at a time, facing the viewer. Keep the important part in view, even if the real thing hides it. If the whole object grows, keep it centered.
4. **Pose to pose.** Get closed and open right first, then the poses between them.
5. **Follow through and overlap.** Things don't all move or stop at once. The next move starts before the last one ends, and lighter parts arrive a little later. Something loose may go slightly past its place and settle. A row of drawers opens one after another from the bottom. A matching pair of doors opens together.
6. **Slow in and slow out.** Use the easing below, exactly.
7. **Arcs.** Hinged, hanging and flying parts move in arcs. Only drawers and lifts go straight.
8. **Secondary action.** One small extra that supports the main move, like earbuds turning to face you as they rise, or a wheel turning as it rolls.
9. **Timing.** Light things are quick, heavy things take longer.
10. **Exaggeration.** Go a little past real, like a caricature. Light parts swing and spin more than heavy ones.
11. **Solid drawing.** It has to work from every side. Nothing floats or passes through anything else.
12. **Appeal.** It should be fun to watch twice.

## Easing

- **The whole opening**, from 0 to 1 after `t` seconds: `o = 1 - (1 + w*t) * exp(-w*t)`. It starts quickly and settles softly. `w` is 4.6 for most things (about 1 second) and 3 to 3.6 for doors, drawers, chairs and small things to show off. With many moves in a row, use about 4.4, so it doesn't drag.
- **One move** follows `o`.
- **Two or more moves** each run the whole curve themselves, a moment apart: `at(d)` is the same `o`, started `d` seconds later. Start the next one while the last is slowing down: .1 seconds apart for a row of drawers, .4 for a wand after its lid, about 1 when it has to wait for room. When closing, the order turns round by itself. For a different wait then, use `at(d, e)`: it starts `e` seconds into the closing. When a part has to be clear of another first, wait until that one is almost done.
- **Never squeeze a move into a slice of `o`**, like 0 to .6, when something opens or closes. It hits its end while everything is still going fast, and stops dead. The slowing down should be the longest part of every move, opening and closing.
- **`windup(x, dip)`** adds a small move the other way first: a `dip` of .13 for small, light things, 0 for doors, drawers and tables, or where the part would hit something.
- **`settle(x, past)`** goes slightly past its place and comes back, for loose or light things: a `past` of 2 goes 4% too far, 3 goes 12%.
- **Doors** open about 110°, so they don't hide what's inside.

## Loops

Something that never stops loops: `o` runs evenly from 0 to 1 every `drifts` seconds and ends exactly where it began.

- **Drifting, like a mobile** (15 seconds): big arms make one slow turn. The small, light ones make two, seen from the room, so you see each leaf's face, then its edge. Neighbors turn opposite ways, with a small slow sine sway on top.
- **A beat, like a speaker** (half a second each): a quick push that rings out, `exp(-5*x) * sin(3*PI*x)` with `x` from 0 to 1 in each beat. Multiply it by twice the push you want.
- **A cycle, like a machine cleaning itself** (10 to 15 seconds): give each stage a share of `o`, with short rests between. Only here, a share is right, because `o` runs evenly. Ease each one with `stage(o, a, b)`. `at()` and `pull` do nothing in a loop. Keep the important part in view, even if the real machine hides it.

## Live on a page

- **Go by time, not frames.** Work out `o` from the seconds that have passed. Then a slow phone shows fewer pictures of the same move, not a slower move. After a long pause, count 85 ms at most, so nothing leaps.
- **An even beat looks smoother than a fast, uneven one.** If a picture takes too long for every frame, draw on every second one.
- **Stop when it's still.** Once `o` and the turn have settled, draw one last exact picture and nothing more.
- For the rest of what keeps it at 60 frames a second, read `../generate-pixel/live.md`.

## In the model

```js
// Put pull:3.4 beside tilt to set w, or drifts:15 for a loop. Inside build(k):
const {part,flex,swing,min,max,sin,cos,PI}=k;
const bump=(x,a,b)=>sin(PI*max(0,min(1,(x-a)/(b-a))))**2;       // up and back down between a and b
const windup=(x,dip)=>x*x*(2-x)-dip*bump(x,0,.3);
const settle=(x,past)=>x+past*x**3*(1-x);
const stage=(o,a,b)=>{const x=7*max(0,min(1,(o-a)/(b-a)));return (1-(1+x)*exp(-x))/(1-8*exp(-7))},{exp}=Math;  // for loops
const hinge=(y,z,a)=>o=>{const c=cos(a*o),s=sin(a*o);return ([X,Y,Z])=>[X,y+(Y-y)*c-(Z-z)*s,z+(Z-z)*c+(Y-y)*s]};
part(()=>{/* drawn open */},o=>[0,0,-30*(1-o)]);                // slides
part(()=>{/* drawn open */},(o,at)=>[0,0,-20*(1-at(.1))]);      // the next drawer, .1 seconds later
flex(()=>{/* drawn closed */},swing(x,z,PI/2));                 // a door, hinged on its front outer edge
flex(()=>{/* drawn closed */},hinge(y,z,PI/2));                 // a flap that drops to the front, or a lid with a minus angle
flex(()=>{/* drawn closed */},(o,at)=>hinge(y,z,-PI/2)(at(.4))); // a lid that waits .4 seconds. Call at() here, not in the function it returns
flex(()=>{/* drawn closed */},(o,at)=>swing(x,z,2)(settle(at(.2),2))); // a light door that goes a little past
```

Watch it: `node ../generate-pixel/scripts/pixel.mjs model.js out.png --play 24`, `--close 24` for the way back, and from other sides with `OPEN=.5 node ../generate-3d/scripts/view.mjs model.js out.png` (.99 for moves that start late). Leave room in the frame for a part that rises halfway. If a move looks rushed, give it more time or drop it.
