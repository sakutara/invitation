## ADDED Requirements

### Requirement: Scroll-Linked Motion Tracks Scroll Position Directly
Scroll-linked progress (envelope scene phases, entrance `--sp`) SHALL be a pure function of the scroll position with no time-based smoothing, and SHALL be computed without reading layout after style writes in the same frame.

#### Scenario: scroll.lag.zero — progress equals f(scrollY) in the same frame
- **GIVEN** an envelope scene and a tracked element, motion not reduced
- **WHEN** `scrollY` changes and one animation frame runs
- **THEN** `--scene` and `--sp` SHALL equal `sceneProgress` / `entryProgress` of that `scrollY` (no catch-up frames, no value moving after scrolling stops)

#### Scenario: scroll.noforcedlayout — no layout read after style writes
- **GIVEN** a scroll frame on `index.html` or `thiep-moi/`
- **WHEN** the scroll handler runs
- **THEN** it SHALL call `getBoundingClientRect` zero times (offsets are cached on resize/load) and SHALL write CSS variables only on the moving elements, not the scene root

#### Scenario: scroll.reduced — reduced motion pins progress
- **GIVEN** `prefers-reduced-motion: reduce`
- **THEN** every scene phase and `--sp` SHALL be 1 and no scroll-driven animation SHALL run
