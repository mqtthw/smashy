# Smashy stream overlay (OBS)

A 1920 × 1080 stream layout in Smashy's menu look: Melee on the right at full height (4:3, 1440 × 1080), and a
480-wide sidebar on the left with the spinning SMASHY.gg logo, a camera window, a chat panel, an alerts panel
and a running bar of what smashy.gg does. Made in round 1254 (2026-12-09).

| File | What it is |
| --- | --- |
| `overlay.html` | The layout. Add it to OBS as a Browser source (steps below). |
| `logo-spin.webp` | `../logo/animated/smashy-gg-spin-a.gif` with the empty space trimmed (306 × 97, see-through). It faces forward for 5 seconds, then spins once, so the name stays readable. |
| `logo-big.png` | `../logo/wordmark-gg.png` at 1400 wide, for the full-screen scenes. |

## Options

Put these on the end of the address, joined with `&`, e.g. `overlay.html?name=Matthew&code=MATT%23123`:

- `name=` your tag, on the red plate under the camera (without it the plate says "Live on Smashy.gg").
- `code=` your Slippi connect code, on the right of the plate. Write `#` as `%23`.
- `scene=starting`, `scene=brb` or `scene=ending` for the full-screen "Starting soon", "Be right back" and
  "Thanks for watching" screens.
- `guide=1` draws striped boxes showing where the game, camera, chat and alerts go. For lining things up only.

## Setting it up in OBS

Canvas: Settings → Video → Base and Output resolution 1920x1080.

In the **Sources** box, add these. Order matters: the list below is top to bottom, as OBS shows it.
To place a source exactly, right-click it → Transform → Edit Transform, and type the Position and Size.

| # | Source (type) | Position | Size | Notes |
| --- | --- | --- | --- | --- |
| 1 | Alerts (Browser) | 24, 868 | 432 × 164 | Your Streamlabs alert box address. Width 432, Height 164 in the source's own settings. |
| 2 | Chat (Browser) | 24, 468 | 432 × 346 | Your Streamlabs chat box address. Width 432, Height 346. |
| 3 | Overlay (Browser) | 0, 0 | 1920 × 1080 | Tick **Local file**, pick `overlay.html`. Width 1920, Height 1080. |
| 4 | Camera (Video Capture Device) | 16, 136 | 448 × 252 | Shows through the window in the sidebar. |
| 5 | Melee (Game Capture or Window Capture) | 480, 0 | 1440 × 1080 | Slippi Dolphin. |

- **Options with a local file:** OBS's "Local file" box can't take `?name=…`. To use them, untick Local file
  and type the address as `file:///C:/Users/Matthew/dev/Smashy/assets/stream-overlay/overlay.html?name=Matthew`.
- **Melee's shape:** Dolphin's picture is a little narrower than 4:3 unless Graphics → Aspect Ratio is set to
  "Force 4:3". Either set that, or hold Shift while dragging the game's edge in OBS to stretch it to
  1440 × 1080; otherwise there are thin black bars beside the game.
- **Alerts in a small box:** in the Streamlabs alert box settings, the layout with the picture beside the text
  fits the 432 × 164 panel best. If you'd rather have big alerts, drag the Alerts source over the top of the
  game instead.
- **Other scenes:** make OBS scenes "Starting soon", "BRB" and "Ending", each with one Browser source at
  `…/overlay.html?scene=starting` (or `brb`, `ending`), 1920 × 1080. Chat goes at 1428, 154 (444 × 578) and
  alerts at 1428, 794 (444 × 198) on those.
- The chat and alert addresses hold a private key for your Streamlabs account: keep them in OBS only, never in
  this folder (it is copied to the public repo).

## Changing it

The lines under the logo (`LINES`) and the running bar (`TICK`) are near the bottom of `overlay.html`. Keep
them to things smashy.gg really does. To look at it without OBS, start the `stream-overlay` preview
(`.claude/launch.json`) and open `http://localhost:3210/overlay.html?guide=1`.
