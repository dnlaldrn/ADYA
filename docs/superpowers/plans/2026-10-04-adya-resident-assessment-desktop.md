# ADYA resident assessment desktop implementation plan

**Goal:** Build the resident assessment desktop from the approved risk-map spec, UI proposal, and reference, incorporating the user's automatic detailed-zoom requirement.

**Architecture:** React assessment shell with a persistent MapLibre map, independent fixture results, source/detail and supporting sidebar views. A fresh visit starts with local demonstration search and explicit pin confirmation; `?demo` is an explicit screenshot-preview entry, never saved location state. Provider integration remains outside this UI delivery.

**Spec:** `docs/superpowers/specs/2026-10-04-adya-resident-risk-map-design.md` and `2026-10-04-adya-resident-ui-design.md`.

## Constraints and decisions

- User approved implementation in this conversation, with reference as visual guidance rather than exact authority.
- Navy header, light assessment surfaces, yellow confirmed pin, map left and persistent assessment right; ENERGY 1 / RHYTHM 1 / MOTION 1.
- Automatic building extrusions at detailed zoom, top-down camera by default, accessible optional manual tilt; no 2D/3D mode switch.
- All assessment values and illustrative hazard geometries must be explicitly sample data. No agency-derived classifications, reviewed guidance, or current warnings are fabricated.
- Flood, rain-induced landslide, and storm surge remain independent. Missing coverage is unavailable. Source metadata distinguishes unknown information and illustrative timestamps.
- Manual layer selection persists across zoom; panning never changes the confirmed location. Map failure preserves text.
- English/Filipino interface; no unreviewed safety translations. No coordinate persistence, SMS, routes, or accounts.
- Work in the current `yrish-feature` branch to preserve the user's uncommitted specs/assets and show changes in the active IDE; no automatic commit, merge, or publish.

## Tasks

- [x] 1. Write and run failing state/zoom tests and browser journey tests. Implement fixture data and zoom policy.
- [x] 2. Build responsive assessment shell, source detail, preparation availability, and grounded demonstration Scout.
- [x] 3. Integrate MapLibre with genuine basemap/building geometry, clearly illustrative overlays, persistent controls, zoom transitions, and failure fallback.
- [x] 4. Connect local demo search, accessible confirmation, language, and full reset. Run browser journeys and viewport checks.
- [x] 5. Capture screenshots, compare composition against the reference, refine visible defects, verify build/lint/tests, and document results.

## Review focus

1. Zoom should reveal actual available buildings without tilting or resetting manual layers.
2. Basemap failure must preserve the assessment and pin context.
3. Reset must remove source views, Scout messages, and location state; reload starts empty.
4. Missing coverage and unknown metadata must not become reassuring classifications.
5. Narrow layouts and keyboard use must retain warning access and supporting-view returns.

## Progress

Baseline: build and lint pass. Existing large-bundle warning predates this change.
Ruling: use the user's current feature branch rather than moving their uncommitted context into a worktree; changes remain reviewable in the requested workspace.
Ruling: reference classification 'moderate' becomes 'medium (sample)' to follow the approved normalized vocabulary.
Ruling: implement inline; preserve the current task and avoid per-task delegation overhead.

Completed: five state tests and eight browser journeys pass; lint, build, and diff whitespace checks pass. Independent review found inherited early/duplicate building extrusions and obscured mobile map retry; both were fixed and regression-checked. Screenshots and UI delivery checks are recorded in `2026-10-04-adya-resident-assessment-verification.md`.
