---
type: reference
title: Public-site style rules
description: Visual language of the guest pages and component rules devs apply; palette and type tokens live in okf/design_tokens.md and main.css.
okf_version: "0.2"
generated: { by: claude-opus-5-5, at: 2026-11-29T00:00:00Z }
---

# Style (guest pages)

- Language: printed wedding stationery — ivory/paper grounds, navy/indigo ink, wine/burgundy accents, white
  photo "prints" with a thin rule and soft drop shadow. Tokens: `okf/design_tokens.md`, `src/frontend/styles/main.css:1-41, 305-315`.
- Type: `--font-display` (Cormorant Garamond) for titles/captions (italic for captions), `--font-script` for
  names, `--font-body` (Be Vietnam Pro) for UI text. UI labels in Vietnamese.
- Icons: thin line SVG inline, 24 viewBox, stroke 1.75, round caps, `currentColor`, `aria-hidden`; no emoji, no icon library.
- Controls: min 44x44 px (48 on narrow), 8 px+ gaps; focus ring `3px solid var(--color-sky-blue)`, offset 2px;
  icon-only buttons always have a Vietnamese `aria-label`.
- Motion: `knowledge/ui/motion.md`.

## Components
- Photo album (`gallery-3d-slideshow`): coverflow carousel on the paper ground, prints keep their stored ratio,
  neighbours dimmed by a navy veil (not `filter`); controls are ivory round buttons with `--color-rule` border;
  lightbox on navy-deep 92 % backdrop with ivory controls. Full spec: `openspec/changes/gallery-3d-slideshow/ui.md`.
- Carousel a11y pattern (WAI-ARIA APG carousel; ui-ux-pro-max "Auto-Rotating Content Controls", "Modal Dialog Focus"):
  carousel/slide roledescriptions, roving tab stop, stop on hover/focus/
  offscreen/reduced motion (no Pause/Play: owner decision, deviates from WCAG 2.2.2), live region off while rotating, native `<dialog>.showModal()` with focus return.
