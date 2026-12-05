# JBizz brand

* **Symbol:** a white "J" whose hook ends in a rising spark (amber dot) on an indigo→teal rounded square — `LogoMark` in `src/components/ui.tsx`. **Wordmark:** "J" + indigo "Bizz", extra-bold. Original artwork; no third-party assets.
* **Colour:** primary indigo `#4338ca` (8:1 on white), secondary teal `#0f766e`, accent amber `#b45309`; semantic ok/warn/danger/info; neutrals slate. Dark mode lifts them (`#818cf8`, `#2dd4bf`…). Text/background pairs target WCAG AA.
* **Typography:** system UI stack (+ Noto Sans Devanagari fallback), scale 12/14/16/18/22/28/36px, hero clamp(2.4–4rem).
* **Spacing:** 4px base (`--jb-space-*`). **Radius:** 8/12/18px/pill. **Shadows:** sm/md/lg + inset neumorphic token (inputs only). **Glass:** translucent surface + 14px blur on cards/shell only — restrained.
* **States:** visible 3px focus ring (`--jb-focus`), hover tints, disabled 55% opacity. `prefers-reduced-motion` disables animation.
* **JAI identity:** a slowly rotating conic "orb" and a left-accent card, so the intelligence layer is recognisable without imitating a chat bubble.
* Tokens: `src/styles/tokens.css`; component classes: `src/app/globals.css`.
