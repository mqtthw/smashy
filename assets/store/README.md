# Store screenshots and graphics

**2026-12-23, after the new look (round 1627):** the iPhone 6.9", Google phone and feature graphic pictures were retaken and the frame redrawn
(Tomorrow, solid leaning planes). `ONLY=phone` or `ONLY=feature` with `render.py` makes just those. Playing fills the screen now, so the DI and parry
close-ups are their own pictures (`raw/moment-*.png`); the Does it kill moment and the Reels clip are set into today's page. Still in the **old** look: every
`iphone63-*` and `ipad-*` picture. Holiday touches are turned off for the shots.

Remade 2026-12-11 for the Arcade-first listing (the round-642 set was the old red look). The screenshots in `raw/`
were taken from smashy.gg with `source/shoot-games.mjs` (headless Chrome as a phone, 440 × 956 at 3×, and an iPad,
1032 × 1376 at 2×; it presses Play and takes a burst so the best moment can be picked), signed out, made to look like
the app, with the Arcade's **Detailed** graphics. The pictures frame them in the menu skin: a slanted headline (second
line gold) over the indigo sky and grid floor, the screenshot tilted below, and for the games an enlarged close-up of
the game on top. Upload them in this order.

| File | Size | Where it goes | Headline |
|---|---|---|---|
| `iphone-1-di.png` | 1320 × 2868 | App Store, iPhone 6.9" | Survive the kill move. |
| `iphone-2-parry.png` | 1320 × 2868 | App Store, iPhone 6.9" | Parry on your phone. |
| `iphone-3-arcade.png` | 1320 × 2868 | App Store, iPhone 6.9" | Practice on the go. |
| `iphone-4-kill.png` | 1320 × 2868 | App Store, iPhone 6.9" | Does it kill? |
| `iphone-5-new.png` | 1320 × 2868 | App Store, iPhone 6.9" | New to smash? Start here. |
| `iphone-6-events.png` | 1320 × 2868 | App Store, iPhone 6.9" | Find your local. |
| `iphone-7-history.png` | 1320 × 2868 | App Store, iPhone 6.9" | 500+ majors, since 2003. |
| `ipad-1-di.png` … `ipad-7-history.png` | 2064 × 2752 | App Store, iPad 13" | The same (2 says "Parry, anywhere.") |
| `google-phone-1-di.png` … `google-phone-7-history.png` | 1320 × 2640 | Google Play, phone screenshots | The iPhone pictures, a little shorter: Google allows at most 2:1 |
| `google-feature-graphic-1024x500.jpg` | 1024 × 500 | Google Play, feature graphic | "Practice on the go." with the DI survival close-up |

None has transparency (both stores refuse it).

Not uploaded yet (2026-12-23, `docs/marketing/app-stores.md`): `iphone-8-reels.png` and `google-phone-8-reels.png`, "Smash clips, all day.",
real footage from a YouTube Short by Ω (ask them first). One picture alone: `PICK=8-reels python assets/store/source/render.py`.

Left out on purpose: a player's own page, and the practice board (empty when signed out).
The game pictures show the fighters as the game draws them; Matthew decides whether that's fine for the stores
(the Plain graphics, outlines only, are the fallback: set `detail: "0"` in `shoot-games.mjs`).

To change the words or the look: edit `source/render.py` (the headlines) or `source/frame.html`
(the design), then run `python assets/store/source/render.py` (Windows or Mac; needs Chrome and Pillow). `feature.html` is the
feature graphic. New screenshots: `node assets/store/source/shoot-games.mjs <dir> 440 956 3` (phone) or `1032 1376 2` (iPad), pick
the best of each burst into `raw/` under the names above.

To retake the screenshots: build the app for the simulator, `xcrun simctl ui <device> appearance dark`,
`xcrun simctl status_bar <device> override --time 9:41 --batteryState charged --batteryLevel 100`,
open pages with `xcrun simctl openurl <device> https://smashy.gg/...` (they open in the app), and
save with `xcrun simctl io <device> screenshot` into `raw/`. Devices: iPhone 18 Pro Max, iPad Pro 13-inch (M5).
