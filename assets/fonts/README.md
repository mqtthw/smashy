# Fonts used to generate images

`Geist-Regular.ttf`: Geist (the site's text font), copied from the copy that ships inside Next.js
(`next/dist/compiled/@vercel/og`). Used for the text in link preview images (`src/lib/ogCard.tsx`).
Geist is © Vercel, licensed under the SIL Open Font License 1.1.

`SourceSans3-Black.woff`: Source Sans 3 Black (the site's text font, heaviest weight, Latin), from the
`@fontsource/source-sans-3` package. Draws the "Smashy" wordmark and the S icon in link previews and
icons (`src/lib/iconArt.tsx`, round 861). Source Sans 3 is © Adobe, licensed under the SIL Open Font
License 1.1.

`SourceSans3-Regular.woff`, `SourceSans3-Bold.woff`: the same family at 400 and 700, for all text in link
preview images since round 877 (they used Geist, a different face from the pages). Same source and license.

`NotoSansSymbols2-Subset.ttf`, `NotoSansMath-Subset.ttf` (round 1180): fallbacks for symbols the body font
lacks (★ ☆ ■ ▲ ✓ ✦ … from Noto Sans Symbols 2: arrows, technical, enclosed, shapes, misc symbols, dingbats;
≤ ≥ ≠ … from Noto Sans Math: the math operators block), so they draw in preview images instead of a box.
Subsets made with Google Fonts' `text=` option, leaving out every emoji character (those still come as
color emoji). Noto is © Google, licensed under the SIL Open Font License 1.1.
