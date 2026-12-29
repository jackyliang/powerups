---
name: generate-demo
description: Create or revise a short product launch video, feature walkthrough, or social demo for X or Threads using real project assets. Use for requests to show a working product in action in a mobile-friendly video.
---

# Generate a product demo

Make a clean, warm **30–60 second** video in **4:3 landscape**. Tell one story that someone scrolling on a phone can follow with the sound off.

## Get approval before editing

1. Inspect the working product and available recordings, screenshots, design assets, and audio. Identify the strongest visible result and the action that produces it. Capture the real project with safe sample data. If a key interaction is inaccessible, request the missing asset or access. Never invent product behavior.
2. **Choose the opening hook (0–3 seconds).** Invoke `powerups:give-me-five` with the product brief, real captures and user constraints. Ask for five distinct opening storyboards for the same demo, not five full videos. Vary the first frame, pacing and reveal rather than just the styling. Show what happens each second and make the payoff clear on a phone with sound off. Include a wide-to-detail option when scale matters. Present the five previews, recommend one with a short reason, and wait for the user to choose. Reuse an already chosen hook unless the user asks to change it.
3. Share a brief timed outline for approval. For each beat, give the action on screen and any short label. Start with the chosen hook and include the closing fade.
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
| 41–45 s | Hold on the finished result in the product, then fade the picture to black. No closing logo or end card. |

For example, a scheduling demo could open as overlapping meetings snap into free slots. Show one constraint protecting a lunch break, then a second example accommodating another time zone. Share the schedule and end on the resolved calendar.

## Edit for the feed

- Frame the active area tightly. Hide unused UI, browser chrome, notifications, and sensitive details. Keep enough context to follow each click.
- Use large type, controls, and examples with clear contrast. Preview at about 360 × 270 pixels, the size of a small inline post. If a key detail takes effort to read, enlarge it or crop closer.
- Keep text minimal, motion subtle, and transitions smooth. Let each result settle before moving on. Use warmth in lighting, color, and pacing while preserving the product's appearance.
- Keep approved music continuous across cuts. A visual fade leaves audio unchanged unless the user approved an audio fade.

## Verify and deliver

Export a separate 4:3 video. Check its duration, dimensions, and audio tracks against the approved plan. Play the entire export at normal speed. Check the opening payoff, mobile readability, smooth cuts, audio continuity or intended silence, and the final fade. Fix issues and replay the corrected export.

Open the finished video for the user. Always open its containing folder too, with the final video selected when possible. On macOS, use `open -R "$video"` with the final export’s absolute path. Do this even if playback fails.

Share the video’s full path. If playback or either opening step is unavailable, say which step failed.
