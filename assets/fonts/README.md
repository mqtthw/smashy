# Fonts used to generate images

`Tomorrow-BoldItalic.woff`, `InstrumentSans-Medium.woff`, `InstrumentSans-Bold.woff`: the site's own faces
(`src/app/layout.tsx`) for link preview images (`src/lib/ogCard.tsx`), since the visual overhaul (2026-12-23). Made from
the files next/font downloads (Latin and extended Latin joined, only the letters and kerning kept; Instrument Sans
fixed at weights 500 and 700; the kerning around quote marks taken out, because next/og leaves a gap after it).
Tomorrow is © The Tomorrow Project Authors, Instrument Sans is © The Instrument Sans Project Authors, both under the
SIL Open Font License 1.1. Change them together with the site's faces.

`SourceSans3-Black.woff`: Source Sans 3 Black (Latin), from the `@fontsource/source-sans-3` package. Only loaded by
`wordmarkFont()` in `src/lib/iconArt.tsx`, which no picture uses at the moment. Source Sans 3 is © Adobe, licensed
under the SIL Open Font License 1.1.

`Geist-Regular.ttf`: Geist, © Vercel, SIL Open Font License 1.1. No longer used.

`NotoSansSymbols2-Subset.ttf`, `NotoSansMath-Subset.ttf` (round 1180): fallbacks for symbols the body font
lacks (★ ☆ ■ ▲ ✓ ✦ … from Noto Sans Symbols 2: arrows, technical, enclosed, shapes, misc symbols, dingbats;
≤ ≥ ≠ … from Noto Sans Math: the math operators block), so they draw in preview images instead of a box.
Subsets made with Google Fonts' `text=` option, leaving out every emoji character (those still come as
color emoji). Noto is © Google, licensed under the SIL Open Font License 1.1.
