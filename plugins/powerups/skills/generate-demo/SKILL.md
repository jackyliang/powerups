---
name: generate-demo
description: Create or revise a short product launch video, feature walkthrough, making-of story, or social demo for X or Threads using real project assets. Use for requests to show a working product, or how it was made, in a mobile-friendly video.
---

# Generate a product demo

Make a clean, warm **30–60 second** video in **4:3 landscape**. A story about how something was made can run to about 70 seconds. Tell one story that someone scrolling on a phone can follow with the sound off.

## Get approval before editing

1. Inspect the working product and available recordings, screenshots, design assets, and audio. Identify the strongest visible result and the action that produces it. Capture the real project with safe sample data. Ask which examples the user is proudest of, since the hook depends on them. If a key interaction is inaccessible, request the missing asset or access. Never invent product behavior.
2. **Choose the opening hook (0–3 seconds).** Invoke `powerups:give-me-five` with the product brief, real captures and user constraints. Ask for five distinct opening storyboards for the same demo, not five full videos. Vary the first frame, pacing and reveal rather than just the styling. Show what happens each second and make the payoff clear on a phone with sound off. Include a wide-to-detail option when scale matters. Present the five previews, recommend one with a short reason, and wait for the user to choose. Reuse an already chosen hook unless the user asks to change it.
3. **Settle the script before rendering any video.** Stills and storyboards are fine. Share a timed outline with one row per scene: the exact caption, what is on screen, which example it uses, and the seconds. Start with the chosen hook and include the closing fade.
   - Read the captions on their own, top to bottom. They should tell the whole story in the user's voice. Ask the user to reword any line they wouldn't say out loud.
   - Name the example in every scene.
   - Make sure the product's name appears on screen at least once, in a caption or in the product itself.
   - Add a rough still for each scene: a sketch or a screenshot will do. Wording, order and examples cost seconds to change here, and a new render each time later on.
   - List any picture or clip that is missing and ask for it now. A sketch may leave a gap, but a rendered draft never has a placeholder in it.
4. Ask whether the user wants audio. Mention any existing soundtrack or captured sound and propose exactly what to keep, add, change, or remove. Get explicit permission before any audio edit, including muting, trimming, replacing, mixing, or fading. An explicit instruction already given covers that specific choice.
5. Wait for outline approval and the audio decision before editing. If a revision would change approved audio, ask again about that change. Leave the original files intact.

## Build the story

Use this 45-second example as a pacing guide. Adapt the timing to the product.

| Time | What the viewer sees |
| --- | --- |
| 0–3 s | Use the chosen hook. Make the payoff visible within three seconds. Skip introductions and title cards. |
| 3–15 s | Show how the user got there. Follow one concrete input through the key interaction to the result. |
| 15–30 s | Clarify the next concept with a distinct example. Use a short label only where the action needs context. |
| 30–41 s | Show how a related feature helps the user finish the same task. |
| 41–45 s | End on the finished result, or show the one thing to do next as it happens. Then fade out. No closing logo or end card. |

For example, a scheduling demo could open as overlapping meetings snap into free slots. Show one constraint protecting a lunch break, then a second example accommodating another time zone. Share the schedule and end on the resolved calendar.

### Show, don't tell

Every caption after the opening makes a claim. The picture has to prove it. If the picture would fit under a different caption, replace it.

| Claim | Weak | Strong |
| --- | --- | --- |
| "50 agents did research" | Before and after close-ups | The 50 real questions scrolling by |
| "Checked against the real thing" | The finished model turning | The real photo beside the model, its outline traced, with the same curve magnified in both |
| "It moves naturally" | A montage of moving objects | One object per principle, with the path or stretch marked on it as it moves |
| "Install it" | A list of commands | A terminal with the one line being typed |

- Use real material: the actual questions, code, photos and pages. If an early version is lost, recreate it faithfully and tell the user which parts are recreated.
- Choose the hardest, most impressive examples. Plain ones make the work look easy.
- In a before and after, only use examples where the change is obvious. Keep everything else the same in both: the same object at the same size and angle, or the same file, page or data.
- Accuracy claims invite inspection. Before you magnify a detail, compare it with the reference yourself. Fix the product first if it's off.

### Tell how something was made

The path is more interesting than the feature list. Use this order instead of the pacing guide above, with about 3 seconds for the opening and 5 to 12 for each other step:

1. Open on the finished work in motion, with a line that answers a question people really asked. If nobody has asked yet, say what you made in plain words.
2. Show the failed attempts, and say plainly that they failed.
3. Show what worked, using the same objects.
4. Build one example step by step.
5. Prove the quality, then show the detail you're proudest of.
6. Turn it over to the viewer: what they can make, and the one line that gets them started.

Cut any scene that repeats a point, even a good-looking one.

## Edit for the feed

- Frame the active area tightly. Hide unused UI, browser chrome, notifications, and sensitive details. Keep enough context to follow each click.
- Show at most three items side by side. A wall of tiny things impresses nobody on a phone.
- Use the product's own fonts, colors and background, so the video looks like part of it. For a command-line tool, that's one clean terminal theme.
- Enlarge text from terminals, code and tables until a line of about 40 characters fills the width. Show only the few lines that matter.
- Use large type, controls, and examples with clear contrast. Preview at about 360 × 270 pixels, the size of a small inline post. If a key detail takes effort to read, enlarge it or crop closer.
- Keep text minimal: one short sentence per scene, and at most one smaller line under it. Use warmth in lighting, color, and pacing while preserving the product's appearance.
- Leave a scene as soon as it has been read and understood. When a cut feels slow, speed up the motion inside its scenes before you drop content. Time the captions by reading them aloud once.
- Cut into motion that is already under way, and out before it ends. Scrolling lists, code and pages never start from a standstill. Blur fast scrolling the way a camera would.
- Ease every move that does start or stop on screen.
- Go from old to new with a line that sweeps across the same objects while they keep moving. A slanted line, about 60 degrees, looks livelier than an upright one.
- Point things out on the object itself, with a traced path, an outline or a magnifier, instead of in the caption.
- Keep approved music continuous across cuts. A visual fade leaves audio unchanged unless the user approved an audio fade.

## Revise without starting over

- Keep one source file per scene, and render scenes separately. A change then only redraws its own scene. Join them at the end.
- Number every draft and keep the old ones, so the user can say "like draft 12".
- Keep a short list of the user's decisions, with what was rejected and why. Read it before each draft, so nothing they turned down comes back.
- Apply a comment everywhere it holds. "This scroll shouldn't start from a stop" is about every scroll.
- When a correction changes the product too, fix the product, then render every scene that shows it again.

## Verify and deliver

Export a separate 4:3 video. Check its duration, dimensions, and audio tracks against the approved plan. Play the entire export at normal speed. Then look at one still per scene, and check that each picture proves its caption. Check the opening payoff, mobile readability, smooth cuts, audio continuity or intended silence, and the final fade. Fix issues and replay the corrected export.

Open the finished video for the user. Always open its containing folder too, with the final video selected when possible. On macOS, use `open -R "$video"` with the final export’s absolute path. Do this even if playback fails.

Share the video’s full path. If playback or either opening step is unavailable, say which step failed.
