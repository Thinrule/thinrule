# Proposing & Contributing 0-Token UI Checks

Thinrule's Checks Engine catches real layout, typography, optical craft, and accessibility regressions directly inside your local browser with **zero LLM tokens** and **zero cloud calls**.

## What Makes a Great Thinrule Check?

Every rule in Thinrule must pass four strict criteria:

1. **Deterministic & 0-LLM:** Measured strictly from rendered browser geometry (`getBoundingClientRect`), computed styles (`getComputedStyle`), DOM structure, or real runtime state.
2. **Near-Zero False Positives:** Intentional UI patterns (scrollable carousels, `sr-only` accessibility text, hidden modals, subtle hover tooltips, ordinal numbers like `1.`) must never trigger noisy warnings.
3. **Plain-Language Fix:** A designer, founder, or coding agent must understand *what broke* and *what to change* in one glance, plus locate the exact DOM node on canvas.
4. **Fast (< 50 ms per check):** Checks run interactively on live apps and CI gates without slowing down local development.

## Free vs Pro Boundary

- **Thinrule Free (MIT):** Ships 4 open deterministic rules (`G01` horizontal overflow, `G02` clipped/overlapped controls, `T01` heading orphan/widow, `T04` wrapped button/tab/nav) that run on the active screen. Bug fixes, false-positive guardrails, and fixture tests for these rules live right here in the public MIT repo.
- **Thinrule Pro:** Ships the full curated 33-rule suite (Core UI Geometry, EN/RU Typography, Optical Craft, and WCAG 2.2 AA via local Axe) plus multi-screen regression verification and Brain-aware custom rules.

## How to Propose a New Check

1. Open an issue using the **Propose a 0-token UI Check** template (`.github/ISSUE_TEMPLATE/propose-check.yml`).
2. Include:
   - The exact user-visible visual defect.
   - The measurable DOM / computed-style signal.
   - At least 2 false-positive traps that must be excluded.
   - A minimal HTML/CSS reproduction (1 positive failing case + 1 clean passing case).
3. Maintainers review proposals weekly and either refine the open MIT ruleset or schedule them into the next curated Checks Engine release.
