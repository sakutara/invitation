---
type: decision
title: "0001 Motion tokens for the public site"
description: Introduce named duration/easing tokens; first declared in gallery.css, reuse the existing --ease-out.
status: accepted
okf_version: "0.2"
generated: { by: claude-opus-5-5, at: 2026-11-29T00:00:00Z }
---

# 0001 Motion tokens for the public site

- Status: draft (owner to verify). Change: `gallery-3d-slideshow`.
- Context: `main.css` uses ad-hoc durations (0.25s, 0.7s, 0.9s) and one token `--ease-out`. The orchestra motion
  rules require named tokens and a 300 ms ceiling for UI motion.
- Decision: adopt the house tokens (`knowledge/ui/motion.md`), keep the project's existing `--ease-out` value
  instead of the house default, declare the new tokens in `gallery.css :root` while `fix-scroll-jank` owns
  `main.css`; move them into `main.css :root` in a later change. Page-specific CSS files are allowed
  (builder copies every `src/frontend/styles/*.css`; a page links its extra file via `documentShell({ head })`).
- Exception: `--dur-gallery: 600ms` for the coverflow move (owner 2026-11-29: slow, deliberate album turn), above
  the 300 ms ceiling; scoped to that one transition; input retargets during it; reduced motion stays ≤ 150 ms.
- Owner verifies at gate plan.
- Consequences: existing animations are not migrated now; scroll-linked motion keeps its own policy.
